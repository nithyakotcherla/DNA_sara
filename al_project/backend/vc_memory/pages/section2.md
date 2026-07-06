# Section 2 — Docking [S2###]

<!-- [S2001] 3D view: protein + docking box + drug -->
[S2001] 3D VIEW: Protein ribbon + yellow wireframe docking box at selected pocket center + drug molecule (ball+stick mode, element colors: C=grey N=blue O=red S=yellow)

<!-- [S2002] Vina docking score -->
[S2002] VINA SCORE: kcal/mol; lower (more negative) = stronger binding; typical good binders -7 to -10 kcal/mol; < -10 = very strong; > -5 = weak

<!-- [S2003] C4 soft pLDDT weighting -->
[S2003] C4 MODE: Box center = np.average(coords, weights=pLDDT/100); soft weighting so flexible active-site loops counted appropriately; more accurate than C1 or C2

<!-- [S2004] Binding occupancy -->
[S2004] OCCUPANCY: % of docking box volume occupied by drug molecule; higher = tighter fit; shown as percentage in right panel

<!-- [S2005] Box metrics shown -->
[S2005] BOX METRICS: Center XYZ coordinates (Angstroms); box size (Angstroms); occupancy %; Vina score; number of docking poses; residue contact chips (up to 16 residues)

<!-- [S2006] Vina config download -->
[S2006] VINA CONFIG: AutoDock Vina config file available for download (txt format); contains center_x/y/z + size_x/y/z

## Key Thresholds
[S2007] THRESHOLDS: Vina -10 or better = very promising; occupancy >30% = tight fit; DCA<4A = excellent pocket placement

## Voice Actions in Section 2
[S2008] ACTIONS: "show drug" → setNGLView("drug"); "next"/"potency" → navigate(3); rotate/zoom/spin work here
[S2009] QUERIES: "what does the docking score mean?" → explain Vina score; lower=better; typical range -7 to -10
