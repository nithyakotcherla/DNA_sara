import warnings; warnings.filterwarnings('ignore')
import numpy as np, pandas as pd, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import os
from pathlib import Path
from sklearn.ensemble import RandomForestClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import StratifiedKFold
from sklearn.metrics import (roc_auc_score, average_precision_score,
                              f1_score, confusion_matrix, precision_recall_curve)
from imblearn.over_sampling import SMOTE, BorderlineSMOTE, ADASYN
import xgboost as xgb, mlflow
np.random.seed(42)

DATA_DIR = Path("/sessions/epic-pensive-maxwell/mnt/aal/data/task4")
DATA_DIR.mkdir(parents=True, exist_ok=True)
mlflow.set_tracking_uri("/sessions/epic-pensive-maxwell/mnt/aal/mlruns")
mlflow.set_experiment("Task4_Imbalance_Handling")

print("="*60)
print("TASK 4 — Imbalance Handling for NTD Bioactivity")
print("="*60)

# ── Simulate realistic NTD HTS fingerprint data ──────────────────────
# Active compounds share a cluster of chemically meaningful bits
# Inactive compounds are dispersed across fingerprint space
def make_ntd_dataset(n_total, active_frac, n_bits=2048, disease="", seed=0):
    rng = np.random.RandomState(seed)
    n_active   = max(15, int(n_total * active_frac))
    n_inactive = n_total - n_active

    # Active compounds: dense bits in specific fingerprint regions (simulate scaffold)
    active_core = rng.binomial(1, 0.15, (1, n_bits)).astype(np.float32)  # shared scaffold bits
    actives = np.clip(
        active_core + rng.normal(0, 0.25, (n_active, n_bits)), 0, 1
    ).round().astype(np.float32)

    # Inactive compounds: random fingerprints (different scaffolds)
    inactives = rng.binomial(1, 0.08, (n_inactive, n_bits)).astype(np.float32)

    X = np.vstack([actives, inactives])
    y = np.array([1]*n_active + [0]*n_inactive)

    # Add 12 physicochemical descriptor columns
    physchem_active   = rng.normal([350,2,80,2,4,4,2,0.3,25,3,500,8],
                                    [50,1.5,30,1,2,2,1,0.15,7,1,200,3], (n_active,12))
    physchem_inactive = rng.normal([280,3,60,1,3,3,1,0.5,20,2,300,6],
                                    [80,2,40,1,2,2,1,0.2,8,2,250,4], (n_inactive,12))
    physchem = np.vstack([physchem_active, physchem_inactive])
    X_full = np.hstack([X, physchem])
    perm = rng.permutation(len(y))
    return X_full[perm], y[perm]

datasets = {
    "Chagas":         {"frac":0.0145, "n":5000, "seed":1},
    "Leishmaniasis":  {"frac":0.0052, "n":5000, "seed":2},
    "SleepingSickness":{"frac":0.0017,"n":5000, "seed":3},
}

Xs, ys, diseases_arr = [], [], []
for dis, meta in datasets.items():
    Xi, yi = make_ntd_dataset(meta["n"], meta["frac"], seed=meta["seed"], disease=dis)
    Xs.append(Xi); ys.append(yi); diseases_arr.extend([dis]*len(yi))
    print(f"  {dis}: {len(yi)} cpds, {yi.sum()} active ({yi.mean()*100:.2f}%)")

X_all = np.vstack(Xs); y_all = np.concatenate(ys)
X_sc  = StandardScaler().fit_transform(X_all)
print(f"\nTotal: {len(y_all)} compounds, {y_all.sum()} active ({y_all.mean()*100:.3f}%)")
print(f"Feature dimensions: {X_sc.shape[1]}")
np.save(DATA_DIR/"X.npy", X_sc); np.save(DATA_DIR/"y.npy", y_all)
