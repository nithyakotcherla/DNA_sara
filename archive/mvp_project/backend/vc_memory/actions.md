# All Available Actions — [A###] indexed

## Navigation [A001-A010]

<!-- [A001] rotate action -->
[A001] rotate: {"direction":"right|left|up|down|right-up|right-down|left-up|left-down", "degrees":45}
  Used for: "rotate right", "turn left", "spin right 90 degrees"
  Default degrees = 45 if not specified

<!-- [A002] zoom action -->
[A002] zoom: {"direction":"in|out|reset"}
  Used for: "zoom in", "zoom out", "reset zoom", "zoom to pocket", "zoom to drug"

<!-- [A003] spin action -->
[A003] spin: {"enabled":true|false}
  Used for: "start spinning", "stop spin", "toggle rotation", "pause rotation"

<!-- [A004] navigate action -->
[A004] navigate: {"section":1}  (1-5)
  Used for: "go to binding site" (1), "docking" (2), "potency" (3), "safety" (4), "verdict" (5)
  Also: "next section" → S.currentSection+1; "back" → S.currentSection-1

## Landing Page Setup [A005-A013]

<!-- [A005] select_disease -->
[A005] select_disease: {"disease":"chagas"}  (chagas|leish|sleep)
  DOM: changes lcb-disease-sel value + dispatches 'change' event
  Used for: "select Chagas", "Leishmaniasis", "Sleeping Sickness", "the first disease"

<!-- [A006] select_protein -->
[A006] select_protein: {"protein":"Cruzain"}
  Valid: Cruzain, TcGAPDH, TcTIM (Chagas); LmPTR1, LiDHFR, LiTXNPx (Leish); TbDHFR, TbPTR1, TbAK, TbTIM (Sleep)
  DOM: changes lcb-protein-sel value + dispatches 'change' event
  REQUIRES: disease selected first (UI constraint)

<!-- [A007] select_drug -->
[A007] select_drug: {"drug":"Benznidazole"}
  DOM: fills drug input field + triggers 'input' event → auto-resolves after 600ms
  Used for: "search for [drug]", "lookup [drug]", "use [drug]", "try [drug]"

<!-- [A008] fill_name -->
[A008] fill_name: {"name":"NTD Project Alpha"}
  DOM: sets l-name-input value; does NOT auto-flip card — user confirms with Enter or next phrase
  Used for: "name my project [name]", "call it [name]", "project name is [name]"

<!-- [A009] start_analysis -->
[A009] start_analysis: {}
  DOM: triggers run-btn click OR runAnalysis() JS function
  CRITICAL: ONLY fire when name + protein + drug all confirmed ready in state
  Used for: "start", "run", "start the lab", "begin analysis", "go"

<!-- [A010] next_tab -->
[A010] next_tab: {}
  DOM: clicks lcb-next-btn (advances Protein tab to Drug tab)
  Used for: "next", "go to drug tab", "move to drug", "continue to drug"

## Pipeline Actions [A011-A015]

<!-- [A011] select_pocket -->
[A011] select_pocket: {"index":0}  (0=A, 1=B, 2=C, 3=D, 4=E)
  JS: calls selectPocket(index, S.task2.pockets)
  Used for: "select pocket A", "pocket 1", "the first pocket", "try pocket B"

<!-- [A012] confirm_pocket -->
[A012] confirm_pocket: {}
  DOM: clicks confirm-pocket-btn OR calls confirmPocket() JS function
  Used for: "confirm", "confirm pocket", "lock in", "proceed with this pocket"

<!-- [A013] open_ai -->
[A013] open_ai: {}
  JS: calls toggleAIDrawer() if drawer is currently closed
  Used for: "open AI", "show AI", "talk to AI", "open Yokin chat", "help me"

<!-- [A014] close_ai -->
[A014] close_ai: {}
  JS: calls toggleAIDrawer() if drawer is currently open
  Used for: "close AI", "hide AI", "dismiss", "close chat"

<!-- [A015] export -->
[A015] export: {}
  JS: calls downloadReport()
  Used for: "export", "download", "save results", "download ZIP", "export report"

<!-- [A016] answer (speech only) -->
[A016] answer: {}
  No UI action; Yokin speaks the speech field only
  Used for: all information questions, explanations, confirmations without action

## Multi-step Actions
[A017] multi: {"steps":[{"action":"select_disease","params":{"disease":"chagas"}},{"action":"select_protein","params":{"protein":"Cruzain"}}]}
  Executes steps sequentially with 400ms delay between each
  Used for: "select Chagas and then Cruzain", compound setup commands

## CRITICAL RULES
[A018] NEVER fire start_analysis unless: state.l_name is set + state.disease is set + state.protein is set + state.drug_resolved=true
[A019] Disease MUST be selected before protein (UI constraint — protein dropdown hidden until disease chosen)
[A020] Drug must RESOLVE (green border) not just typed — drug_resolved must be true in state
[A021] Direct commands (rotate/zoom/spin/navigate/open_ai/close_ai/export) always confidence=1.0; skip Phase 2
