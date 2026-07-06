# Section 5 — Verdict [S5###]

<!-- [S5001] Verdict badge colors -->
[S5001] VERDICT BADGE: 3 outcomes: PROMISING (green) = strong across all metrics; MODERATE (yellow/amber) = good signal with some concerns; WEAK (red) = not recommended for this target

<!-- [S5002] Verdict logic -->
[S5002] VERDICT LOGIC: Based on combination of: pocket druggability score + Vina docking score + ensemble potency probability + ADMET (Lipinski pass + no PAINS)

<!-- [S5003] Summary text -->
[S5003] SUMMARY TEXT: One paragraph explaining verdict reasoning; cites pocket pLDDT, docking score, potency %, key ADMET concerns

<!-- [S5004] Full metrics summary -->
[S5004] METRICS TABLE: Summary table: pocket pLDDT %, Vina score, potency %, Lipinski pass/fail, PAINS flag

<!-- [S5005] Export button -->
[S5005] EXPORT: "Export Full Report" button; also nav-export-btn in top nav; triggers downloadReport(); downloads ZIP

## Voice Actions in Section 5
[S5006] ACTIONS: "export"/"download" → export(); "explain the verdict" → answer with verdict reasoning; "next steps" → suggest wet lab validation
[S5007] START OVER: "start over"/"new project" → ask confirmation then reload landing page
