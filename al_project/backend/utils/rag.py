"""
rag.py — Hybrid retrieval over the vc_memory knowledge base.

Two retrievers, fused with Reciprocal Rank Fusion (RRF):
  1. BM25 (sparse / keyword)      — rank_bm25.BM25Okapi
  2. Dense (semantic)            — OpenAI `text-embedding-3-small` (1536-dim), cosine

RRF merges the two ranked lists algorithmically (score = Σ 1/(k + rank)), so a chunk
that scores well on either keyword OR meaning bubbles to the top — more robust than
either alone. Retrieved chunks carry their [D###] id + source file so answers can cite.

The index (chunks + BM25 tokens + dense vectors) is built once and cached to
vc_memory/.rag_cache.pkl, keyed by a hash of the corpus so it rebuilds only when the
markdown changes. If embeddings are unavailable (e.g. no OpenAI key/quota), retrieval
degrades gracefully to BM25-only.
"""

import os
import re
import pickle
import hashlib
from pathlib import Path
from collections import defaultdict

import numpy as np
from dotenv import load_dotenv

try:
    from openai import OpenAI
except Exception:  # pragma: no cover
    OpenAI = None

from rank_bm25 import BM25Okapi

# Load .env so OPENAI_API_KEY is available even when this module is used standalone
load_dotenv(Path(__file__).parent.parent.parent / ".env")

_MEM_DIR = Path(__file__).parent.parent / "vc_memory"
_CACHE = _MEM_DIR / ".rag_cache.pkl"
_EMBED_MODEL = os.getenv("OPENAI_EMBED_MODEL", "text-embedding-3-small")
_CHUNK_VERSION = 3  # bump to force a rebuild when chunking/embedding logic changes (v3: OpenAI embeddings, 1536-dim)

_openai_client = None


def _get_openai():
    """Lazy OpenAI client, or None when no key/package is available (→ BM25-only)."""
    global _openai_client
    if _openai_client is None and OpenAI is not None and os.getenv("OPENAI_API_KEY"):
        _openai_client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    return _openai_client


# ──────────────────────────────────────────────────────────────────────
# Chunking — one citeable passage per chunk: {"id", "source", "text"}
# ──────────────────────────────────────────────────────────────────────
def _chunk_domain_expert(text: str, source: str) -> list[dict]:
    """domain_expert.md is authored as `### [Dxxx] Title` fact blocks — perfect chunks."""
    chunks = []
    # split, keeping the header line with its body
    parts = re.split(r'(?m)^(### \[D\d+\][^\n]*)$', text)
    # parts = [preamble, header1, body1, header2, body2, ...]
    for i in range(1, len(parts), 2):
        header = parts[i].strip()
        body = parts[i + 1].strip() if i + 1 < len(parts) else ""
        m = re.match(r'### (\[D\d+\])\s*(.*)', header)
        cid = m.group(1) if m else f"{source}#{i}"
        title = m.group(2) if m else ""
        chunks.append({"id": cid, "source": source, "title": title,
                       "text": f"{title}\n{body}".strip()})
    return chunks


def _chunk_generic(text: str, source: str) -> list[dict]:
    """Split any markdown file into heading-anchored chunks (fallback: paragraphs)."""
    chunks = []
    # split on '## ' / '### ' headings, keeping the heading with its section
    parts = re.split(r'(?m)^(#{2,4}\s+[^\n]+)$', text)
    if len(parts) >= 3:
        for i in range(1, len(parts), 2):
            head = parts[i].strip()
            body = parts[i + 1].strip() if i + 1 < len(parts) else ""
            title = re.sub(r'^#+\s*', '', head)
            block = f"{title}\n{body}".strip()
            if len(block) > 20:
                chunks.append({"id": f"{source}#{title[:40]}", "source": source,
                               "title": title, "text": block})
        return chunks
    # no headings — group paragraphs into ~800-char chunks
    buf, n = "", 0
    for para in re.split(r'\n\s*\n', text):
        para = para.strip()
        if not para:
            continue
        if len(buf) + len(para) > 800 and buf:
            n += 1
            chunks.append({"id": f"{source}#{n}", "source": source, "title": "", "text": buf.strip()})
            buf = ""
        buf += para + "\n\n"
    if buf.strip():
        n += 1
        chunks.append({"id": f"{source}#{n}", "source": source, "title": "", "text": buf.strip()})
    return chunks


# files that are UI-control text, not domain knowledge — skip for scientific RAG
_SKIP = {"actions.md", "combos.md", "ordinal_context.md", "index.md", "setup_rules.md", "app_flow.md"}


def _load_corpus() -> list[dict]:
    docs: list[dict] = []
    if not _MEM_DIR.exists():
        return docs
    for f in sorted(_MEM_DIR.glob("*.md")):
        if f.name in _SKIP:
            continue
        text = f.read_text(encoding="utf-8")
        if f.name == "domain_expert.md":
            docs += _chunk_domain_expert(text, f.name)
        else:
            docs += _chunk_generic(text, f.name)
    for f in sorted((_MEM_DIR / "pages").glob("*.md")):
        docs += _chunk_generic(f.read_text(encoding="utf-8"), f"pages/{f.name}")
    return docs


def _tok(s: str) -> list[str]:
    return re.findall(r'[a-z0-9]+', s.lower())


def _corpus_hash(docs: list[dict]) -> str:
    h = hashlib.sha256()
    h.update(str(_CHUNK_VERSION).encode())
    for d in docs:
        h.update(d["id"].encode())
        h.update(d["text"].encode())
    return h.hexdigest()


# ──────────────────────────────────────────────────────────────────────
# Dense embeddings (OpenAI) — batched, L2-normalised
# ──────────────────────────────────────────────────────────────────────
def _embed(texts: list[str], task_type: str | None = None) -> np.ndarray | None:
    # task_type kept for call-site compatibility; OpenAI embeddings don't use it.
    client = _get_openai()
    if client is None:
        return None
    try:
        vecs: list[list[float]] = []
        for i in range(0, len(texts), 100):  # batch to stay within request limits
            batch = texts[i:i + 100]
            r = client.embeddings.create(model=_EMBED_MODEL, input=batch)
            vecs.extend(d.embedding for d in r.data)
        arr = np.asarray(vecs, dtype=np.float32)
        norms = np.linalg.norm(arr, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return arr / norms
    except Exception as e:
        print(f"[rag] embedding unavailable ({str(e)[:80]}) — BM25-only")
        return None


class _Index:
    def __init__(self, docs, bm25, tokenized, embs, chash):
        self.docs = docs
        self.bm25 = bm25
        self.tokenized = tokenized
        self.embs = embs            # np.ndarray (n, dim) or None
        self.hash = chash


_INDEX: _Index | None = None


def _build_or_load(force: bool = False) -> _Index:
    global _INDEX
    docs = _load_corpus()
    chash = _corpus_hash(docs)

    if _INDEX is not None and _INDEX.hash == chash and not force:
        return _INDEX

    # try cache
    if not force and _CACHE.exists():
        try:
            with open(_CACHE, "rb") as fh:
                c = pickle.load(fh)
            if c.get("hash") == chash:
                embs = np.asarray(c["embs"], dtype=np.float32) if c.get("embs") is not None else None
                _INDEX = _Index(c["docs"], BM25Okapi(c["tokenized"]), c["tokenized"], embs, chash)
                return _INDEX
        except Exception:
            pass

    # build fresh
    tokenized = [_tok(d["text"]) for d in docs]
    bm25 = BM25Okapi(tokenized)
    embs = _embed([d["text"] for d in docs], task_type="retrieval_document")

    _INDEX = _Index(docs, bm25, tokenized, embs, chash)
    try:
        with open(_CACHE, "wb") as fh:
            pickle.dump({"hash": chash, "docs": docs, "tokenized": tokenized,
                         "embs": embs.tolist() if embs is not None else None}, fh)
    except Exception:
        pass
    return _INDEX


# ──────────────────────────────────────────────────────────────────────
# Hybrid search + RRF
# ──────────────────────────────────────────────────────────────────────
def hybrid_search(query: str, k: int = 4, rrf_k: int = 60, pool: int = 20) -> list[dict]:
    """Return top-k chunks by RRF over BM25 + dense rankings."""
    idx = _build_or_load()
    if not idx.docs:
        return []

    ranked_lists = []

    # 1. BM25 (sparse)
    bm_scores = idx.bm25.get_scores(_tok(query))
    bm_order = list(np.argsort(bm_scores)[::-1][:pool])
    ranked_lists.append(bm_order)

    # 2. Dense (semantic) — only if embeddings are available
    if idx.embs is not None:
        q = _embed([query], task_type="retrieval_query")
        if q is not None:
            sims = idx.embs @ q[0]
            dense_order = list(np.argsort(sims)[::-1][:pool])
            ranked_lists.append(dense_order)

    # Reciprocal Rank Fusion: score_i = Σ_lists 1/(rrf_k + rank_i)
    fused: dict[int, float] = defaultdict(float)
    for order in ranked_lists:
        for rank, doc_i in enumerate(order):
            fused[int(doc_i)] += 1.0 / (rrf_k + rank + 1)

    top = sorted(fused.keys(), key=lambda i: fused[i], reverse=True)[:k]
    return [idx.docs[i] for i in top]


def retrieve_context(query: str, k: int = 4, max_chars: int = 3000) -> tuple[str, list[dict]]:
    """Return (citeable context block, hits) for injecting into an LLM prompt."""
    hits = hybrid_search(query, k=k)
    blocks, total = [], 0
    for h in hits:
        piece = f"[{h['id']}] (source: {h['source']})\n{h['text']}"
        if total + len(piece) > max_chars:
            piece = piece[: max_chars - total]
        blocks.append(piece)
        total += len(piece)
        if total >= max_chars:
            break
    return "\n\n---\n\n".join(blocks), hits


def fact_titles() -> dict:
    """Map every chunk id → its short title, e.g. {'[D002]': 'Leishmaniasis'} (also keyed w/o brackets)."""
    idx = _build_or_load()
    out = {}
    for d in idx.docs:
        title = (d.get("title") or "").strip()
        cid = d["id"]
        out[cid] = title
        out[cid.strip("[]")] = title      # allow lookup with or without brackets
    return out


def warm_up():
    """Build/load the index eagerly (call at server startup to avoid first-request lag)."""
    try:
        idx = _build_or_load()
        return {"chunks": len(idx.docs), "dense": idx.embs is not None}
    except Exception as e:
        return {"error": str(e)[:120]}
