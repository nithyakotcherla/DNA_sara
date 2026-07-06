# Section 3 — Potency (Binding Affinity) [S3###]

<!-- [S3001] Ensemble probability gauge -->
[S3001] ENSEMBLE PROB: Semicircle gauge showing 0-100% active probability; ensemble = average of 5 models; >80%=strong active signal; 60-80%=moderate worth pursuing; <60%=weak consider different drug or protein

<!-- [S3002] 5 model scores breakdown -->
[S3002] MODEL SCORES: 5 bars showing individual model scores:
  RF Baseline | XGBoost scratch | LightGBM scratch | LGB+BorderlineSMOTE (best single) | XGB Focal Loss proxy

<!-- [S3003] Rank vs ChEMBL compounds -->
[S3003] RANK: Percentile rank of this drug among all ChEMBL training compounds for the selected protein; shown as "#X of Y known compounds"

<!-- [S3004] ECFP4 features used -->
[S3004] FEATURES: 2048-bit ECFP4 Morgan fingerprint (radius=2) + 12 RDKit descriptors = 2060-dim vector per compound

<!-- [S3005] IC50 training labels -->
[S3005] TRAINING: Active = IC50 <= 10,000 nM (10 uM); Inactive = IC50 >= 100,000 nM (100 uM); grey zone excluded

## Voice Actions in Section 3
[S3006] QUERIES: "what does 87% mean?" → 87% predicted active probability; strong signal worth pursuing; "is this promising?" → interpret score in context of target and drug
[S3007] NAVIGATE: "next"/"safety" → navigate(4); rotate/zoom/spin for 3D viewer
