# Landing Page Knowledge — [L###] indexed

<!-- [L001] Step 1: project name input, front of card -->
[L001] LAYOUT: Step 1 (front of card) = project name input field, center of screen; id=l-name-input

<!-- [L002] Step 2: back of card, two tabs -->
[L002] LAYOUT: Step 2 (back of card) = two tabs at top: Tab-1 Protein, Tab-2 Drug

<!-- [L003] Disease dropdown: 3 options -->
[L003] DISEASE OPTIONS: 3 choices in dropdown (id=lcb-disease-sel) — Chagas Disease=chagas, Leishmaniasis=leish, Sleeping Sickness=sleep

<!-- [L004] Disease ordinals when none selected -->
[L004] ORDINAL DISEASE: No disease yet → 1st=Chagas, 2nd=Leishmaniasis, 3rd=Sleeping Sickness

<!-- [L005] Chagas proteins -->
[L005] PROTEIN LIST Chagas: Cruzain[1], TcGAPDH[2], TcTIM[3] — in dropdown order (id=lcb-protein-sel)

<!-- [L006] Leish proteins -->
[L006] PROTEIN LIST Leishmaniasis: LmPTR1[1], LiDHFR[2], LiTXNPx[3]

<!-- [L007] Sleep proteins -->
[L007] PROTEIN LIST Sleep Sickness: TbDHFR[1], TbPTR1[2], TbAK[3], TbTIM[4]

<!-- [L008] Protein preview NGL viewer -->
[L008] PROTEIN PREVIEW: Right panel = NGL 3D viewer showing AlphaFold structure with bfactor coloring (pLDDT colors)

<!-- [L009] Drug input auto-resolve -->
[L009] DRUG INPUT: Text field on Drug tab; auto-resolves via PubChem/ChEMBL after 600ms debounce; shows 2D SVG + 3Dmol viewer when resolved; green border = success

<!-- [L010] Start Lab button -->
[L010] START LAB: Cyan/teal button bottom-right; disabled until protein selected AND drug resolved; click triggers runAnalysis() JS function

<!-- [L011] DOM element IDs -->
[L011] DOM: name=l-name-input; disease=lcb-disease-sel; protein=lcb-protein-sel; drug SMILES field on drug tab; next-btn=lcb-next-btn; back-btn=lcb-back-btn

<!-- [L012] Flip card mechanism -->
[L012] CARD FLIP: _doFlip() function or l-name-enter-btn click flips landing card from front to back

<!-- [L013] Tab navigation -->
[L013] TABS: lcb-next-btn advances from Protein tab to Drug tab; lcb-back-btn returns

<!-- [L014] Drug quick-select chips -->
[L014] DRUG CHIPS: Small clickable chips with common NTD drugs: Benznidazole, Miltefosine, WR99210, Methotrexate etc. — clicking auto-fills and resolves

## Color Meanings
[L015] COLORS: CYAN/TEAL = active/enabled button; GREY/DISABLED = not yet clickable; GREEN checkmark = drug resolved

## Voice Actions on Landing
[L016] VOICE SETUP: fill_name("name") → select_disease("chagas|leish|sleep") → select_protein("Cruzain") → select_drug("Benznidazole") → next_tab() → start_analysis()
[L017] MISSING: "what's missing?" → list incomplete fields from state (name, disease, protein, drug)
