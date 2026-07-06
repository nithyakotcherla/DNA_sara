# Section 1 — Binding Site [S1###]

<!-- [S1001] Pocket cards display -->
[S1001] POCKET CARDS: Right panel shows one card per detected pocket sorted by druggability score; each card: letter(A/B/C...), rank, druggability arc(0-100), size(residues), volume(A3), pLDDT%

<!-- [S1002] Phantom badge -->
[S1002] PHANTOM BADGE: Orange warning badge on pocket card when >10% pocket residues pLDDT<70; means pocket may not exist in real structure; treat results cautiously

<!-- [S1003] selectPocket JS function -->
[S1003] SELECT JS: selectPocket(idx, pockets) — zero-based index; 0=PocketA, 1=PocketB, 2=PocketC; highlights pocket in 3D viewer with icosahedral wireframe cage

<!-- [S1004] Confirm button -->
[S1004] CONFIRM: id=confirm-pocket-btn; triggers confirmPocket() JS function; advances to Docking section (2); disabled until pocket selected

<!-- [S1005] Pocket ordinals -->
[S1005] POCKET ORDINALS: "first"/"pocket 1"/"the top one"=PocketA(index 0); "second"/"pocket 2"=PocketB(index 1); "third"/"pocket 3"=PocketC(index 2); check n_pockets before resolving

<!-- [S1006] pLDDT color reference -->
[S1006] PLDDT COLORS: GREEN >90% = very reliable; CYAN/BLUE 70-90% = confident; YELLOW/ORANGE 50-70% = moderate, use cautiously; RED <50% = disordered, avoid for docking

<!-- [S1007] Pocket selection recommendation -->
[S1007] RECOMMEND: Pick pocket with highest druggability score UNLESS it's phantom; always prefer pLDDT>70 residues; Pocket A = highest druggability by default

<!-- [S1008] NGL 3D view in section 1 -->
[S1008] 3D VIEW: Protein ribbon colored by pLDDT; selected pocket highlighted with icosahedral wireframe cage + colored sphere at center; S.selectedPockets = array of selected pocket indices

<!-- [S1009] Out-of-range handling -->
[S1009] OUT OF RANGE: If user asks "fourth pocket" but n_pockets=3 → say "Only 3 pockets detected (A, B, C). Which did you mean?"

## Voice Actions in Section 1
[S1010] ACTIONS: select_pocket(index) → confirm_pocket() → auto-navigate to section 2
[S1011] QUERIES: "which pocket should I pick?" → recommend Pocket A (highest score) unless phantom; "what is the pLDDT score?" → explain pLDDT and color coding
[S1012] 3D CONTROLS: rotate/zoom/spin all work in section 1 as in all sections
