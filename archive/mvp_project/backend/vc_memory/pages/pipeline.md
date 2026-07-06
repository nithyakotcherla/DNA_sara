# Pipeline Page Knowledge — [P###] indexed

<!-- [P001] Top nav bar layout -->
[P001] TOP NAV: Yogkin logo | "Project · [name]" label | protein context chip | drug formula chip | Update button; height=52px; id=topnav

<!-- [P002] Main layout split -->
[P002] LAYOUT: Full-screen NGL 3D viewer (left ~60%) + analysis panel (right ~40%); section tabs across top

<!-- [P003] Section tabs -->
[P003] SECTION TABS: 5 horizontal tabs — Binding Site(1) | Docking(2) | Potency(3) | Safety(4) | Verdict(5); openSection(n) to navigate

<!-- [P004] AI drawer -->
[P004] AI DRAWER: Fixed right-edge slide-in panel; id=ai-drawer; class ai-open when visible; toggleAIDrawer() to toggle; width=370px; input=ai-chat-input; send=ai-chat-send

<!-- [P005] Export -->
[P005] EXPORT: nav-export-btn in top-right triggers downloadReport(); downloads ZIP of all results

<!-- [P006] Voice navigation keywords -->
[P006] NAV KEYWORDS: "binding site"/"section 1" → navigate(1); "docking" → navigate(2); "potency"/"affinity"/"binding affinity" → navigate(3); "safety"/"ADMET" → navigate(4); "verdict"/"results" → navigate(5)

<!-- [P007] Update button re-runs pipeline -->
[P007] UPDATE: Changing protein/drug in nav shows Update button; click re-runs full pipeline

<!-- [P008] openSection JS function -->
[P008] JS: openSection(n) navigates to section n; sets S.currentSection=n; S.visitedSections.add(n)

<!-- [P009] NGL viewer controls -->
[P009] NGL: S.nglStage = NGL.Stage instance; S.nglStage.setSpin(bool) toggles spin; S.nglStage.autoView() resets camera; colored by pLDDT (bfactor): green>90, cyan70-90, yellow50-70, red<50

<!-- [P010] Spin behavior -->
[P010] SPIN: Auto-starts 2.5s after protein loads; pauses on mouse interaction; resumes after 4s; _spinEnabled=true/false; _startSpin()/_stopSpin()

## Section Summaries
[P011] SECTION 1 BINDING SITE: Pocket cards (A/B/C), druggability scores, pLDDT%; select + confirm pocket
[P012] SECTION 2 DOCKING: Docking box wireframe; Vina score; occupancy %; residue contacts
[P013] SECTION 3 POTENCY: Ensemble probability gauge; 5 model scores; rank vs ChEMBL compounds
[P014] SECTION 4 SAFETY: Lipinski Rule of 5; ADMET table; MW/LogP/HBD/HBA/TPSA; PAINS flag
[P015] SECTION 5 VERDICT: PROMISING/MODERATE/WEAK badge; summary; export button

## Section Navigation State
[P016] STATE: S.currentSection (1-5); S.visitedSections (Set); S.doneSteps (Set); can navigate back to visited sections freely
