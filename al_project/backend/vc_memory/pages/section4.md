# Section 4 — Safety (ADMET) [S4###]

<!-- [S4001] Lipinski Rule of 5 -->
[S4001] LIPINSKI RULE OF 5: (1) MW < 500 Da; (2) LogP < 5; (3) HBD <= 5; (4) HBA <= 10; violating more than 1 rule = likely poor oral absorption; ~90% of Phase II+ drugs pass

<!-- [S4002] PAINS filter -->
[S4002] PAINS FLAG: Pan-Assay Interference Compound alert; compound contains scaffold that produces false positives across many biochemical assays; common types: rhodanines, catechols, quinones; NOT recommended as drug lead without further validation

<!-- [S4003] TPSA threshold -->
[S4003] TPSA: Topological Polar Surface Area (A2); <90 = good CNS penetration; <140 = good oral absorption; >140 = poor oral absorption; relevant for HAT (needs CNS penetration for stage 2)

<!-- [S4004] Full ADMET properties shown -->
[S4004] ADMET TABLE: MW (Da), LogP, HBD, HBA, TPSA (A2), Rotatable Bonds, PAINS alert, Lipinski pass/fail per rule

<!-- [S4005] Veber rule -->
[S4005] VEBER RULE: RotBonds <= 10 AND TPSA <= 140 → good oral bioavailability; additional check beyond Lipinski

## Voice Actions in Section 4
[S4006] QUERIES: "what is LogP?" → lipophilicity measure; <5=passes; "is this safe?" → summarize ADMET; "what does PAINS mean?" → assay interference warning
[S4007] NAVIGATE: "next"/"verdict" → navigate(5)
