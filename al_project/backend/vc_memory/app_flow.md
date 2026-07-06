# App Flow — Full User Journey [G###]

<!-- [G001] App overview -->
[G001] APP: NTD Scout = single-page app at http://localhost:8000; FastAPI backend; single HTML frontend

<!-- [G002] Landing to pipeline transition -->
[G002] TRANSITION: "Start Lab" click → runAnalysis() → POST /run/start → gets run_id → pipeline page appears; S.runId set

<!-- [G003] State object S key fields -->
[G003] STATE OBJECT S: S.runId (empty=landing; uuid=pipeline); S.selectedProtein.name; S.resolvedDrug.name; S.task1/2/3/4 (null=pending, object=done); S.currentSection(1-5); S.selectedPockets[]; S.nglStage; S.selectedDisease

<!-- [G004] API endpoints -->
[G004] API: POST /run/start → {run_id}; GET /run/{id}/task/{n}/stream (SSE); POST /run/{id}/task/2/approve; POST /drugs/resolve → {drug info}; GET /health

<!-- [G005] Task execution order -->
[G005] TASK ORDER: Task1(structure+drug) → Task2(pocket detection) parallel with Task3(affinity) → Task4(verdict); Tasks 2+3 run in parallel after Task1; Task4 waits for both

<!-- [G006] SSE streaming -->
[G006] SSE: Each task streams via EventSource; events: task_started, task_progress, task_complete, task_error; frontend updates sections as events arrive

<!-- [G007] Session can be updated mid-pipeline -->
[G007] UPDATE MID-PIPELINE: User can change protein/drug in nav bar; Update button re-runs everything; shows "stale" badge on outdated sections

<!-- [G008] Export -->
[G008] EXPORT: downloadReport() → POST /run/{id}/export → returns ZIP with all results, ADMET report, docking config

<!-- [G009] NGL stage management -->
[G009] NGL STAGE: S.nglStage = NGL.Stage instance; initialized on pipeline page load; S.proteinComp = NGL protein component; S.drugComp = NGL drug component; S.pocketCageComps[] = cage shapes per pocket

<!-- [G010] Voice endpoint -->
[G010] VOICE API: POST /voice/turn → {action, params, speech, confirm, type} (or SSE stream with speech event first then action event)

## Phase 1 — Landing (no run_id)
[G011] LANDING PHASE: S.runId = ""; page=landing; user sets up name + disease + protein + drug; state fields: S.projectName, S.selectedDisease, S.selectedProtein, S.resolvedDrug

## Phase 2 — Pipeline (has run_id)
[G012] PIPELINE PHASE: S.runId = uuid; tasks execute; sections fill in; user navigates 1-5; can export at any time
