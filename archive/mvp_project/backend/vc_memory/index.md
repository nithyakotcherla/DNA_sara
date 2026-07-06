# Master Index — Yokin vc_memory
# Phase 1 compact lookup table — one line per fact

## LANDING PAGE [L001–L099]
[L001] STEP1: Front of flip card = project name text input, center screen; Enter or arrow button to flip
[L002] STEP2: Back of flip card = two tabs at top: Tab-1 Protein, Tab-2 Drug
[L003] DISEASE OPTIONS: 3 choices — "Chagas Disease"=chagas, "Leishmaniasis"=leish, "Sleeping Sickness"=sleep
[L004] ORDINAL DISEASE: If no disease selected → 1st=Chagas 2nd=Leish 3rd=Sleep
[L005] PROTEINS CHAGAS: Cruzain[1], TcGAPDH[2], TcTIM[3]
[L006] PROTEINS LEISH: LmPTR1[1], LiDHFR[2], LiTXNPx[3]
[L007] PROTEINS SLEEP: TbDHFR[1], TbPTR1[2], TbAK[3], TbTIM[4]
[L008] PROTEIN PREVIEW: Right panel = NGL 3D viewer, AlphaFold structure, bfactor coloring
[L009] DRUG INPUT: Text field; auto-resolves 600ms after typing; shows 2D SVG+3D on resolve
[L010] START LAB: Cyan/teal button; disabled until protein selected AND drug resolved
[L011] DOM IDS: name=l-name-input; disease=lcb-disease-sel; protein=lcb-protein-sel; drug=lcb-drug-inp
[L012] FLIP CARD: _doFlip() or l-name-enter-btn flips card Step1 to Step2
[L013] NEXT TAB: Advance Protein tab to Drug tab; lcb-next-btn click
[L014] DRUG CHIPS: Quick-select buttons for common NTD drugs shown on drug tab

## PIPELINE PAGE [P001–P099]
[P001] TOP NAV: Logo | Project name | protein chip | drug formula chip | Update button
[P002] LAYOUT: NGL 3D viewer left 60% + analysis panel right 40%; section tabs across top
[P003] SECTION TABS: 5 tabs — Binding Site(1)|Docking(2)|Potency(3)|Safety(4)|Verdict(5)
[P004] AI DRAWER: Fixed right-edge slide-in; toggleAIDrawer() opens/closes; id=ai-drawer; class=ai-open when open
[P005] EXPORT: nav-export-btn triggers downloadReport(); downloads ZIP of all results
[P006] NAV KEYWORDS: "binding site"=sec1; "docking"=sec2; "potency"/"affinity"=sec3; "safety"/"ADMET"=sec4; "verdict"/"result"=sec5
[P007] UPDATE: Changing protein or drug in nav shows Update button; click re-runs full pipeline
[P008] JS NAVIGATE: openSection(n) navigates to section n (1-5)

## SECTION 1 — BINDING SITE [S1001–S1099]
[S1001] POCKET CARDS: Each card: letter(A/B/C), druggability arc 0-100, size(residues), volume(A3), pLDDT%
[S1002] PHANTOM BADGE: Shown when >10% pocket residues pLDDT<70; treat cautiously
[S1003] SELECT POCKET: selectPocket(idx,pockets); index 0=PocketA, 1=PocketB, 2=PocketC
[S1004] CONFIRM: confirm-pocket-btn click triggers confirmPocket() advances to Section 2
[S1005] POCKET ORDINALS: "first"/"pocket 1"=PocketA, "second"=PocketB, "third"=PocketC
[S1006] PLDDT COLORS: GREEN>90%(reliable), CYAN70-90%(confident), YELLOW50-70%(moderate), RED<50%(disordered)
[S1007] RECOMMEND POCKET: Highest druggability score unless phantom; prefer pLDDT>70

## SECTION 2 — DOCKING [S2001–S2099]
[S2001] DOCKING VIEW: 3D protein + yellow wireframe docking box + drug molecule ball+stick
[S2002] VINA SCORE: kcal/mol; -7 to -10=good; <-10=very strong; more negative=better
[S2003] C4 MODE: Box placement uses soft pLDDT weighting; most accurate
[S2004] OCCUPANCY: Binding occupancy % = drug volume/box volume; higher=tighter fit

## SECTION 3 — POTENCY [S3001–S3099]
[S3001] ENSEMBLE PROB: 0-100% active probability from 5 models; >80%=strong; 60-80%=moderate; <60%=weak
[S3002] MODELS: RF|XGB|LGB|LGB+BSMOTE|XGB-Focal; ensemble = average of all 5
[S3003] RANK: Where drug ranks vs ChEMBL training compounds for this target protein

## SECTION 4 — SAFETY [S4001–S4099]
[S4001] LIPINSKI: MW<500Da, LogP<5, HBD<=5, HBA<=10; violating >1 rule = poor oral absorption
[S4002] PAINS: Pan-assay interference flag; if present compound may give false-positive results
[S4003] TPSA: <90A2=CNS penetration; <140A2=oral absorption; >140A2=poor oral absorption

## SECTION 5 — VERDICT [S5001–S5099]
[S5001] VERDICT BADGE: PROMISING(green), MODERATE(yellow/amber), WEAK(red)
[S5002] EXPORT VERDICT: "Export Full Report" button in Section 5; also nav-export-btn

## ORDINAL RESOLUTION [O001–O005]
[O001] USE ordinal_context.md when user says: first/second/third/that one/this one/the highlighted one/the last one
[O002] POCKET ORDINALS: first=PocketA(idx0), second=PocketB(idx1), third=PocketC(idx2), last=highest index
[O003] PROTEIN ORDINALS: depend on selected disease; Chagas first=Cruzain second=TcGAPDH third=TcTIM
[O004] DEMONSTRATIVE: "that one"/"this one"/"the highlighted one" = currently selected item from state
[O005] OUT-OF-RANGE: if user says "fourth" but only 3 pockets exist → ask clarification

## ACTIONS [A001–A016]
[A001] rotate: {direction:"right|left|up|down", degrees:45} — rotate 3D viewer
[A002] zoom: {direction:"in|out|reset"} — zoom 3D camera
[A003] spin: {enabled:true|false} — toggle auto-rotation
[A004] navigate: {section:1-5} — open pipeline section
[A005] select_disease: {disease:"chagas|leish|sleep"}
[A006] select_protein: {protein:"Cruzain|TcGAPDH|TcTIM|LmPTR1|LiDHFR|LiTXNPx|TbDHFR|TbPTR1|TbAK|TbTIM"}
[A007] select_drug: {drug:"<name>"} — fill drug field + trigger auto-resolve
[A008] fill_name: {name:"<project name>"} — fill l-name-input
[A009] start_analysis: {} — ONLY when name+protein+drug all ready
[A010] next_tab: {} — advance Protein tab to Drug tab
[A011] select_pocket: {index:0} — 0=PocketA 1=PocketB 2=PocketC
[A012] confirm_pocket: {} — confirm pocket; advances to Docking
[A013] open_ai: {} — open AI drawer
[A014] close_ai: {} — close AI drawer
[A015] export: {} — trigger downloadReport()
[A016] answer: {} — speech only, no UI action

## DOMAIN EXPERT [D001–D057]
[D001] Chagas Disease: ~10.5M infected; T. cruzi; Benznidazole/Nifurtimox; no chronic cure
[D002] Leishmaniasis: ~1.1M new/yr; Leishmania spp.; Miltefosine(oral)/AmB; no vaccine
[D003] HAT/Sleeping Sickness: T. brucei; tsetse fly; Pentamidine(S1)/NECT(S2); Melarsoprol kills 5-10%
[D004] Cruzain: Chagas; P25779; cysteine protease; S2 pocket differs from human; K11777 clinical candidate
[D005] TcGAPDH: Chagas; P04785; glycolytic enzyme in glycosomes; Gossypol inhibitor
[D006] TcTIM: Chagas; P04789; obligate homodimer; Cys15 at interface = parasite-selective
[D007] LmPTR1: Leish; Q8I2W2; antifolate bypass; MUST dual-target PTR1+DHFR
[D008] LiDHFR: Leish; Q94527; bifunctional DHFR-TS; dual PTR1+DHFR required
[D009] LiTXNPx: Leish; P19880; tryparedoxin peroxidase; trypanothione pathway; no human equivalent
[D010] TbDHFR: Sleep; P28891; 28% identity with human DHFR; Thr86 selectivity; WR99210 best
[D011] TbPTR1: Sleep; Q584J3; PTR1 bypass same as LmPTR1; no human ortholog
[D012] TbAK: Sleep; Q57ZP1; purine salvage; T. brucei purine auxotrophic; 5-Iodotubercidin
[D013] TbTIM: Sleep; P29620; obligate homodimer; bloodstream entirely glycolysis-dependent
[D025] pLDDT: AlphaFold confidence 0-100; B-factor column; green>90 cyan70-90 yellow50-70 red<50
[D026] Druggability score 0-100: pLDDT*35%+size*25%+non-phantom*15%+burial*15%+fit*10%
[D029] C4(soft pLDDT weight) beats C2(hard filter); binding-site loops pLDDT50-70 are real; DCA=22.7A vs 25.5A
[D054] Benchmarks: Task1 AUROC=0.926 vs 0.679; Task2 AUROC=0.906 vs 0.880; Task3 DCA=22.7A(C4) vs 25.5A(C1); Task4 G-mean=0.842
