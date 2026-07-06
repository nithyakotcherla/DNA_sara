# CLAUDE.md - NTD Scout MVP

## What This Project Is

NTD Scout is a drug discovery web platform for Neglected Tropical Diseases (Chagas, Leishmaniasis, Sleeping Sickness). It runs a 4-task ML pipeline on protein targets to find drug candidates. The MVP adds voice interaction and hand gesture computer vision on top of the core pipeline.

**Team:** Yogesh SJ (ML Pipeline + MLOps), Kishore G (Frontend + Backend), Nithya NK (RAG + AI)

**Audience for demo:** Non-technical professors and researchers.

**One-line pitch:** "You speak a disease name. The app finds the vulnerable spots on the parasite's protein, tests drug molecules against those spots, and shows you the best candidates in 3D - while you rotate the protein with your hand."

---

## Architecture

```
Browser (React + Vite)                    Server (FastAPI)
------------------------------            -------------------------
MediaPipe Hands (WASM/JS)                 WS  /voice
  - gesture detection                       - receives audio chunks
  - zero server touch                       - returns transcript + intent

NGL Viewer (WebGL)                        POST /run/start
  - 3D protein visualization                - creates session, returns run_id
  - zero server touch
                                          SSE  /run/{id}/task/{n}/stream
Web Speech API                              - streams task progress + results
  - voice capture (push-to-talk)
  - zero server touch                     POST /run/{id}/task/{n}/approve
                                            - approves result, unlocks next task
SpeechSynthesis API
  - voice output (TTS)                    POST /run/{id}/task/{n}/params
  - zero server touch                       - updates params before re-run

React State                               GET  /run/{id}/state
  - session, task results                   - full session (for page reload)
  - stepper UI
                                          POST /run/{id}/export
                                            - returns ZIP of all results
```

**Key principle:** MediaPipe (CV) and NGL Viewer (3D) run entirely in the browser. They never hit the server. Voice goes over WebSocket. ML pipeline runs in a thread pool via `run_in_executor` so it never blocks the FastAPI event loop. All 4 concurrent tasks are architecturally isolated.

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Vite + React | Fast dev, component model for stepper UI, no rerun problem |
| 3D Viewer | NGL Viewer (CDN or npm) | Browser WebGL, pLDDT coloring built in, lighter than Molstar |
| Hand Gesture | MediaPipe Hands JS | Google, free, 30fps on CPU, 21 landmarks per hand |
| Voice Input | Web Speech API (browser) | Free, built-in Chrome, zero install |
| Voice Output | SpeechSynthesis API (browser) | Free, built-in, zero install |
| Backend | FastAPI + Uvicorn | Async, WebSocket, SSE, BackgroundTasks |
| ML Runtime | joblib + scikit-learn + XGBoost + LightGBM | Same as research notebooks, zero rewrite |
| Pocket Detection | P2Rank (subprocess) + our pLDDT V2 scoring on top | Better than DBSCAN alone |
| Chem Processing | RDKit | Server-side ECFP4 fingerprints |
| Structure | BioPython + httpx (async) | PDB parsing + non-blocking AlphaFold fetch |
| LLM Primary | Gemini 2.0 Flash (Google AI Studio) | Free, 1500 req/day, large context, streaming |
| LLM Voice Fast | Groq (Llama-3.1-8B) | Free, ~500 tok/s, best for low-latency voice intent |
| Experiment Tracking | MLflow (mlruns/ from research project) | Already set up |
| Database | SQLite (dev) / PostgreSQL (prod) | Session state, run history |
| PDF | ReportLab + RDKit MolDraw2D | Downloadable research report |
| Deployment | Render free tier (FastAPI) + Vercel (React) | Both free, both work |

**API keys - get these before starting:**
- Gemini: aistudio.google.com -> Get API key (Google account, no card needed)
- Groq: console.groq.com -> Create API Key (no card needed)

Put in `.env`:
```
GEMINI_API_KEY=your-key
GROQ_API_KEY=your-key
```

**Note:** Claude Pro, ChatGPT Plus, and Gemini Pro subscriptions do NOT include API credits. Use Google AI Studio (free) and Groq (free) instead.

---

## The 3 Inputs (simplified from many)

1. **Target protein** - dropdown by common name (Cruzain, TbDHFR, LmPTR1, etc.) - not UniProt IDs
2. **Confidence mode** - 3 tiles: Trust fully (C1) / Weight by confidence (C4) / Filter uncertain (C3)
3. **Stringency** - slider: Exploratory / Balanced / Stringent (maps IC50 cutoff + pLDDT threshold together)

Advanced settings (DBSCAN epsilon, nBits, SMOTE ratios) hidden in an accordion. Users should not need them.

---

## The 4 Pipeline Tasks

### Task 1 - Pocket Detection
- Fetch AlphaFold PDB from `https://alphafold.ebi.ac.uk/files/AF-{UniProtID}-F1-model_v6.pdb`
- Parse B-factor column for per-residue pLDDT (use BioPython)
- Run P2Rank as subprocess: `java -jar p2rank.jar predict -f protein.pdb -o output/`
- Apply our V2 scoring on top of P2Rank pockets: `burial x frac_gte90` (pLDDT-weighted)
- Flag phantom pockets: `frac_lt70 > 0.1`
- Output: ranked pocket list with center XYZ, size, V2 score, pLDDT mean, phantom flag

### Task 2 - Binding Affinity Prediction
- Fetch IC50 data from ChEMBL: `https://www.ebi.ac.uk/chembl/api/data/activity?target_chembl_id={ID}&standard_type=IC50`
- Labels: active <= 10,000 nM, inactive >= 100,000 nM, grey zone excluded
- Features: ECFP4 (2048-bit radius=2) + 12 RDKit descriptors = 2060-dim vector per compound
- Run all 5 model variants: RF, XGB, LGB, LGB+BorderlineSMOTE, XGB Focal proxy
- Platt calibration on all outputs
- Output: ranked compound list with active probability + all 5 model scores

### Task 3 - Docking Box Generator
- C4 soft-weighted centroid: `np.average(coords, weights=plddt/100)`
- Box dimensions from pocket residue cloud extent
- Output: center XYZ + box size + downloadable AutoDock Vina `.txt` config
- Side-by-side C1 vs C4 comparison (DCA 22.7A vs 25.5A)

### Task 4 - HTS Hit Classifier
- XGBoost Focal Loss (custom `obj` function, not native flag)
- G-mean optimized threshold per disease (3 separate thresholds)
- Async batch processing for large CSV uploads
- Output: ranked hit list with confidence, disease-specific threshold applied

---

## Interactive Pipeline Stepper

The pipeline pauses after each task. User sees the result and chooses what to do next.

**4 patterns:**
- Approve and continue (`"continue"` / `"looks good"` / click button)
- Modify param and re-run (`"try C1 instead"` / `"re-run with confidence mode 1"`)
- Change what passes downstream (`"use pocket 2"` - no re-run needed)
- Stop and export (`"stop here, download results"`)

**Session state object:**
```python
session = {
  "run_id": "uuid",
  "stage": 1,
  "status": "awaiting_review",
  "tasks": {
    1: {"params": {}, "result": None, "approved": False},
    2: {"params": {}, "result": None, "approved": False},
    3: {"params": {}, "result": None, "approved": False},
    4: {"params": {}, "result": None, "approved": False},
  }
}
```

Tasks 2 and 3 run in parallel (both depend only on Task 1). Task 4 waits for both.

**Rewind:** any completed task can be re-opened and re-run. Downstream tasks show "stale" badge. Previous results preserved.

**URL:** `/run/{run_id}/task/{n}` - shareable and reload-safe.

---

## Voice Interaction

Push-to-talk button (bottom-right corner, always visible).

```
Browser mic (getUserMedia)
  -> MediaRecorder (audio chunks)
  -> WebSocket to FastAPI /voice
  -> Groq API (Llama-3.1-8B, fast transcription or use browser Web Speech API)
  -> Gemini/Groq (intent parsing: approve / re-run / select / stop / query)
  -> Pipeline action fires
  -> Text response from Gemini
  -> Browser SpeechSynthesis (TTS back to user)
```

**Intent categories:**
- `approve` - "continue", "looks good", "proceed", "next"
- `rerun_param` - "try C1", "use C1 instead", "change to strict mode"
- `select` - "use pocket 2", "switch to compound 3"
- `stop_export` - "stop here", "download", "export"
- `query` - anything else -> goes to LLM chatbot with current results as context

If confidence is low, show transcription + chips: `[approve] [re-run with C1] [use pocket 2]`

Voice does NOT control: epsilon, nBits, SMOTE ratios, floats. Only discrete named options.

---

## Hand Gesture CV

MediaPipe Hands runs in the browser (JavaScript, WASM). Never touches the server.

```javascript
// In React component (useEffect)
const hands = new Hands({ locateFile: (f) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}` });
hands.onResults((results) => {
  const gesture = classifyGesture(results.multiHandLandmarks[0]);
  if (gesture === 'rotate') nglViewer.current.controls.rotate(deltaX, deltaY);
  if (gesture === 'zoom')   nglViewer.current.controls.zoom(delta);
  if (gesture === 'reset')  nglViewer.current.autoView();
});
```

**3 gestures only (reliable in any lighting):**
- Open palm moving left/right -> rotate protein on Y axis
- Pinch (thumb + index) in/out -> zoom
- Fist closed -> reset to default view
- Point (index extended) + hold 1s -> hover tooltip on nearest pocket

---

## Live Dashboard

SSE from FastAPI + EventSource in React.

```javascript
const source = new EventSource(`/run/${runId}/task/1/stream`);
source.onmessage = (e) => {
  const event = JSON.parse(e.data);
  // event.type: task_started | task_progress | task_complete | task_error
  updateTaskState(event);
};
```

UI: static pipeline diagram with colored stage badges. Metric bar at top: pockets found / active compounds / best AUROC / run time. Alert banners for known issues.

---

## Project File Structure

```
mvp_project/
├── CLAUDE.md              <- this file
├── prompt.md              <- AI build prompt
├── .env                   <- API keys (never commit)
├── .env.example           <- template without keys
│
├── backend/
│   ├── main.py            <- FastAPI app entry point
│   ├── routes/
│   │   ├── pipeline.py    <- /run endpoints
│   │   ├── voice.py       <- /voice WebSocket
│   │   └── admin.py       <- /admin routes
│   ├── pipeline/
│   │   ├── task1.py       <- pocket detection (P2Rank + V2 scoring)
│   │   ├── task2.py       <- affinity prediction
│   │   ├── task3.py       <- docking box
│   │   └── task4.py       <- hit classification
│   ├── models/            <- joblib pkl files
│   │   ├── task2_rf.pkl
│   │   ├── task2_xgb.pkl
│   │   ├── task2_lgb.pkl
│   │   ├── task2_lgb_bsmote.pkl
│   │   ├── task2_xgb_focal.pkl
│   │   └── task4_xgb_focal.pkl
│   ├── utils/
│   │   ├── pdb.py         <- AlphaFold fetch + BioPython parser
│   │   ├── chembl.py      <- ChEMBL IC50 fetch
│   │   ├── featurize.py   <- ECFP4 + RDKit descriptors
│   │   └── llm.py         <- Gemini + Groq clients
│   ├── db.py              <- SQLite session store
│   └── requirements.txt
│
├── frontend/              <- Vite + React
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── PipelineStepper.jsx   <- 4-task stepper
│   │   │   ├── ProteinViewer.jsx     <- NGL Viewer wrapper
│   │   │   ├── GestureDetector.jsx   <- MediaPipe Hands
│   │   │   ├── VoiceButton.jsx       <- push-to-talk
│   │   │   ├── TaskCard.jsx          <- per-task result + actions
│   │   │   ├── Dashboard.jsx         <- live metrics bar
│   │   │   └── ChatPanel.jsx         <- LLM chatbot
│   │   ├── hooks/
│   │   │   ├── useSession.js         <- run state management
│   │   │   ├── useSSE.js             <- EventSource hook
│   │   │   └── useVoice.js           <- WebSocket + SpeechSynthesis
│   │   └── api.js                    <- fetch wrappers
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
└── p2rank/                <- P2Rank JAR + config
    └── p2rank.jar
```

---

## NTD Target Proteins

| Target | Disease | UniProt | ChEMBL ID |
|---|---|---|---|
| Cruzain | Chagas | P25779 | CHEMBL3563 |
| TcTryR | Chagas | - | CHEMBL5131 |
| TbTryR | Sleeping Sickness | - | CHEMBL1837 |
| LiTryR | Leishmaniasis | - | CHEMBL1944501 |
| LmPTR1 | Leishmaniasis | Q8I2W2 | CHEMBL6194 |
| TbPTR1 | Sleeping Sickness | Q584J3 | - |
| TbDHFR | Sleeping Sickness | P28891 | - |
| LiDHFR | Leishmaniasis | Q94527 | - |
| LiTXNPx | Leishmaniasis | P19880 | - |

---

## Known Issues and Fixes

| Issue | Fix |
|---|---|
| AlphaFold model_v4 returns 404 | Use model_v6 in URL |
| pLDDT in PDB is in B-factor column | Parse with BioPython `atom.bfactor` |
| ChEMBL organism-level IDs return too few records | Use protein-level IDs above |
| P2Rank needs Java runtime | Include JRE in Docker image or use system Java |
| MediaPipe in React requires HTTPS | Use Vite HTTPS plugin in dev, or localhost exception |
| NGL Viewer + React - use useRef on div container | Never let React re-render the viewer div |

---

## How to Run (Dev)

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev   # Vite dev server on port 5173

# .env (in backend/)
GEMINI_API_KEY=your-key
GROQ_API_KEY=your-key
```

---

## Research Context

The 4 ML tasks in this MVP are based on published research that beats baselines:
- Task 1: AUROC 0.926 vs baseline 0.679 (pLDDT-aware V2 scoring)
- Task 2: AUROC 0.906 vs Sanchez-Garcia 2023 benchmark (0.880)
- Task 3: DCA 22.7A vs 25.5A baseline (C4 soft centroid, 11% better)
- Task 4: G-mean 0.842 at 0.17-1.45% active rate (XGBoost Focal Loss)

The core research contribution is using AlphaFold's pLDDT confidence score as a soft weight (not a hard filter) across all 4 tasks. This idea runs through every part of the pipeline.
