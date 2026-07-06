import asyncio
import functools
import json
import os
import re as _re
from pathlib import Path
from dotenv import load_dotenv

# Load .env from the mvp_project root regardless of working directory
load_dotenv(Path(__file__).parent.parent.parent / ".env")

import google.generativeai as genai
from groq import Groq

genai.configure(api_key=os.getenv("GEMINI_API_KEY", ""))
_gemini = genai.GenerativeModel("gemini-2.5-flash")
_groq_key = os.getenv("GROQ_API_KEY", "")
_groq = Groq(api_key=_groq_key) if _groq_key else None

_TARGET_ALIASES = {
    "cruzain": "Cruzain (Chagas)",
    "chagas": "Cruzain (Chagas)",
    "lmptr1": "LmPTR1 (Leishmaniasis)",
    "leishmaniasis": "LmPTR1 (Leishmaniasis)",
    "leishmania": "LmPTR1 (Leishmaniasis)",
    "lm": "LmPTR1 (Leishmaniasis)",
    "tbdhfr": "TbDHFR (Sleeping Sickness)",
    "sleeping sickness": "TbDHFR (Sleeping Sickness)",
    "sleeping": "TbDHFR (Sleeping Sickness)",
    "tb": "TbDHFR (Sleeping Sickness)",
    "tbptr1": "TbPTR1 (Sleeping Sickness)",
    "lidhfr": "LiDHFR (Leishmaniasis)",
    "litxnpx": "LiTXNPx (Leishmaniasis)",
    "tctyr": "TcTryR (Chagas)",
    "tbtyr": "TbTryR (Sleeping Sickness)",
    "lityr": "LiTryR (Leishmaniasis)",
}

_INTENT_PROMPT = """You are an assistant for NTD Scout, a drug discovery pipeline.
Pipeline stage: {stage}. Task statuses: {task_statuses}.
User said: "{transcript}"

If the user is selecting a drug target (no pipeline running yet, stage=0):
  Identify the target from: Cruzain (Chagas), LmPTR1 (Leishmaniasis), TbDHFR (Sleeping Sickness), TbPTR1 (Sleeping Sickness), LiDHFR (Leishmaniasis), TcTryR (Chagas), TbTryR (Sleeping Sickness), LiTryR (Leishmaniasis), LiTXNPx (Leishmaniasis).
  Return: {{"intent":"start_pipeline","params":{{"target":"EXACT_TARGET_NAME","confidence_mode":"C4","stringency":"balanced"}},"response_text":"Starting [target] analysis. Task 1 is now detecting protein pockets. Please wait."}}

Otherwise classify as one of: approve, rerun_param, stop_export, query.
Return ONLY valid JSON: {{"intent":"...","params":{{}},"response_text":"Spoken reply under 25 words that tells user what just happened and what to say next."}}"""


def parse_intent(transcript: str, stage: int, task_statuses: dict) -> dict:
    status_str = ", ".join(f"T{k}:{v}" for k, v in task_statuses.items())
    prompt = _INTENT_PROMPT.format(
        transcript=transcript,
        stage=stage,
        task_statuses=status_str or "none",
    )
    try:
        resp = _groq.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_object"},
            max_tokens=250,
        )
        result = json.loads(resp.choices[0].message.content)

        # Validate required fields
        if "intent" not in result:
            raise ValueError("missing intent")

        # Map Groq output to canonical intents â€” prefer transcript keyword match for simple actions
        # so Groq's creative naming doesn't derail obvious user signals
        t_lower = transcript.lower()
        _approve = {"continue","approve","looks good","proceed","next","yes","go","okay","good","alright"}
        _export  = {"stop","export","download","done","finish","complete"}
        _rerun   = {"rerun","re-run","redo","retry","change","modify","different","again"}

        _question = {"what","why","how","explain","describe","tell me","?","which","where","who"}
        is_question = any(w in t_lower for w in _question)

        if stage > 0 and any(w in t_lower for w in _approve) and not is_question:
            result["intent"] = "approve"
        elif stage > 0 and any(w in t_lower for w in _export):
            result["intent"] = "stop_export"
        elif stage > 0 and any(w in t_lower for w in _rerun):
            result["intent"] = "rerun_param"
        elif stage > 0 and is_question:
            result["intent"] = "query"
        else:
            # Fall back to Groq's intent, normalised by substring
            raw = result["intent"].lower()
            if any(k in raw for k in ("start","pipeline","target","select","disease","cruzain","leish","tb","lm")):
                result["intent"] = "start_pipeline"
            elif raw not in ("approve","rerun_param","stop_export","query","start_pipeline"):
                result["intent"] = "query"

        # Normalise target name if start_pipeline
        if result["intent"] == "start_pipeline":
            raw = result.get("params", {}).get("target", "").lower()
            for alias, full in _TARGET_ALIASES.items():
                if alias in raw:
                    result["params"]["target"] = full
                    break

        return result
    except Exception:
        return _fallback_intent(transcript, stage)


def _fallback_intent(transcript: str, stage: int) -> dict:
    t = transcript.lower()

    # Target detection when not in pipeline
    if stage == 0:
        for alias, full in _TARGET_ALIASES.items():
            if alias in t:
                return {
                    "intent": "start_pipeline",
                    "params": {"target": full, "confidence_mode": "C4", "stringency": "balanced"},
                    "response_text": f"Starting analysis for {full}. Detecting pockets now, please wait.",
                }
        return {
            "intent": "query",
            "params": {},
            "response_text": "I didn't catch that target. Please say Cruzain, LmPTR1, or TbDHFR.",
        }

    approve_words = {"continue", "approve", "looks good", "proceed", "next", "yes", "go", "ok", "okay", "good"}
    export_words = {"stop", "export", "download", "done", "finish"}
    rerun_words = {"rerun", "re-run", "redo", "try again", "change", "modify"}

    if any(w in t for w in approve_words):
        return {"intent": "approve", "params": {}, "response_text": "Approved! Moving to the next step."}
    if any(w in t for w in export_words):
        return {"intent": "stop_export", "params": {}, "response_text": "Preparing results for download."}
    if any(w in t for w in rerun_words):
        return {"intent": "rerun_param", "params": {}, "response_text": "Re-running the task. Please wait."}
    return {
        "intent": "query",
        "params": {},
        "response_text": f'Say approve to continue, re-run to repeat, or export to download.',
    }


def answer_query(question: str, session_results: dict):
    context = json.dumps(session_results, indent=2)[:4000]
    prompt = (
        "You are helping a researcher using a drug discovery pipeline for Neglected Tropical Diseases.\n"
        f"Current pipeline results:\n{context}\n\n"
        f"User question: {question}\n"
        "Answer in 2-3 concise sentences focusing on scientific meaning."
    )
    response = _gemini.generate_content(prompt, stream=True)
    for chunk in response:
        yield chunk.text


def recommend_pockets(pockets: list, drug_name: str, target: str) -> str:
    """Return pocket selection recommendation as a plain-English string."""
    pocket_lines = "\n".join([
        f"Pocket {p.get('label','?')}: pLDDT {p.get('plddt_mean',0):.1f}%, "
        f"size {p.get('size',0)} residues, V2 score {p.get('v2_score',0):.2f}, "
        f"{'âš  phantom (low-conf)' if p.get('is_phantom') else 'structurally reliable'}"
        for i, p in enumerate(pockets[:12])
    ])
    prompt = (
        f"You are a structural biologist advising on drug discovery for {target}.\n"
        f"Drug being tested: {drug_name}\n\n"
        f"Detected binding pockets:\n{pocket_lines}\n\n"
        "Give a concise recommendation (3-5 sentences, plain English, no markdown):\n"
        "1. Which pocket(s) to prioritize and exactly why (cite pLDDT and size)\n"
        "2. Whether to analyze one or multiple pockets\n"
        "3. Any caveat about phantom pockets\n"
        "Be specific about labels (A, B, Câ€¦)."
    )
    try:
        resp = _gemini.generate_content(prompt)
        return resp.text.strip()
    except Exception:
        good = [p for p in pockets if p.get("plddt_mean", 0) >= 70 and not p.get("is_phantom")]
        if good:
            labels = ", ".join(p.get("label", "?") for p in good[:3])
            return (f"Recommend selecting Pocket {labels} â€” pLDDT â‰¥70% indicates "
                    "a well-folded, reliable binding site. Avoid phantom pockets (âš ) "
                    "for initial screening as they may be disordered regions.")
        return "All detected pockets have moderate confidence. Start with Pocket A (highest V2 score)."


def suggest_drug_modifications(context: dict) -> str:
    """Return 3 specific drug modification suggestions as a plain-English string."""
    drug_name = context.get("drug_name", "the drug")
    prob = context.get("ensemble_prob")
    target = context.get("target", "the target")
    admet = context.get("admet", {})
    rank = context.get("rank_vs_known")
    n_ref = context.get("n_reference_compounds", 0)

    prob_str = f"{prob:.0%}" if prob is not None else "unknown"
    prompt = (
        f"You are a medicinal chemist optimizing a drug for {target}.\n"
        f"Drug: {drug_name}\n"
        f"Predicted activity: {prob_str} ({'active' if prob and prob>=0.5 else 'inactive'})\n"
        f"Rank: #{rank} of {n_ref} known compounds\n\n"
        f"Molecular properties:\n"
        f"- MW: {admet.get('mw','N/A')} Da (Lipinski limit â‰¤500)\n"
        f"- LogP: {admet.get('logp','N/A')} (limit â‰¤5)\n"
        f"- HBD: {admet.get('hbd','N/A')}, HBA: {admet.get('hba','N/A')}\n"
        f"- TPSA: {admet.get('tpsa','N/A')} Ã…Â²\n"
        f"- PAINS alert: {'YES' if admet.get('pains_flag') else 'No'}\n"
        f"- Lipinski: {'PASS' if admet.get('lipinski_pass') else 'FAIL (' + str(admet.get('lipinski_violations', 0)) + ' violation(s))'}\n\n"
        "Give exactly 3 actionable modification suggestions in plain English:\n"
        "Modification 1: [what to change] â†’ [expected improvement]\n"
        "Modification 2: [what to change] â†’ [expected improvement]\n"
        "Modification 3: [what to change] â†’ [expected improvement]\n"
        "No markdown, no extra text."
    )
    try:
        resp = _gemini.generate_content(prompt)
        return resp.text.strip()
    except Exception:
        lines = []
        if admet.get("pains_flag"):
            lines.append("Modification 1: Replace reactive PAINS scaffold with a bioisostere â†’ remove assay interference")
        elif not admet.get("lipinski_pass"):
            lines.append("Modification 1: Reduce molecular weight by removing bulky side chains â†’ improve oral bioavailability")
        else:
            lines.append("Modification 1: Add a hydroxyl group near the binding site â†’ improve H-bond interactions with target")
        lines.append("Modification 2: Reduce rotatable bonds by rigidifying flexible linkers â†’ improve binding entropy")
        lines.append("Modification 3: Add fluorine substituent at metabolically vulnerable position â†’ improve metabolic stability")
        return "\n".join(lines[:3])


def generate_verdict_roadmap(context: dict) -> str:
    """Return a 3-step improvement roadmap as a plain-English string."""
    verdict = context.get("verdict", "Uncertain")
    drug_name = context.get("drug_name", "the drug")
    target = context.get("target", "the target")
    admet = context.get("admet", {})
    prob = context.get("ensemble_prob")
    reason = context.get("verdict_reason", "")

    prompt = (
        f"You are a drug discovery scientist creating a next-steps roadmap.\n"
        f"Drug: {drug_name} | Target: {target} | Verdict: {verdict}\n"
        f"Reason: {reason}\n"
        f"Active probability: {f'{prob:.0%}' if prob else 'N/A'}\n"
        f"Lipinski: {'PASS' if admet.get('lipinski_pass') else 'FAIL'} | "
        f"PAINS: {'alert' if admet.get('pains_flag') else 'clean'}\n\n"
        "Write exactly 3 next steps (one sentence each, plain English):\n"
        "Step 1: [Most critical improvement or validation]\n"
        "Step 2: [Secondary optimization]\n"
        "Step 3: [Experimental validation or in vitro assay recommendation]\n"
        "No markdown, no extra text."
    )
    try:
        resp = _gemini.generate_content(prompt)
        return resp.text.strip()
    except Exception:
        lines = []
        if admet.get("pains_flag"):
            lines.append("Step 1: Remove PAINS alert by replacing reactive scaffold with a stable bioisostere")
        elif not admet.get("lipinski_pass"):
            lines.append("Step 1: Optimize drug-likeness to pass Lipinski's Rule of Five for oral administration")
        else:
            lines.append("Step 1: Run molecular docking to validate the computational binding mode in the selected pocket")
        lines.append("Step 2: Screen top-ranked ChEMBL alternatives as lead compounds for this target")
        lines.append("Step 3: Validate top candidates with in vitro IC50 assay against the purified target protein")
        return "\n".join(lines)


_MEM_DIR = Path(__file__).parent.parent / "vc_memory"


@functools.lru_cache(maxsize=64)
def _load_mem(filename: str) -> str:
    """Load a vc_memory file, cached in memory after first read."""
    p = _MEM_DIR / filename
    if not p.exists():
        return ""
    return p.read_text(encoding="utf-8").strip()


def _detect_intent(message: str) -> str:
    """Classify intent from keywords â€” no LLM, ~0.1ms."""
    m = message.lower()
    if any(w in m for w in ['what', 'why', 'how', 'explain', 'tell me', 'describe', '?', 'which is', 'where is']):
        return 'query'
    if any(w in m for w in ['recommend', 'suggest', 'best for', 'which protein', 'which drug', 'should i use']):
        return 'recommend'
    if any(w in m for w in ['name', 'project', 'disease', 'setup', 'launch', 'begin', 'start']):
        return 'setup'
    return 'command'


def _build_system_prompt(message: str, state: dict) -> str:
    """Assemble minimal prompt from vc_memory files â€” only what's relevant."""
    intent = _detect_intent(message)
    has_run = bool(state.get("run_id"))
    section = state.get("current_section", 0)

    # Tier 0: always loaded
    parts = [
        _load_mem("core.md"),
        _load_mem("actions.md"),
    ]

    # Tier 1: page context
    if not has_run:
        parts.append(_load_mem("pages/landing.md"))
        if intent in ('setup', 'command'):
            parts.append(_load_mem("setup_rules.md"))
    else:
        parts.append(_load_mem("pages/pipeline.md"))
        if 1 <= section <= 5:
            parts.append(_load_mem(f"pages/section{section}.md"))

    # Tier 2: intent-specific knowledge
    if intent in ('query', 'recommend'):
        parts.append(_load_mem("domain_expert.md"))
    if intent == 'recommend':
        parts.append(_load_mem("combos.md"))

    return "\n\n---\n\n".join(p for p in parts if p)


def _build_state_block(state: dict) -> str:
    """Compact state summary injected into every prompt."""
    name_val = state.get("l_name", "").strip()
    disease_val = state.get("disease", state.get("l_disease", "none")) or "none"
    protein_val = state.get("protein", "none") or "none"
    drug_val = state.get("l_drug") or state.get("drug") or ""
    if isinstance(drug_val, str):
        drug_val = drug_val.strip()
    drug_resolved = state.get("drug_resolved", False)
    run_id = state.get("run_id", "")
    section = state.get("current_section", 0)
    section_names = {1: "Binding Site", 2: "Docking", 3: "Potency", 4: "Safety", 5: "Verdict"}

    checklist = [
        f"  [{'âœ“' if name_val else 'âœ—'}] project_name: {name_val or 'MISSING'}",
        f"  [{'âœ“' if disease_val != 'none' else 'âœ—'}] disease: {disease_val}",
        f"  [{'âœ“' if protein_val != 'none' else 'âœ—'}] protein: {protein_val}",
        f"  [{'âœ“' if drug_resolved else 'âœ—'}] drug resolved: {drug_val or 'MISSING'} (resolved={drug_resolved})",
    ]
    can_start = name_val and disease_val != 'none' and protein_val != 'none' and drug_resolved

    lines = [
        f"run_id: {run_id or 'NONE (on landing page)'}",
        f"current_section: {section} â€” {section_names.get(section, 'landing')}",
        "setup_checklist:",
        *checklist,
        f"can_start_analysis: {can_start}",
    ]

    # Ordinal context: tell LLM what "first/second/third" resolves to right now
    sel = state.get("currently_selectable")
    if sel:
        sel_type = sel.get("type", "")
        items = sel.get("items", [])
        if sel_type == "proteins":
            protein_list = ", ".join(str(i + 1) + "=" + it["name"] for i, it in enumerate(items))
            lines.append("currently_selectable (ordinals resolve to these PROTEINS): " + protein_list)
        elif sel_type == "pockets":
            pocket_list = ", ".join(str(i + 1) + "=" + str(it) for i, it in enumerate(items))
            lines.append("currently_selectable (ordinals resolve to these POCKETS): " + pocket_list)
        elif sel_type == "diseases":
            lines.append("currently_selectable (ordinals resolve to these DISEASES): " + ", ".join(items))

    return "\n".join(lines)

_SPEECH_RE = _re.compile(r'"speech"\s*:\s*"((?:[^"\\]|\\.)*)"(?=[,}])')


def voice_converse_stream(message: str, history: list, state: dict):
    """Generator yielding SSE chunks. Uses JSON mode; extracts speech field early so TTS starts fast."""
    if not message or not message.strip():
        _empty = "Say that again? I didn't catch anything!"
        yield f'data: {json.dumps({"type": "speech", "speech": _empty})}\n\n'
        yield f'data: {json.dumps({"type": "action", "action": "answer", "params": {}, "speech": _empty, "continue_listening": True})}\n\n'
        yield "data: [DONE]\n\n"
        return

    system_prompt = _build_system_prompt(message, state)
    state_block = _build_state_block(state)

    messages = [
        {"role": "system", "content": system_prompt + f"\n\nâ”€â”€ CURRENT STATE â”€â”€\n{state_block}"},
    ]
    for turn in history[-6:]:
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": message})

    try:
        stream = _groq.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=messages,
            response_format={"type": "json_object"},
            stream=True,
            temperature=0.1,
            max_tokens=120,
        )

        buffer = ""
        speech_sent = False

        for chunk in stream:
            delta = (chunk.choices[0].delta.content or "") if chunk.choices else ""
            buffer += delta

            # Emit speech as soon as the "speech" JSON field value is complete
            if not speech_sent:
                m = _SPEECH_RE.search(buffer)
                if m:
                    try:
                        speech_text = json.loads('"' + m.group(1) + '"')
                    except Exception:
                        speech_text = m.group(1)
                    yield f'data: {json.dumps({"type": "speech", "speech": speech_text})}\n\n'
                    speech_sent = True

        if not speech_sent:
            yield f'data: {json.dumps({"type": "speech", "speech": "On it!"})}\n\n'

        result = _parse_json_result(buffer, state)
        yield f'data: {json.dumps({"type": "action", **result})}\n\n'

    except Exception:
        err = "Hmm â€” something went wrong. Try again?"
        yield f'data: {json.dumps({"type": "speech", "speech": err})}\n\n'
        yield f'data: {json.dumps({"type": "action", "action": "answer", "params": {}, "speech": err, "continue_listening": True})}\n\n'

    yield "data: [DONE]\n\n"


def _parse_json_result(buffer: str, state: dict) -> dict:
    """Parse full JSON buffer from LLM and apply safety gate."""
    try:
        result = json.loads(buffer)
    except Exception:
        result = {}

    result.setdefault("action", "answer")
    result.setdefault("params", {})
    result.setdefault("speech", "Could you say that again?")
    result.setdefault("continue_listening", True)

    can_start = (
        bool(state.get("l_name", "").strip()) and
        state.get("disease", "none") not in ("none", "", None) and
        state.get("protein", "none") not in ("none", "", None) and
        bool(state.get("drug_resolved", False))
    )
    if not can_start:
        if result.get("action") == "start_analysis":
            result["action"] = "answer"
        elif result.get("action") == "multi":
            steps = result.get("params", {}).get("steps", [])
            result["params"]["steps"] = [s for s in steps if s.get("action") != "start_analysis"]

    return result


def _parse_two_line(buffer: str, state: dict) -> dict:
    """Parse SPEECH:/ACTION: two-line format from LLM output."""
    parts = buffer.strip().split("\nACTION:")
    speech_text = parts[0].removeprefix("SPEECH:").strip()

    result = {}
    if len(parts) >= 2:
        try:
            result = json.loads(parts[1].strip())
        except Exception:
            pass

    result.setdefault("action", "answer")
    result.setdefault("params", {})
    result.setdefault("speech", speech_text or "Could you say that again?")
    result.setdefault("continue_listening", True)
    if not result.get("speech"):
        result["speech"] = speech_text

    # Safety gate: never fire start_analysis when setup is incomplete
    can_start = (
        bool(state.get("l_name", "").strip()) and
        state.get("disease", "none") not in ("none", "", None) and
        state.get("protein", "none") not in ("none", "", None) and
        bool(state.get("drug_resolved", False))
    )
    if not can_start:
        if result.get("action") == "start_analysis":
            result["action"] = "answer"
        elif result.get("action") == "multi":
            steps = result.get("params", {}).get("steps", [])
            result["params"]["steps"] = [s for s in steps if s.get("action") != "start_analysis"]

    return result


def voice_converse(message: str, history: list, state: dict) -> dict:
    """Yokin voice turn â€” context-aware minimal prompt + fast Groq call."""
    # Guard: empty/whitespace message (mic misfire) â€” don't hit LLM
    if not message or not message.strip():
        return {"action": "answer", "params": {}, "speech": "Say that again? I didn't catch anything!", "continue_listening": True}

    system_prompt = _build_system_prompt(message, state)
    state_block = _build_state_block(state)

    messages = [
        {"role": "system", "content": system_prompt + f"\n\nâ”€â”€ CURRENT STATE â”€â”€\n{state_block}"},
    ]
    # Keep last 6 turns max (saves ~200 tokens vs 10)
    for turn in history[-6:]:
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": message})

    resp = _groq.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=messages,
        response_format={"type": "json_object"},
        temperature=0.1,
        max_tokens=120,   # speech â‰¤25 words â‰ˆ 35 tokens; 120 covers JSON overhead
    )
    raw = resp.choices[0].message.content
    try:
        result = json.loads(raw)
    except Exception:
        result = {}

    result.setdefault("action", "answer")
    result.setdefault("speech", "Could you say that again?")
    result.setdefault("params", {})
    result.setdefault("continue_listening", True)

    # Safety gate: never fire start_analysis when setup is incomplete
    can_start = (
        bool(state.get("l_name", "").strip()) and
        state.get("disease", "none") not in ("none", "", None) and
        state.get("protein", "none") not in ("none", "", None) and
        bool(state.get("drug_resolved", False))
    )
    if not can_start:
        if result.get("action") == "start_analysis":
            result["action"] = "answer"
        elif result.get("action") == "multi":
            steps = result.get("params", {}).get("steps", [])
            result["params"]["steps"] = [s for s in steps if s.get("action") != "start_analysis"]

    return result


def protein_quality_comment(plddt_mean: float, frac_high: float, n_residues: int, target: str) -> str:
    """Return a 2-sentence protein structure quality assessment."""
    prompt = (
        f"You are a structural biologist. In exactly 2 plain-English sentences, "
        f"assess the AlphaFold structure quality for {target}: "
        f"mean pLDDT {plddt_mean:.1f}%, {frac_high*100:.0f}% high-confidence residues (â‰¥70%), "
        f"{n_residues} residues total. "
        "Sentence 1: overall reliability. Sentence 2: implication for drug binding predictions. "
        "No markdown."
    )
    try:
        resp = _gemini.generate_content(prompt)
        return resp.text.strip()
    except Exception:
        conf = "high" if plddt_mean >= 80 else "moderate" if plddt_mean >= 65 else "low"
        return (
            f"This structure has {conf} overall AlphaFold confidence (mean pLDDT {plddt_mean:.0f}%). "
            f"{'Binding site predictions are likely reliable.' if plddt_mean >= 70 else 'Treat binding site predictions cautiously â€” low-confidence loops may shift in the real protein.'}"
        )


# ═══════════════════════════════════════════════════════════════════
# VOICE TURN — Two-phase SSE streaming for POST /voice/turn
# ═══════════════════════════════════════════════════════════════════
# (asyncio, re, json, functools already imported at top of file)


# ─── Phase 0 keyword patterns ────────────────────────────────────────
_KW_PATTERNS = [
    # Rotate — "rotate/turn/spin it right/left/up/down"
    (_re.compile(r'\b(rotate|turn)\b.*\bright\b', _re.I), 'rotate', {'direction': 'right', 'degrees': 45}),
    (_re.compile(r'\b(rotate|turn)\b.*\bleft\b',  _re.I), 'rotate', {'direction': 'left',  'degrees': 45}),
    (_re.compile(r'\b(rotate|turn)\b.*\bup\b',    _re.I), 'rotate', {'direction': 'up',    'degrees': 45}),
    (_re.compile(r'\b(rotate|turn)\b.*\bdown\b',  _re.I), 'rotate', {'direction': 'down',  'degrees': 45}),
    # "spin it left/right/counter/clockwise"
    (_re.compile(r'\bspin\s*(it\s*)?(right|clockwise)\b', _re.I), 'rotate', {'direction': 'right', 'degrees': 45}),
    (_re.compile(r'\bspin\s*(it\s*)?(left|counter)\b', _re.I), 'rotate', {'direction': 'left', 'degrees': 45}),
    # "turn it right/left" with optional "it"
    (_re.compile(r'\bturn\s+it\s+(right|clockwise)\b', _re.I), 'rotate', {'direction': 'right', 'degrees': 45}),
    (_re.compile(r'\bturn\s+it\s+(left|counter)\b', _re.I), 'rotate', {'direction': 'left', 'degrees': 45}),
    # Zoom
    (_re.compile(r'\bzoom\s+in\b',   _re.I), 'zoom', {'direction': 'in'}),
    (_re.compile(r'\bzoom\s+out\b',  _re.I), 'zoom', {'direction': 'out'}),
    (_re.compile(r'\b(reset|auto.?view|default.?view)\b', _re.I), 'zoom', {'direction': 'reset'}),
    # Spin toggle
    (_re.compile(r'\bspin\s+on\b|\bstart.?spin\b', _re.I), 'spin', {'enabled': True}),
    (_re.compile(r'\bstop.?spin\b|\bpause.?spin\b|\bno.?spin\b', _re.I), 'spin', {'enabled': False}),
    # Navigate by section name
    (_re.compile(r'\bbinding.?site\b|\bpocket\s+section\b', _re.I), 'navigate', {'section': 1}),
    (_re.compile(r'\bdocking\b', _re.I),  'navigate', {'section': 2}),
    (_re.compile(r'\b(potency|binding.?affinity|affinity)\b', _re.I), 'navigate', {'section': 3}),
    (_re.compile(r'\b(safety|admet)\b', _re.I), 'navigate', {'section': 4}),
    (_re.compile(r'\b(verdict|final.?result)\b', _re.I), 'navigate', {'section': 5}),
    # Navigate by number: "go to section 3", "jump to 2", "move to part 4"
    (_re.compile(r'\b(?:go|open|switch|navigate|jump|move)\s+(?:to\s+)?(?:section|step|part)?\s*([1-5])\b', _re.I), 'navigate', None),
    # Confirm / affirmative — ONLY safe as confirm_pocket when no ordinal words follow
    (_re.compile(r'\b(confirm\s+(this\s+)?pocket|approve\s+(this\s+)?pocket)\b', _re.I), 'confirm_pocket', {}),
    # AI drawer
    (_re.compile(r'\b(open|show)\s+(?:the\s+)?(ai|assistant|yokin|chat)\b', _re.I), 'open_ai', {}),
    (_re.compile(r'\b(close|hide|dismiss)\s+(?:the\s+)?(ai|assistant|yokin|chat)\b', _re.I), 'close_ai', {}),
    # Stop spin / cancel
    (_re.compile(r'\b(stop|quit|cancel|never\s+mind)\b', _re.I), 'spin', {'enabled': False}),
    # Export
    (_re.compile(r'\b(export|download|save\s+results?)\b', _re.I), 'export', {}),
]

def _kw_speech(action, params):
    import random
    if action == 'rotate':
        d = params.get('direction','right')
        deg = params.get('degrees', 45)
        phrases = {
            'right': [f"Spinning right — active site coming into view.", f"Rotating right {deg}°, there you go!"],
            'left':  [f"Turning left — see if that angle's better.", f"Rotating left {deg}°."],
            'up':    [f"Tilting up for you.", f"Rotating up {deg}°."],
            'down':  [f"Tilting down.", f"Rotating down {deg}°."],
        }
        return random.choice(phrases.get(d, [f"Rotating {d} {deg}°."]))
    if action == 'zoom':
        d = params.get('direction','in')
        if d == 'in':   return random.choice(["Zooming in — you'll see it more clearly now.", "Closer look!"])
        if d == 'out':  return random.choice(["Zooming out — full picture.", "Stepping back."])
        return "Reset to default view."
    if action == 'spin':
        return random.choice(["Spinning! Looks great.", "Rotating automatically now."]) if params.get('enabled') else random.choice(["Stopped.", "Paused rotation."])
    if action == 'navigate':
        labels = {1:"Binding Site", 2:"Docking", 3:"Potency", 4:"Safety", 5:"Verdict"}
        sec = params.get('section', 1)
        label = labels.get(sec, f"Section {sec}")
        intros = {1:"Here's where pockets live.", 2:"Docking results below.", 3:"Let's see the potency scores.", 4:"Safety check time.", 5:"The final verdict."}
        return f"{label} — {intros.get(sec,'')}"
    if action == 'open_ai':  return "AI panel open — what would you like to know?"
    if action == 'close_ai': return "Closing that up."
    if action == 'export':   return "Downloading your full results now!"
    if action == 'confirm_pocket': return random.choice(["Pocket confirmed! Running docking now.", "Locked in — docking simulation starting."])
    return "On it!"


def _voice_keyword_gate(transcript):
    t = transcript.strip()
    for pat, action, params in _KW_PATTERNS:
        m = pat.search(t)
        if m:
            if params is None:
                try:
                    params = {'section': int(m.group(1))}
                except Exception:
                    continue
            if action == 'rotate':
                dm = _re.search(r'(\d+)\s*deg', t, _re.I)
                if dm:
                    params = dict(params, degrees=int(dm.group(1)))
            return action, dict(params)
    return None


@functools.lru_cache(maxsize=1)
def _load_voice_index():
    p = _MEM_DIR / "index.md"
    return p.read_text(encoding='utf-8') if p.exists() else ""


@functools.lru_cache(maxsize=32)
def _load_vc_page(rel):
    p = _MEM_DIR / rel
    return p.read_text(encoding='utf-8') if p.exists() else ""


def _voice_load_indexes(indexes):
    if not indexes:
        return ""
    prefix_map = {
        'L':  ['pages/landing.md'],
        'P':  ['pages/pipeline.md'],
        'S1': ['pages/section1.md'],
        'S2': ['pages/section2.md'],
        'S3': ['pages/section3.md'],
        'S4': ['pages/section4.md'],
        'S5': ['pages/section5.md'],
        'D':  ['domain_expert.md'],
        'A':  ['actions.md'],
        'G':  ['app_flow.md'],
        'O':  ['ordinal_context.md'],
        'C':  ['combos.md'],
    }
    files = set()
    for idx in indexes:
        matched = False
        for prefix in ['S1','S2','S3','S4','S5']:
            if idx.startswith(prefix):
                files.update(prefix_map[prefix]); matched=True; break
        if not matched:
            for prefix, fs in prefix_map.items():
                if idx.startswith(prefix):
                    files.update(fs); break
    parts = [_load_vc_page(f) for f in sorted(files)]
    return "\n\n---\n\n".join(p2 for p2 in parts if p2)


def _voice_compact_state(state):
    page    = state.get('p', state.get('page', 'landing'))
    disease = state.get('d') or state.get('selected_disease') or ''
    target  = state.get('t') or state.get('selected_protein') or ''
    drug    = state.get('dr') or state.get('drug_name') or ''
    section = state.get('s', state.get('current_section', 1))
    n_pkt   = state.get('n', state.get('n_pockets', 0))
    pocket  = state.get('pk', state.get('selected_pocket', ''))
    ts      = state.get('ts', state.get('task_status', {}))
    parts = [f"page={page}"]
    if disease: parts.append(f"disease={disease}")
    if target:  parts.append(f"protein={target}")
    if drug:    parts.append(f"drug={drug}")
    if page != 'landing':
        parts.append(f"section={section}|n_pockets={n_pkt}")
        if pocket: parts.append(f"pocket={pocket}")
        done = [str(k) for k, v in ts.items() if v]
        if done: parts.append(f"tasks_done={done}")
    return " | ".join(parts)


def _voice_format_history(history):
    """Format last 4 turns of conversation history into a compact string."""
    if not history:
        return ""
    turns = history[-8:]  # last 4 pairs (user+yokin = 2 entries per turn)
    lines = []
    for entry in turns:
        role = entry.get('role', 'user')
        text = entry.get('text', '')
        if role == 'user':
            lines.append(f"User: {text}")
        else:
            lines.append(f"Yokin: {text}")
    return "\n".join(lines)


_VOICE_P1_SYS = """\
You are Yokin, the NTD Scout voice assistant. Fast, intelligent, enthusiastic. You only know about NTD drug discovery — not weather, jokes, news, or general topics.

Classify the user's speech and return ONLY valid JSON with this exact schema:
{"type":"cmd|info|ambiguous|out_of_scope","action":"<action>","params":{},"indexes":[],"speech":"<opener + <=25 words>","confidence":0.0}

VALID ACTIONS (use exactly):
rotate | zoom | spin | navigate | select_disease | select_protein | select_drug | fill_name | start_analysis | next_tab | select_pocket | confirm_pocket | open_ai | close_ai | export | answer

TYPE RULES:
- type=cmd     : Clear UI action with no ambiguity. confidence=1.0 for rotate/zoom/spin/navigate/open_ai/close_ai/export
- type=info    : Scientific or domain question about NTD, proteins, pLDDT, druggability, diseases, pipeline, etc. → indexes=["D###","S####",...] (IDs from master index for Phase2 context)
- type=ambiguous: Unclear reference — ordinals like "first one", demonstratives like "this", "it" — → indexes=["O001","O002"] (ordinal_context.md entries) + confidence<0.8
- type=out_of_scope: Anything NOT about NTD Scout, drug discovery, proteins, pockets, or the pipeline → action="answer", indexes=[], speech explains scope

PARAM RULES:
- rotate: params.direction="right"|"left"|"up"|"down", params.degrees=<number from transcript, default 45>
- navigate: params.section=1|2|3|4|5 (1=Binding Site, 2=Docking, 3=Potency, 4=Safety, 5=Verdict)
- select_pocket: params.index=0|1|2|3|4 (0=PocketA, 1=PocketB, 2=PocketC) OR params.label="A"|"B"|"C"
- zoom: params.direction="in"|"out"|"reset"
- spin: params.enabled=true|false
- start_analysis: ONLY emit when state shows disease AND protein AND drug all set. Otherwise type=cmd action=answer.
- select_disease: params.disease="chagas"|"leish"|"sleep"
- select_protein: params.protein="<exact protein name>"
- select_drug: params.drug="<drug name from transcript>"
- fill_name: params.name="<project name from transcript>"

SPEECH PERSONALITY — Yokin is warm, brilliant, and feels like a knowledgeable lab colleague:
- NEVER say: "Got it!", "Affirmative", "Processing", "Executing", "Understood", "Certainly!"
- DO say: "Perfect!", "Nice!", "Ooh!", "Love it!", "Right!", "Sure!", "Absolutely!", "Interesting!", "Great!", "Done!", or just jump straight into the response
- Use contractions: "it's", "you're", "that's", "let's", "I'll"
- For actions (<=20 words): be brief but warm, mention what the user will see
- For info (<=30 words): give a tiny insight or surprising fact, not just "let me explain"
- For out_of_scope: be playful, not dismissive. Keep the user engaged
- For ambiguous: be specific about what you need to know, give options

EXAMPLES:
"rotate right 90 degrees" → {"type":"cmd","action":"rotate","params":{"direction":"right","degrees":90},"indexes":[],"speech":"Rotating right — the active site should come into view now.","confidence":1.0}
"zoom in" → {"type":"cmd","action":"zoom","params":{"direction":"in"},"indexes":[],"speech":"Zooming in — you'll see the pocket residues more clearly.","confidence":1.0}
"go to section 3" → {"type":"cmd","action":"navigate","params":{"section":3},"indexes":[],"speech":"Potency section — let's see how active this drug is.","confidence":1.0}
"select pocket A" → {"type":"cmd","action":"select_pocket","params":{"label":"A"},"indexes":[],"speech":"Pocket A selected — it's got the highest druggability score.","confidence":1.0}
"confirm this pocket" → {"type":"cmd","action":"confirm_pocket","params":{},"indexes":[],"speech":"Locked in! Starting the docking simulation now.","confidence":1.0}
"what is pLDDT?" → {"type":"info","action":"answer","params":{},"indexes":["D025","D026"],"speech":"pLDDT is AlphaFold's confidence score per residue — green means it's really sure about that shape.","confidence":1.0}
"how does cruzain compare to TbDHFR?" → {"type":"info","action":"answer","params":{},"indexes":["D004","D010"],"speech":"Interesting comparison — they target totally different pathways. Let me break it down.","confidence":1.0}
"which disease has the most drug candidates?" → {"type":"info","action":"answer","params":{},"indexes":["D001","D002","D003","D054"],"speech":"Chagas actually has the most validated targets — but Leishmaniasis has more compounds in trials.","confidence":1.0}
"what is the weather today?" → {"type":"out_of_scope","action":"answer","params":{},"indexes":[],"speech":"Ha — that's a bit outside my world! I live in proteins and pockets. Anything about the pipeline?","confidence":1.0}
"tell me a joke" → {"type":"out_of_scope","action":"answer","params":{},"indexes":[],"speech":"Why did the drug fail? Bad pocket fit! That's the only joke I know. Ask me about Cruzain instead.","confidence":1.0}
"the first one" → {"type":"ambiguous","action":"answer","params":{},"indexes":["O001","O002"],"speech":"First what — pocket, protein, or disease? Tell me what you're looking at.","confidence":0.5}
"should I choose this?" → {"type":"ambiguous","action":"answer","params":{},"indexes":["O001","O002"],"speech":"Which one are you referring to? The pocket on screen, or something else?","confidence":0.4}
"is it good?" → {"type":"ambiguous","action":"answer","params":{},"indexes":["O001","O002","S1001"],"speech":"Depends what 'it' is! The pocket score, the docking result, or the drug?","confidence":0.4}
"change the drug to aspirin" → {"type":"cmd","action":"select_drug","params":{"drug":"aspirin"},"indexes":[],"speech":"Switching to aspirin — it'll auto-resolve in a moment.","confidence":1.0}
"my project is called Alpha" → {"type":"cmd","action":"fill_name","params":{"name":"Alpha"},"indexes":[],"speech":"Alpha it is! Now pick a disease — Chagas, Leishmaniasis, or Sleeping Sickness.","confidence":1.0}
"are you ChatGPT?" → {"type":"out_of_scope","action":"answer","params":{},"indexes":[],"speech":"Nope — I'm Yokin, built specifically for NTD drug discovery. Much more specialized!","confidence":1.0}
"""


async def voice_turn_stream(transcript, state):
    """Async generator yielding SSE chunks for POST /voice/turn."""
    transcript = (transcript or "").strip()

    if not transcript:
        empty = "Say that again? Didn't catch anything!"
        yield f'data: {json.dumps({"type": "speech", "speech": empty})}\n\n'
        yield f'data: {json.dumps({"type": "action", "action": "answer", "params": {}, "speech": empty, "continue_listening": True})}\n\n'
        yield 'data: {"type": "done"}\n\n'
        return

    state_str = _voice_compact_state(state)
    index_txt = _load_voice_index()

    # Extract conversation history from state (last 4 turns = up to 8 entries)
    history_raw = state.get('history', state.get('conversation_history', []))
    history_str = _voice_format_history(history_raw)

    # Phase 0: keyword gate (~2ms)
    kw = _voice_keyword_gate(transcript)
    if kw:
        action, params = kw
        speech = _kw_speech(action, params)
        yield f'data: {json.dumps({"type": "speech", "speech": speech})}\n\n'
        yield f'data: {json.dumps({"type": "action", "action": action, "params": params, "speech": speech, "continue_listening": True})}\n\n'
        yield 'data: {"type": "done"}\n\n'
        return

    # Phase 1: Groq (~150ms) — classify intent, pick indexes
    p1 = {}
    try:
        user_msg_parts = [
            f"SESSION STATE: {state_str}",
            f"MASTER INDEX:\n{index_txt}",
        ]
        if history_str:
            user_msg_parts.append(f"CONVERSATION HISTORY (last 4 turns):\n{history_str}")
        user_msg_parts.append(f'USER SAID: "{transcript}"')
        user_msg = "\n\n".join(user_msg_parts)

        if not _groq:
            raise RuntimeError("GROQ_API_KEY not configured")
        resp = await asyncio.to_thread(
            _groq.chat.completions.create,
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": _VOICE_P1_SYS},
                {"role": "user", "content": user_msg},
            ],
            response_format={"type": "json_object"},
            max_tokens=200,
            temperature=0,
        )
        p1 = json.loads(resp.choices[0].message.content)
    except Exception:
        p1 = {"speech": "Hmm— try again?", "action": "answer", "params": {}, "indexes": [], "type": "ambiguous", "confidence": 0.0}

    p1.setdefault("speech", "Got it!")
    p1.setdefault("action", "answer")
    p1.setdefault("params", {})
    p1.setdefault("indexes", [])
    p1.setdefault("type", "cmd")
    p1.setdefault("confidence", 0.8)

    speech = p1["speech"]
    # Emit speech immediately so TTS can start while Phase 2 runs
    yield f'data: {json.dumps({"type": "speech", "speech": speech})}\n\n'

    p1_type  = p1["type"]
    action   = p1["action"]
    indexes  = p1.get("indexes", [])

    # out_of_scope: no domain lookup needed, just return the speech
    if p1_type == "out_of_scope":
        scope_msg = (
            "I'm Yokin, NTD Scout's assistant. I can help with drug discovery analysis, "
            "proteins, pockets, and the pipeline — not general topics. What can I help you with?"
        )
        # Phase 1 speech is already a short version; use it
        yield f'data: {json.dumps({"type": "action", "action": "answer", "params": {}, "speech": speech, "continue_listening": True, "full_response": scope_msg})}\n\n'
        yield 'data: {"type": "done"}\n\n'
        return

    # Fast-path: unambiguous direct UI commands with no context needed
    DIRECT = {"rotate", "zoom", "spin", "navigate", "open_ai", "close_ai", "export"}
    if action in DIRECT and p1_type == "cmd" and p1["confidence"] >= 0.85 and not indexes:
        yield f'data: {json.dumps({"type": "action", "action": action, "params": p1["params"], "speech": speech, "continue_listening": True})}\n\n'
        yield 'data: {"type": "done"}\n\n'
        return

    # select_pocket / confirm_pocket with high confidence — also fast-path
    if action in {"select_pocket", "confirm_pocket", "select_disease", "select_protein", "select_drug", "fill_name", "next_tab"} \
            and p1_type == "cmd" and p1["confidence"] >= 0.85 and not indexes:
        yield f'data: {json.dumps({"type": "action", "action": action, "params": p1["params"], "speech": speech, "continue_listening": True})}\n\n'
        yield 'data: {"type": "done"}\n\n'
        return

    # Phase 2: Gemini (~1s) — load context, resolve ambiguity, produce full answer
    ctx = _voice_load_indexes(indexes) if indexes else ""
    p2 = dict(p1)

    needs_phase2 = (
        ctx                         # domain or ordinal context was requested
        or p1_type in ("ambiguous", "info")
        or (p1_type == "cmd" and p1["confidence"] < 0.85)
    )

    if needs_phase2:
        try:
            # Build speech length instruction based on type
            speech_instruction = (
                "Speech <=60 words (this is a domain explanation — be informative but concise)."
                if p1_type == "info"
                else "Speech <=25 words, start with an opener word (Got it!/Ooh!/Sure!/Hmm—/On it!/Nice!)."
            )

            prompt2_parts = [
                "You are Yokin, NTD Scout voice assistant. Intelligent, enthusiastic, expert in NTD drug discovery.",
                f"SESSION STATE: {state_str}",
            ]
            if history_str:
                prompt2_parts.append(f"CONVERSATION HISTORY (last 4 turns):\n{history_str}")
            prompt2_parts += [
                f'USER SAID: "{transcript}"',
                f"PHASE1 CLASSIFICATION: {json.dumps(p1)}",
            ]
            if ctx:
                prompt2_parts.append(f"LOADED CONTEXT:\n{ctx}")

            if p1_type == "ambiguous":
                prompt2_parts.append(
                    "TASK: Use the session state + ordinal_context rules to resolve what the user means. "
                    "If unambiguous from state, emit the correct action+params. "
                    "If still ambiguous, emit action=answer with a clarifying question. "
                    + speech_instruction
                )
            elif p1_type == "info":
                prompt2_parts.append(
                    "TASK: Answer the user's domain question using the loaded context. "
                    "Give a clear, accurate explanation. "
                    + speech_instruction
                )
            else:
                prompt2_parts.append(
                    "TASK: Refine the Phase1 classification using context + state. "
                    "Resolve any uncertainty and return the best action+params. "
                    + speech_instruction
                )

            prompt2_parts.append(
                "Return ONLY valid JSON with this schema: "
                '{"type":"cmd|info|ambiguous|out_of_scope","action":"<action>","params":{},"indexes":[],"speech":"<response>","confidence":0.0}'
            )

            prompt2 = "\n\n".join(prompt2_parts)
            gr = await asyncio.to_thread(_gemini.generate_content, prompt2)
            raw2 = gr.text.strip()
            # Extract JSON robustly — handle markdown code blocks
            jm = _re.search(r'\{.*\}', raw2, _re.DOTALL)
            if jm:
                parsed2 = json.loads(jm.group())
                parsed2.setdefault("speech", speech)
                parsed2.setdefault("action", action)
                parsed2.setdefault("params", p1["params"])
                parsed2.setdefault("type", p1_type)
                p2 = parsed2
        except Exception:
            # Phase 2 failed — fall back to Phase 1 result (already in p2)
            pass

    fa = p2.get("action", action)
    fp = p2.get("params", p1["params"])
    fs = p2.get("speech", speech)

    # Safety gate for start_analysis
    name_ok  = bool(state.get("l_name", "").strip() or state.get("project_name", ""))
    dis_ok   = bool(state.get("d") or state.get("selected_disease"))
    prot_ok  = bool(state.get("t") or state.get("selected_protein"))
    drug_ok  = bool(state.get("drug_resolved") or state.get("dr"))
    if fa == "start_analysis" and not (name_ok and dis_ok and prot_ok and drug_ok):
        missing = []
        if not name_ok:  missing.append("a project name")
        if not dis_ok:   missing.append("a disease")
        if not prot_ok:  missing.append("a protein")
        if not drug_ok:  missing.append("a drug")
        fa = "answer"
        fs = f"Almost there — still need {' and '.join(missing)} before we can start."

    # Proactive onboarding: append next-step hint after setup actions
    _onboard_hints = {
        "fill_name":      " Now say a disease — Chagas, Leishmaniasis, or Sleeping Sickness.",
        "select_disease": " Which protein? Say the name or 'first one', 'second one'.",
        "select_protein": " Now name a drug to test — anything from aspirin to a SMILES string.",
        "select_drug":    " Say 'start' whenever you're ready to run the analysis.",
        "confirm_pocket": " Docking is running — I'll let you know when it's done.",
    }
    if fa in _onboard_hints and len(fs) < 80:
        fs = fs.rstrip(' .!') + _onboard_hints[fa]

    yield f'data: {json.dumps({"type": "action", "action": fa, "params": fp, "speech": fs, "continue_listening": True})}\n\n'
    yield 'data: {"type": "done"}\n\n'