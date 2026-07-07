import asyncio
import json
from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import db

router = APIRouter()

TARGETS = {
    # Chagas Disease
    "Cruzain":  {"uniprot": "P25779", "chembl": "CHEMBL3563"},
    "TcGAPDH":  {"uniprot": "P04785", "chembl": None},
    "TcTIM":    {"uniprot": "P04789", "chembl": None},
    # Leishmaniasis
    "LmPTR1":   {"uniprot": "Q8I2W2", "chembl": "CHEMBL6194"},
    "LiDHFR":   {"uniprot": "Q94527", "chembl": None},
    "LiTXNPx":  {"uniprot": "P19880", "chembl": None},
    # Sleeping Sickness
    "TbPTR1":   {"uniprot": "Q584J3", "chembl": None},
    "TbDHFR":   {"uniprot": "P28891", "chembl": None},
    "TbAK":     {"uniprot": "Q57ZP1", "chembl": None},
    "TbTIM":    {"uniprot": "P29620", "chembl": None},
}

STRINGENCY_MAP = {
    "exploratory": {"ic50_cutoff": 50000, "plddt_threshold": 30},
    "balanced": {"ic50_cutoff": 10000, "plddt_threshold": 50},
    "stringent": {"ic50_cutoff": 1000, "plddt_threshold": 70},
}

# SSE queues: run_id -> task_num -> Queue
_sse_queues: dict[str, dict[int, asyncio.Queue]] = {}


def get_sse_queue(run_id: str, task_num: int) -> asyncio.Queue:
    if run_id not in _sse_queues:
        _sse_queues[run_id] = {}
    if task_num not in _sse_queues[run_id]:
        _sse_queues[run_id][task_num] = asyncio.Queue()
    return _sse_queues[run_id][task_num]


async def push_event(run_id: str, task_num: int, event: dict):
    await get_sse_queue(run_id, task_num).put(event)


class StartRunRequest(BaseModel):
    target: str
    drug_input: str                  # drug display name
    drug_smiles: str = ""            # pre-resolved SMILES (skips PubChem in task1)
    confidence_mode: str = "C4"
    stringency: str = "balanced"
    project_name: str = ""


class ParamsRequest(BaseModel):
    params: dict


@router.post("/run/start")
async def start_run(body: StartRunRequest):
    target_info = TARGETS.get(body.target)
    if not target_info:
        raise HTTPException(status_code=400, detail=f"Unknown target: {body.target}")
    if not body.drug_input.strip():
        raise HTTPException(status_code=400, detail="drug_input is required")

    stringency = STRINGENCY_MAP.get(body.stringency.lower(), STRINGENCY_MAP["balanced"])
    params = {
        "target": body.target,
        "uniprot_id": target_info["uniprot"],
        "chembl_id": target_info["chembl"],
        "drug_input": body.drug_input.strip(),
        "drug_smiles": body.drug_smiles.strip(),
        "confidence_mode": body.confidence_mode.upper(),
        "ic50_cutoff": stringency["ic50_cutoff"],
        "plddt_threshold": stringency["plddt_threshold"],
        "project_name": body.project_name.strip(),
    }
    session = await db.create_run(params)
    return {"run_id": session["run_id"]}


@router.get("/runs")
async def list_runs(limit: int = 30):
    """Recent runs summary for the landing-page 'Recent Analyses' panel."""
    sessions = await db.list_runs(limit)
    summaries = []
    for session in sessions:
        params = session.get("params", {})
        t4_result = session.get("tasks", {}).get("4", {}).get("result") or {}
        summaries.append({
            "run_id": session["run_id"],
            "created_at": session.get("created_at"),
            "status": session.get("status"),
            "stage": session.get("stage"),
            "project_name": params.get("project_name") or "",
            "target": params.get("target", ""),
            "drug_input": params.get("drug_input", ""),
            "verdict": t4_result.get("verdict"),
        })
    return {"runs": summaries}


@router.get("/run/{run_id}/state")
async def get_state(run_id: str):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    return session


@router.delete("/run/{run_id}")
async def delete_run(run_id: str):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    await db.delete_run(run_id)
    return {"status": "deleted"}


@router.post("/run/{run_id}/task/{task_num}/approve")
async def approve_task(run_id: str, task_num: int):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    key = str(task_num)
    if key not in session["tasks"]:
        raise HTTPException(status_code=400, detail="Invalid task number")

    session["tasks"][key]["approved"] = True
    session["tasks"][key]["status"] = "approved"

    # Sequential: 1→2→3→4
    next_task = task_num + 1
    if next_task <= 4:
        if session["tasks"][str(next_task)]["status"] not in {"running", "awaiting_review", "approved"}:
            session["tasks"][str(next_task)]["status"] = "pending"
        session["stage"] = next_task
    else:
        session["status"] = "complete"

    await db.update_run(run_id, session)
    return {"status": "ok", "session": session}


@router.post("/run/{run_id}/task/{task_num}/params")
async def update_params(run_id: str, task_num: int, body: ParamsRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    session["params"].update(body.params)
    for n in range(task_num, 5):
        k = str(n)
        if k in session["tasks"] and session["tasks"][k]["status"] == "approved":
            session["tasks"][k]["status"] = "stale"
            session["tasks"][k]["approved"] = False
    await db.update_run(run_id, session)
    return {"status": "ok", "session": session}


@router.post("/run/{run_id}/task/{task_num}/execute")
async def execute_task(run_id: str, task_num: int, background_tasks: BackgroundTasks):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    background_tasks.add_task(_run_task_bg, run_id, task_num)
    return {"status": "started"}


_TASK_STEPS = {
    1: [
        (5,  "Fetching AlphaFold structure..."),
        (40, "Resolving drug via PubChem..."),
        (80, "Computing Lipinski properties..."),
    ],
    2: [
        (5,  "Scanning protein surface for pockets..."),
        (50, "Scoring pockets by pLDDT confidence..."),
        (85, "Computing docking box..."),
    ],
    3: [
        (5,  "Fetching ChEMBL IC50 reference data..."),
        (40, "Training ML models (RF + XGB + LGB)..."),
        (80, "Predicting drug activity..."),
    ],
    4: [
        (10, "Computing ADMET properties..."),
        (60, "Running PAINS filter..."),
        (85, "Generating verdict..."),
    ],
}


async def _run_task_bg(run_id: str, task_num: int):
    import traceback as _tb
    from pipeline import task1, task2, task3, task4

    async def progress(pct: int, msg: str):
        await push_event(run_id, task_num, {"type": "task_progress", "task": task_num, "message": msg, "pct": pct})

    try:
        await db.update_task(run_id, task_num, {"status": "running"})
        await push_event(run_id, task_num, {"type": "task_started", "task": task_num})

        session = await db.get_run(run_id)
        if session is None:
            return

        task_fns = {1: task1.run, 2: task2.run, 3: task3.run, 4: task4.run}
        fn = task_fns[task_num]

        # Push first progress event immediately so spinner updates
        first_steps = _TASK_STEPS.get(task_num, [])
        if first_steps:
            await progress(first_steps[0][0], first_steps[0][1])

        # Run the task in a thread; push remaining progress events concurrently
        loop = asyncio.get_event_loop()

        async def _push_deferred_steps():
            for pct, msg in first_steps[1:]:
                await asyncio.sleep(1.2)
                await progress(pct, msg)

        task_future = loop.run_in_executor(None, fn, session)
        deferred = asyncio.ensure_future(_push_deferred_steps())
        result = await task_future
        deferred.cancel()

        await db.update_task(run_id, task_num, {"status": "awaiting_review", "result": result})
        await push_event(run_id, task_num, {"type": "task_complete", "task": task_num, "result": result})

    except Exception as exc:
        err = str(exc) or repr(exc)
        detail = _tb.format_exc()[-800:]
        try:
            await db.update_task(run_id, task_num, {"status": "error", "error": err, "traceback": detail})
        except Exception:
            pass
        await push_event(run_id, task_num, {"type": "task_error", "task": task_num, "error": err, "detail": detail})


@router.get("/run/{run_id}/task/{task_num}/stream")
async def stream_task(run_id: str, task_num: int):
    q = get_sse_queue(run_id, task_num)

    async def event_generator():
        while True:
            try:
                event = await asyncio.wait_for(q.get(), timeout=30.0)
                yield f"data: {json.dumps(event)}\n\n"
                if event.get("type") in ("task_complete", "task_error"):
                    break
            except asyncio.TimeoutError:
                yield ": heartbeat\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.post("/run/{run_id}/export")
async def export_run(run_id: str):
    import io
    import zipfile

    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("results.json", json.dumps(session, indent=2))
        zf.writestr("report.md", _build_report(session))

        t2 = session["tasks"].get("2", {}).get("result") or {}
        if t2.get("docking_box", {}).get("vina_config_text"):
            zf.writestr("docking_config.txt", t2["docking_box"]["vina_config_text"])

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=ntdscout_{run_id[:8]}.zip"},
    )


class DrugResolveRequest(BaseModel):
    drug_input: str


@router.post("/drugs/resolve")
async def resolve_drug_endpoint(body: DrugResolveRequest):
    if not body.drug_input.strip():
        raise HTTPException(status_code=400, detail="drug_input is required")
    from utils.drug import resolve_drug
    loop = asyncio.get_event_loop()
    try:
        result = await loop.run_in_executor(None, resolve_drug, body.drug_input.strip())
        return result
    except Exception as e:
        raise HTTPException(status_code=422, detail=str(e))


class ChatRequest(BaseModel):
    question: str
    session_results: dict


@router.post("/run/chat")
async def chat_endpoint(body: ChatRequest):
    from fastapi.responses import StreamingResponse as SR
    try:
        from utils.llm import answer_query
        def gen():
            for chunk in answer_query(body.question, body.session_results):
                yield chunk
        return SR(gen(), media_type="text/plain")
    except Exception as e:
        return {"error": str(e)}


class AIPocketRequest(BaseModel):
    pockets: list
    drug_name: str = "the drug"


@router.post("/run/{run_id}/ai/pockets")
async def ai_pocket_recommend(run_id: str, body: AIPocketRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    target = session["params"].get("target", "")
    loop = asyncio.get_event_loop()
    from utils.llm import recommend_pockets
    result = await loop.run_in_executor(
        None, recommend_pockets, body.pockets, body.drug_name, target
    )
    return {"text": result}


class AIDrugRequest(BaseModel):
    drug_name: str = ""
    ensemble_prob: float | None = None
    rank_vs_known: int | None = None
    n_reference_compounds: int = 0
    admet: dict = {}
    focus: str = ""
    target: str = ""


@router.post("/run/{run_id}/ai/drug-suggestions")
async def ai_drug_suggest(run_id: str, body: AIDrugRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    context = body.model_dump()
    context["target"] = session["params"].get("target", "")
    loop = asyncio.get_event_loop()
    from utils.llm import suggest_drug_modifications
    result = await loop.run_in_executor(None, suggest_drug_modifications, context)
    return {"text": result}


class AIVerdictRequest(BaseModel):
    drug_name: str = ""
    verdict: str = ""
    verdict_reason: str = ""
    ensemble_prob: float | None = None
    admet: dict = {}


@router.post("/run/{run_id}/ai/roadmap")
async def ai_verdict_roadmap(run_id: str, body: AIVerdictRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    context = body.model_dump()
    context["target"] = session["params"].get("target", "")
    loop = asyncio.get_event_loop()
    from utils.llm import generate_verdict_roadmap
    result = await loop.run_in_executor(None, generate_verdict_roadmap, context)
    return {"text": result}


class AIProteinRequest(BaseModel):
    plddt_mean: float = 0
    frac_high: float = 0
    n_residues: int = 0


@router.post("/run/{run_id}/ai/protein-quality")
async def ai_protein_quality(run_id: str, body: AIProteinRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    target = session["params"].get("target", "")
    loop = asyncio.get_event_loop()
    from utils.llm import protein_quality_comment
    result = await loop.run_in_executor(
        None, protein_quality_comment,
        body.plddt_mean, body.frac_high, body.n_residues, target
    )
    return {"text": result}


class AICustomRequest(BaseModel):
    question: str
    context: dict = {}


@router.post("/run/{run_id}/ai/ask")
async def ai_custom_ask(run_id: str, body: AICustomRequest):
    session = await db.get_run(run_id)
    if not session:
        raise HTTPException(status_code=404, detail="Run not found")
    # Build context from session results + any extra context passed
    all_tasks = {k: v.get("result") for k, v in session.get("tasks", {}).items() if v.get("result")}
    merged = {**all_tasks, **body.context, "target": session["params"].get("target", ""), "drug": session["params"].get("drug_input", "")}

    def gen():
        from utils.llm import answer_query
        for chunk in answer_query(body.question, merged):
            yield chunk

    return StreamingResponse(gen(), media_type="text/plain")


class VoiceConverseRequest(BaseModel):
    message: str
    history: list = []
    state: dict = {}
    run_id: str = ""


@router.post("/voice/converse")
async def voice_converse(body: VoiceConverseRequest):
    """LLM-powered voice turn with full pipeline context and logical action routing."""
    state = dict(body.state)
    run_id = body.run_id or state.get("run_id", "")

    if run_id:
        session = await db.get_run(run_id)
        if session:
            params = session.get("params", {})
            tasks = session.get("tasks", {})
            state["run_id"] = run_id
            state.setdefault("protein", params.get("target"))
            state.setdefault("drug", params.get("drug_input"))

            t1_result = tasks.get("1", {}).get("result") or {}
            pockets = t1_result.get("pockets", [])
            state["n_pockets"] = len(pockets) if pockets else None
            if pockets:
                p0 = pockets[0]
                state["top_pocket"] = (
                    f"Pocket {p0.get('label','A')} — pLDDT {p0.get('plddt_mean',0):.0f}%, "
                    f"V2 score {p0.get('v2_score',0):.2f}"
                )

            for i in range(1, 5):
                t = tasks.get(str(i), {})
                if t.get("approved"):
                    st = "complete"
                elif t.get("result"):
                    st = "done (awaiting approval)"
                else:
                    st = "pending"
                state[f"task{i}_status"] = st

    from utils.llm import voice_converse_stream

    async def _stream():
        for chunk in voice_converse_stream(body.message, body.history, state):
            yield chunk

    return StreamingResponse(
        _stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _build_report(session: dict) -> str:
    params = session.get("params", {})
    t2 = session["tasks"].get("2", {}).get("result") or {}
    t3 = session["tasks"].get("3", {}).get("result") or {}
    t4 = session["tasks"].get("4", {}).get("result") or {}
    admet = t4.get("admet", {})

    # Try Gemini for a richer narrative report
    gemini_narrative = _gemini_report(params, t2, t3, t4)

    lines = [
        "# NTD Scout — Drug Discovery Report",
        "",
        f"**Protein Target:** {params.get('target', 'N/A')}",
        f"**Drug Tested:** {params.get('drug_input', 'N/A')}",
        f"**Confidence Mode:** {params.get('confidence_mode', 'N/A')}",
        f"**IC50 Cutoff:** {params.get('ic50_cutoff', 'N/A')} nM",
        "",
        "## Verdict",
        f"### {t4.get('verdict', 'Pending')} ({t4.get('verdict_confidence', '')} confidence)",
        f"{t4.get('verdict_reason', '')}",
        "",
    ]

    if gemini_narrative:
        lines += ["## AI Analysis", gemini_narrative, ""]
    else:
        lines += ["## Summary"]
        for line in t4.get("summary", []):
            lines.append(f"- {line}")
        lines.append("")

    lines += ["## Binding Pocket Analysis"]
    n_pockets = t2.get("n_pockets", 0)
    pockets = t2.get("pockets", [])
    lines.append(f"{n_pockets} pocket(s) detected, {t2.get('n_phantom', 0)} phantom.")
    if pockets:
        top = pockets[0]
        lines += [
            f"- Top pocket pLDDT mean: {top.get('plddt_mean', 0):.1f}%",
            f"- V2 score: {top.get('v2_score', 0):.3f}",
            f"- Phantom: {'Yes' if top.get('is_phantom') else 'No'}",
        ]
    box = t2.get("docking_box", {})
    if box.get("center"):
        c = box["center"]
        lines += [
            "",
            "**Docking Box (AutoDock Vina config):**",
            "```",
            box.get("vina_config_text", ""),
            "```",
        ]

    lines += ["", "## Affinity Prediction"]
    prob = t3.get("ensemble_prob")
    if prob is not None:
        lines += [
            f"- Ensemble probability (active): **{prob:.3f}**",
            f"- Predicted: {'Active' if t3.get('predicted_active') else 'Inactive'}",
            f"- Rank vs {t3.get('n_reference_compounds', 0)} known compounds: #{t3.get('rank_vs_known', 'N/A')}",
            f"- Percentile: top {(100 - (t3.get('percentile_vs_known') or 0)):.0f}%",
        ]
    else:
        lines.append(f"- {t3.get('note', 'Not available')}")

    lines += [
        "", "## ADMET Properties",
        "| Property | Value | Pass |",
        "|---|---|---|",
        f"| Molecular Weight | {admet.get('mw')} Da | {'✓ ≤500' if _safe(admet, 'mw', 999) <= 500 else '✗ >500'} |",
        f"| LogP | {admet.get('logp')} | {'✓ ≤5' if _safe(admet, 'logp', 999) <= 5 else '✗ >5'} |",
        f"| H-Bond Donors | {admet.get('hbd')} | {'✓ ≤5' if _safe(admet, 'hbd', 99) <= 5 else '✗ >5'} |",
        f"| H-Bond Acceptors | {admet.get('hba')} | {'✓ ≤10' if _safe(admet, 'hba', 99) <= 10 else '✗ >10'} |",
        f"| TPSA | {admet.get('tpsa')} Å² | {'✓ ≤140' if _safe(admet, 'tpsa', 999) <= 140 else '✗ >140'} |",
        f"| Rotatable Bonds | {admet.get('rotatable_bonds')} | {'✓ ≤10' if _safe(admet, 'rotatable_bonds', 99) <= 10 else '✗ >10'} |",
        f"| GI Absorption | {admet.get('gi_absorption')} | — |",
        f"| BBB Penetrant | {'Yes' if admet.get('bbb_penetrant') else 'No'} | — |",
        f"| PAINS Alert | {'Yes' if admet.get('pains_flag') else 'No'} | {'FAIL' if admet.get('pains_flag') else 'PASS'} |",
    ]

    flags = admet.get("flags", [])
    if flags:
        lines += ["", "**Flags:**"]
        for f in flags:
            lines.append(f"- {f}")

    lines += [
        "", "---",
        "*Report generated by NTD Scout · AlphaFold pLDDT · ChEMBL IC50 · RDKit ADMET · XGBoost + LightGBM + Gemini AI*"
    ]
    return "\n".join(lines)


def _safe(d: dict, key: str, fallback: float) -> float:
    """None-safe dict access that returns fallback instead of None."""
    v = d.get(key)
    return fallback if v is None else v


def _gemini_report(params: dict, t2: dict, t3: dict, t4: dict) -> str:
    """Generate a narrative paragraph using Gemini. Returns empty string on failure."""
    try:
        import os
        import google.generativeai as genai
        api_key = os.getenv("GEMINI_API_KEY", "")
        if not api_key or not t4.get("verdict"):
            return ""

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.5-flash-lite")
        # fail fast on quota instead of the client's ~20s retry backoff
        try:
            from google.api_core.retry import Retry
            gen_opts = {"timeout": 20, "retry": Retry(predicate=lambda exc: False, deadline=20)}
        except Exception:
            gen_opts = {"timeout": 20}

        admet = t4.get("admet", {})
        prob = t3.get("ensemble_prob")
        n_ref = t3.get("n_reference_compounds", 0)
        rank = t3.get("rank_vs_known")

        prompt = f"""Write a concise scientific analysis (3-4 sentences, no bullet points, no headers) for a drug discovery report.

Context:
- Drug: {params.get('drug_input', 'Unknown')}
- Target: {params.get('target', 'Unknown')}
- Binding pockets: {t2.get('n_pockets', 0)} detected, top pocket pLDDT mean {t2.get('pockets', [{}])[0].get('plddt_mean', 0):.0f}%
- Affinity: {'probability ' + str(round(prob, 3)) + ' (' + ('active' if t3.get('predicted_active') else 'inactive') + ')' if prob is not None else 'not computed'}
- Rank: #{rank} of {n_ref} known compounds
- MW: {admet.get('mw')} Da, LogP: {admet.get('logp')}, TPSA: {admet.get('tpsa')} Å²
- Lipinski: {'pass' if admet.get('lipinski_pass') else 'fail'}, PAINS: {'alert' if admet.get('pains_flag') else 'clean'}
- Overall verdict: {t4.get('verdict')}

Write a paragraph a researcher could include in a paper or lab notebook. Focus on what the data means scientifically, not just what the numbers are."""

        resp = model.generate_content(prompt, request_options=gen_opts)
        return resp.text.strip()
    except Exception:
        return ""
