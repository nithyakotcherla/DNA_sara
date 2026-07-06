"""Standalone script: runs all Task 2 computation and saves results + figures.
Run from e:\\aal with: venv\\Scripts\\python tasks/task2/run_task2_compute.py
"""
import matplotlib
matplotlib.use('Agg')
import sys, os, json, pickle, warnings, time
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import requests
from pathlib import Path
from tqdm import tqdm
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.metrics import (roc_auc_score, average_precision_score,
                              f1_score, precision_recall_curve, roc_curve,
                              confusion_matrix, classification_report)
from sklearn.manifold import TSNE
from sklearn.decomposition import PCA
from sklearn.calibration import calibration_curve
from imblearn.over_sampling import BorderlineSMOTE
import xgboost as xgb
import lightgbm as lgb
import networkx as nx
import itertools

warnings.filterwarnings('ignore')
np.random.seed(42)
SEED = 42

DATA_DIR = Path("tasks/task2/data")
DATA_DIR.mkdir(parents=True, exist_ok=True)

print("="*60)
print("Task 2 - Binding Affinity Computation Script")
print("="*60)

# ── 1. Download ChEMBL data ──────────────────────────────────
CHEMBL_TARGETS = {
    "CHEMBL3563":    {"name": "Cruzipain",   "disease": "Chagas"},
    "CHEMBL5131":    {"name": "TcTryR",      "disease": "Chagas"},
    "CHEMBL1837":    {"name": "TbTryR",      "disease": "SleepingSickness"},
    "CHEMBL1944501": {"name": "LiTryR",      "disease": "Leishmaniasis"},
    "CHEMBL6194":    {"name": "LmPTR1",      "disease": "Leishmaniasis"},
}

def fetch_chembl(target_chembl_id, limit=1000):
    url = (f"https://www.ebi.ac.uk/chembl/api/data/activity.json"
           f"?target_chembl_id={target_chembl_id}"
           f"&standard_type=IC50&limit={limit}&offset=0")
    try:
        r = requests.get(url, timeout=30)
        if r.status_code == 200:
            return r.json().get("activities", [])
    except Exception as e:
        print(f"  API error: {e}")
    return []

print("\n1. Downloading ChEMBL data...")
all_activities = []
for chembl_id, meta in CHEMBL_TARGETS.items():
    acts = fetch_chembl(chembl_id)
    for a in acts:
        a["disease"] = meta["disease"]; a["target_name"] = meta["name"]
    all_activities.extend(acts)
    print(f"  {chembl_id} ({meta['name']}): {len(acts)} IC50 records")
    time.sleep(0.3)
print(f"  Total: {len(all_activities)} records")

# ── 2. Parse and clean ───────────────────────────────────────
print("\n2. Parsing and cleaning...")
rows = []
for a in all_activities:
    smiles = a.get("canonical_smiles") or a.get("molecule_smiles","")
    val = a.get("standard_value")
    units = a.get("standard_units","")
    if not smiles or not val: continue
    try: val = float(val)
    except: continue
    rows.append({"smiles":smiles,"value":val,"units":units,
                 "disease":a.get("disease","Unknown"),"target_name":a.get("target_name",""),
                 "molecule_id":a.get("molecule_chembl_id","")})
df_raw = pd.DataFrame(rows)
df_raw = df_raw[df_raw["units"].str.lower().str.contains("nm",na=False) |
                df_raw["units"].str.lower().str.contains("um",na=False)]
df_raw["value_nM"] = np.where(df_raw["units"].str.lower().str.contains("um"),
                               df_raw["value"]*1000, df_raw["value"])
df_raw["active"] = (df_raw["value_nM"] <= 10000).astype(int)
df_raw = df_raw.drop_duplicates(subset=["smiles","disease"])
print(f"  {len(df_raw)} unique records after cleaning")
print(df_raw.groupby("disease")["active"].agg(["sum","count","mean"]).round(4))

if len(df_raw) < 200:
    raise RuntimeError(f"Only {len(df_raw)} records - check API. Never use synthetic data.")

# ── 3. Featurisation ─────────────────────────────────────────
from rdkit import Chem
from rdkit.Chem import AllChem, Descriptors, rdMolDescriptors

def mol_to_morgan(smi, radius=2, n_bits=2048):
    try:
        mol = Chem.MolFromSmiles(smi)
        if mol is None: return None
        return np.array(AllChem.GetMorganFingerprintAsBitVect(mol, radius, nBits=n_bits))
    except: return None

def mol_to_graph(smi):
    try:
        mol = Chem.MolFromSmiles(smi)
        if mol is None: return None
        G = nx.Graph()
        for atom in mol.GetAtoms():
            G.add_node(atom.GetIdx(), aromatic=int(atom.GetIsAromatic()), ring=int(atom.IsInRing()))
        for bond in mol.GetBonds():
            G.add_edge(bond.GetBeginAtomIdx(), bond.GetEndAtomIdx())
        if G.number_of_nodes() < 2: return np.zeros(12)
        return np.array([
            G.number_of_nodes(), G.number_of_edges(), nx.density(G),
            nx.average_clustering(G),
            np.mean(list(dict(G.degree()).values())),
            np.std(list(dict(G.degree()).values())),
            sum(1 for n,d in G.nodes(data=True) if d.get("aromatic",0)),
            sum(1 for n,d in G.nodes(data=True) if d.get("ring",0)),
            len(list(nx.connected_components(G))),
            Descriptors.MolWt(mol), Descriptors.TPSA(mol),
            rdMolDescriptors.CalcNumRotatableBonds(mol),
        ])
    except: return None

print("\n3. Featurising molecules...")
fps, gfs, valid_idx = [], [], []
for i, row in tqdm(df_raw.iterrows(), total=len(df_raw), desc="Featurising"):
    fp = mol_to_morgan(row.smiles)
    gf = mol_to_graph(row.smiles)
    if fp is not None and gf is not None:
        fps.append(fp); gfs.append(gf); valid_idx.append(i)

df_feat = df_raw.loc[valid_idx].reset_index(drop=True)
X_morgan = np.array(fps)
X_graph  = np.array(gfs)
X_full   = np.hstack([X_morgan, X_graph])
y        = df_feat["active"].values
print(f"  X_full shape: {X_full.shape}, active rate: {y.mean()*100:.2f}%")

# ── 4. Dataset visualization ─────────────────────────────────
print("\n4. Generating dataset visualization...")
fig, axes = plt.subplots(1, 3, figsize=(15, 5))
dc = df_raw.groupby("disease").agg(Active=("active","sum"),Inactive=("active",lambda x:(x==0).sum())).reset_index()
x = np.arange(len(dc)); w = 0.35
axes[0].bar(x-w/2, dc["Active"], w, label="Active", color="#2ECC71", alpha=0.85)
axes[0].bar(x+w/2, dc["Inactive"], w, label="Inactive", color="#E74C3C", alpha=0.85)
axes[0].set_xticks(x); axes[0].set_xticklabels(dc["disease"], rotation=15, ha='right')
axes[0].set_ylabel("Compound Count"); axes[0].set_title("Active vs Inactive by Disease")
axes[0].legend(fontsize=9)
for i,(a,b) in enumerate(zip(dc["Active"],dc["Inactive"])):
    axes[0].text(i-w/2,a+5,str(a),ha='center',fontsize=9)
    axes[0].text(i+w/2,b+5,str(b),ha='center',fontsize=9)
for disease, grp in df_raw.groupby("disease"):
    axes[1].hist(np.log10(grp["value_nM"].clip(1)), bins=30, alpha=0.6, label=disease, density=True)
axes[1].axvline(4,color='black',ls='--',lw=1.5,label="10k nM threshold")
axes[1].set_xlabel("log10(IC50 nM)"); axes[1].set_title("IC50 Distribution"); axes[1].legend(fontsize=8)
tc = df_raw.groupby("target_name").agg(Active=("active","sum"),Total=("active","count")).reset_index()
tc["Frac"] = tc["Active"]/tc["Total"]; tc = tc.sort_values("Total",ascending=True)
axes[2].barh(tc["target_name"],tc["Total"],color="#888",alpha=0.5,label="Total")
axes[2].barh(tc["target_name"],tc["Active"],color="#2ECC71",alpha=0.9,label="Active")
axes[2].set_title("Compounds per Target"); axes[2].legend(fontsize=9)
plt.suptitle("Task 2 - ChEMBL Dataset Overview", fontsize=12, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_dataset.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_dataset.png")

# ── 5. PCA chemical space (t-SNE skipped - use PCA for speed) ───
print("\n5. PCA chemical space visualization...")
MAX_VIZ = 500
rng = np.random.default_rng(42)
idx_sub = rng.choice(len(X_morgan), min(MAX_VIZ, len(X_morgan)), replace=False)
X_pca2 = PCA(n_components=2, random_state=42).fit_transform(X_morgan[idx_sub])
y_sub = y[idx_sub]; df_sub = df_feat.iloc[idx_sub].reset_index(drop=True)
fig, axes = plt.subplots(1, 2, figsize=(12, 5))
from matplotlib.patches import Patch
disease_palette = {"Chagas":"#E74C3C","Leishmaniasis":"#3498DB","SleepingSickness":"#2ECC71"}
axes[0].scatter(X_pca2[:,0],X_pca2[:,1],c=['#2ECC71' if yi==1 else '#E74C3C' for yi in y_sub],alpha=0.5,s=12,rasterized=True)
axes[0].legend(handles=[Patch(color='#2ECC71',label=f'Active (n={y_sub.sum()})'),Patch(color='#E74C3C',label=f'Inactive (n={(y_sub==0).sum()})')],fontsize=9)
axes[0].set_title("PCA Chemical Space - Active vs Inactive"); axes[0].set_xlabel("PC1"); axes[0].set_ylabel("PC2")
axes[1].scatter(X_pca2[:,0],X_pca2[:,1],c=[disease_palette.get(d,'#888') for d in df_sub['disease']],alpha=0.5,s=12,rasterized=True)
axes[1].legend(handles=[Patch(color=v,label=k) for k,v in disease_palette.items()],fontsize=9)
axes[1].set_title("PCA Chemical Space - by Disease"); axes[1].set_xlabel("PC1"); axes[1].set_ylabel("PC2")
plt.suptitle(f"PCA of Morgan ECFP4 (n={len(idx_sub)} subsample)", fontsize=12, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_tsne.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_tsne.png (PCA-based)")

# ── 6. Train 5 model variants ────────────────────────────────
print("\n6. Training 5 model variants...")
CV = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
scaler = StandardScaler()
X_sc = scaler.fit_transform(X_full)

def evaluate(yt, yp):
    return {"AUROC": roc_auc_score(yt, yp),
            "AUPRC": average_precision_score(yt, yp),
            "F1":    f1_score(yt, (yp>=0.5).astype(int), zero_division=0)}

results_v = {}

print("  V1 - RF Baseline...")
v1_prob = cross_val_predict(RandomForestClassifier(n_estimators=100, max_features='sqrt', random_state=SEED, n_jobs=1), X_sc, y, cv=CV, method="predict_proba")[:,1]
results_v["V1_RF_Baseline"] = {"name":"RF Baseline (V1 - paper)", "proba":v1_prob, **evaluate(y, v1_prob)}
print(f"    AUROC={results_v['V1_RF_Baseline']['AUROC']:.4f}  AUPRC={results_v['V1_RF_Baseline']['AUPRC']:.4f}")

print("  V2 - XGBoost EIGN-proxy...")
v2_prob = cross_val_predict(xgb.XGBClassifier(n_estimators=400, max_depth=4, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, reg_alpha=0.1, scale_pos_weight=1.0, random_state=SEED, verbosity=0, eval_metric="aucpr", nthread=1), X_sc, y, cv=CV, method="predict_proba")[:,1]
results_v["V2_XGB_Scratch"] = {"name":"XGBoost EIGN-proxy (V2)", "proba":v2_prob, **evaluate(y, v2_prob)}
print(f"    AUROC={results_v['V2_XGB_Scratch']['AUROC']:.4f}  AUPRC={results_v['V2_XGB_Scratch']['AUPRC']:.4f}")

print("  V3 - LightGBM GNNBlock-proxy (fixed CV)...")
v3_prob = np.zeros(len(y))
for tr_idx, te_idx in CV.split(X_sc, y):
    mdl = lgb.LGBMClassifier(n_estimators=500, learning_rate=0.02, num_leaves=31, min_child_samples=20, subsample=0.8, colsample_bytree=0.7, reg_alpha=0.1, reg_lambda=1.0, class_weight="balanced", random_state=SEED, verbose=-1, n_jobs=1)
    mdl.fit(X_sc[tr_idx], y[tr_idx])
    v3_prob[te_idx] = mdl.predict_proba(X_sc[te_idx])[:,1]
results_v["V3_LGB_Scratch"] = {"name":"LightGBM GNNBlock-proxy (V3)", "proba":v3_prob, **evaluate(y, v3_prob)}
print(f"    AUROC={results_v['V3_LGB_Scratch']['AUROC']:.4f}  AUPRC={results_v['V3_LGB_Scratch']['AUPRC']:.4f}")

print("  V4 - LightGBM + Borderline-SMOTE...")
v4_prob = np.zeros(len(y))
for tr_idx, te_idx in CV.split(X_sc, y):
    X_tr, y_tr = X_sc[tr_idx], y[tr_idx]
    try:
        smote = BorderlineSMOTE(k_neighbors=min(5, y_tr.sum()-1), random_state=SEED)
        X_res, y_res = smote.fit_resample(X_tr, y_tr)
    except:
        X_res, y_res = X_tr, y_tr
    mdl = lgb.LGBMClassifier(n_estimators=600, learning_rate=0.02, num_leaves=31, min_child_samples=20, subsample=0.8, colsample_bytree=0.7, reg_alpha=0.1, reg_lambda=1.0, class_weight="balanced", random_state=SEED, verbose=-1, n_jobs=1)
    mdl.fit(X_res, y_res)
    v4_prob[te_idx] = mdl.predict_proba(X_sc[te_idx])[:,1]
results_v["V4_LGB_BSMOTE"] = {"name":"LGB + Borderline-SMOTE (V4)", "proba":v4_prob, **evaluate(y, v4_prob)}
print(f"    AUROC={results_v['V4_LGB_BSMOTE']['AUROC']:.4f}  AUPRC={results_v['V4_LGB_BSMOTE']['AUPRC']:.4f}")

print("  V5 - XGBoost Focal-proxy...")
scale_pw = float((y==0).sum()) / max(1.0, float((y==1).sum()))
v5_prob = np.zeros(len(y))
for tr_idx, te_idx in CV.split(X_sc, y):
    mdl = xgb.XGBClassifier(n_estimators=500, max_depth=4, learning_rate=0.03, scale_pos_weight=scale_pw, subsample=0.8, colsample_bytree=0.7, reg_alpha=0.5, reg_lambda=1.5, random_state=SEED, verbosity=0, eval_metric="aucpr", nthread=1)
    mdl.fit(X_sc[tr_idx], y[tr_idx])
    v5_prob[te_idx] = mdl.predict_proba(X_sc[te_idx])[:,1]
results_v["V5_XGB_Weighted"] = {"name":"XGBoost Focal-proxy (V5)", "proba":v5_prob, **evaluate(y, v5_prob)}
print(f"    AUROC={results_v['V5_XGB_Weighted']['AUROC']:.4f}  AUPRC={results_v['V5_XGB_Weighted']['AUPRC']:.4f}")

# ── 7. Per-disease analysis ───────────────────────────────────
print("\n7. Per-disease analysis...")
disease_results = []
for disease in df_feat.disease.unique():
    mask = (df_feat.disease == disease).values
    if mask.sum() < 20 or y[mask].sum() < 2: continue
    for key, res in results_v.items():
        try:
            a = roc_auc_score(y[mask], res["proba"][mask])
            p = average_precision_score(y[mask], res["proba"][mask])
        except: a=0; p=0
        disease_results.append({"Disease":disease,"Model":res["name"][:30],"AUROC":a,"AUPRC":p})
df_dis = pd.DataFrame(disease_results)
print("Per-Disease AUROC:")
print(df_dis.pivot_table(index="Disease",columns="Model",values="AUROC").round(4).to_string())

# ── 8. Visualization: PR/ROC curves ──────────────────────────
print("\n8. Generating PR/ROC curves...")
colors = ["#888888","#4287f5","#2ECC71","#e84393","#FF8C00"]
fig, axes = plt.subplots(1, 2, figsize=(13, 5))
baseline_pr = y.mean()
for i,(key,res) in enumerate(results_v.items()):
    prec,rec,_ = precision_recall_curve(y, res["proba"])
    fpr,tpr,_  = roc_curve(y, res["proba"])
    lw = 2.5 if "V4" in key else 1.5; ls = "-" if "V4" in key else "--"
    axes[0].plot(rec,prec,color=colors[i],lw=lw,ls=ls,label=f"{res['name'][:25]} AUPRC={res['AUPRC']:.3f}")
    axes[1].plot(fpr,tpr,color=colors[i],lw=lw,ls=ls,label=f"{res['name'][:20]} AUC={res['AUROC']:.3f}")
axes[0].axhline(baseline_pr,color='gray',ls=':',lw=1,label=f"No-skill={baseline_pr:.2f}")
axes[0].set_xlabel("Recall"); axes[0].set_ylabel("Precision"); axes[0].set_title("PR Curves (AUPRC = primary)")
axes[0].legend(fontsize=7,loc='upper right'); axes[0].set_xlim(0,1); axes[0].set_ylim(0,1)
axes[1].plot([0,1],[0,1],'k:',lw=1)
axes[1].set_xlabel("FPR"); axes[1].set_ylabel("TPR"); axes[1].set_title("ROC Curves")
axes[1].legend(fontsize=7,loc='lower right'); axes[1].set_xlim(0,1); axes[1].set_ylim(0,1)
plt.suptitle("Task 2 - PR and ROC Curves", fontsize=12, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_pr_curves.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_pr_curves.png")

# ── 9. Calibration + feature importance ──────────────────────
print("\n9. Calibration and feature importance...")
fig, axes = plt.subplots(1, 2, figsize=(13, 5))
for i,(key,res) in enumerate(results_v.items()):
    try:
        fp2, mp = calibration_curve(y, res["proba"], n_bins=10)
        axes[0].plot(mp, fp2, marker='o', ms=4, color=colors[i], lw=1.5, label=res['name'][:22])
    except: pass
axes[0].plot([0,1],[0,1],'k--',lw=1,label="Perfect"); axes[0].set_title("Calibration Curves")
axes[0].legend(fontsize=7); axes[0].set_xlim(0,1); axes[0].set_ylim(0,1)
imp_mdl = lgb.LGBMClassifier(n_estimators=300, learning_rate=0.05, num_leaves=31, class_weight="balanced", random_state=SEED, verbose=-1, n_jobs=1)
imp_mdl.fit(X_sc, y)
graph_names = ["n_atoms","n_bonds","density","clustering","avg_degree","std_degree","aromatic","ring_atoms","components","mol_weight","TPSA","rot_bonds"]
feature_names = [f"FP_{i}" for i in range(2048)] + graph_names
imp = imp_mdl.feature_importances_
top20_idx = np.argsort(imp)[-20:][::-1]
top20_names = [feature_names[i] for i in top20_idx]; top20_imp = imp[top20_idx]
bar_colors_fi = ["#e84393" if "FP_" not in n else "#4287f5" for n in top20_names]
axes[1].barh(range(20), top20_imp[::-1], color=bar_colors_fi[::-1], alpha=0.85)
axes[1].set_yticks(range(20)); axes[1].set_yticklabels(top20_names[::-1], fontsize=8)
axes[1].set_title("Top 20 Features")
axes[1].legend(handles=[Patch(color="#e84393",label="Graph"),Patch(color="#4287f5",label="Morgan FP")], fontsize=8)
plt.suptitle("Task 2 - Calibration and Feature Importance", fontsize=12, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_calibration.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_calibration.png")

# ── 10. Summary bar chart ─────────────────────────────────────
print("\n10. Summary bar chart...")
names  = [res["name"] for res in results_v.values()]
aurocs = [res["AUROC"] for res in results_v.values()]
auprcs = [res["AUPRC"] for res in results_v.values()]
x = np.arange(len(names)); bar_cols = ["#888888","#4287f5","#2ECC71","#e84393","#FF8C00"]
fig, axes = plt.subplots(1, 2, figsize=(14, 5))
for ax, vals, metric in [(axes[0],aurocs,"AUROC"),(axes[1],auprcs,"AUPRC")]:
    bars = ax.bar(x, vals, color=bar_cols, alpha=0.85, edgecolor='white', lw=0.5)
    ax.axhline(vals[0], color='#888', ls='--', lw=1, alpha=0.7, label="V1 baseline")
    ax.set_xticks(x); ax.set_xticklabels(names, rotation=20, ha='right', fontsize=8)
    ax.set_ylabel(metric); ax.set_title(f"{metric} by Variant"); ax.legend(fontsize=8)
    if metric=="AUROC": ax.set_ylim(0.5,1.0)
    for bar in bars: ax.text(bar.get_x()+bar.get_width()/2, bar.get_height()+0.002, f"{bar.get_height():.3f}", ha='center', fontsize=9)
    best_idx = int(np.argmax(vals))
    ax.bar(best_idx, vals[best_idx], color=bar_cols[best_idx], edgecolor='black', lw=2, alpha=0.95)
plt.suptitle("Task 2 - Model Comparison", fontsize=12, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_summary.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_summary.png")

# ── 11. Confusion matrices ────────────────────────────────────
print("\n11. Confusion matrices...")
fig, axes = plt.subplots(1, 5, figsize=(22, 4))
for ax, (key,res), col in zip(axes, results_v.items(), bar_cols):
    y_pred = (res["proba"]>=0.5).astype(int)
    cm = confusion_matrix(y, y_pred, labels=[0,1])
    ax.imshow(cm, interpolation='nearest', cmap='Blues')
    ax.set_title(f"{res['name'][:20]}\nAUPRC={res['AUPRC']:.3f}", fontsize=8)
    ax.set_xticks([0,1]); ax.set_xticklabels(['Inact\n(pred)','Act\n(pred)'],fontsize=8)
    ax.set_yticks([0,1]); ax.set_yticklabels(['Inact\n(true)','Act\n(true)'],fontsize=8)
    thresh = cm.max()/2.
    for i,j in itertools.product(range(2),range(2)):
        ax.text(j,i,f"{cm[i,j]}",ha="center",va="center",fontsize=12,color="white" if cm[i,j]>thresh else "black",fontweight="bold")
plt.suptitle("Task 2 - Confusion Matrices (threshold=0.5)", fontsize=11, fontweight='bold')
plt.tight_layout(); plt.savefig(DATA_DIR/"task2_confusion.png", dpi=120, bbox_inches="tight"); plt.close('all')
print("  Saved task2_confusion.png")

# ── 12. Print classification reports ─────────────────────────
print("\n12. Classification reports:")
for key in ["V1_RF_Baseline", "V4_LGB_BSMOTE"]:
    res = results_v[key]
    y_pred = (res["proba"]>=0.5).astype(int)
    print(f"\n--- {res['name']} ---")
    print(classification_report(y, y_pred, target_names=['Inactive','Active'], digits=3))

# ── 13. Final results ─────────────────────────────────────────
print("\n" + "="*65)
print("TASK 2 - FINAL RESULTS")
print("="*65)
baseline = results_v["V1_RF_Baseline"]
best = max(results_v.values(), key=lambda r: r["AUPRC"])
for key, res in results_v.items():
    marker = " <<< BEST" if res["name"]==best["name"] else ""
    da = res["AUROC"]-baseline["AUROC"]; dp = res["AUPRC"]-baseline["AUPRC"]
    print(f"  {res['name']:<35} AUROC={res['AUROC']:.4f} ({da:+.4f})  AUPRC={res['AUPRC']:.4f} ({dp:+.4f}){marker}")
print(f"\nBest: {best['name']}")
print(f"  vs paper baseline (0.880 AUROC): AUROC {best['AUROC']-baseline['AUROC']:+.4f}, AUPRC {best['AUPRC']-baseline['AUPRC']:+.4f}")

# ── 14. Save results for notebook injection ───────────────────
print("\n14. Saving results pickle...")
save_results = {}
for key, res in results_v.items():
    save_results[key] = {"name": res["name"], "AUROC": res["AUROC"], "AUPRC": res["AUPRC"], "F1": res["F1"]}
save_data = {
    "results_v": save_results,
    "n_compounds": len(df_feat),
    "active_rate": float(y.mean()),
    "disease_df": df_dis.to_dict(),
}
with open(DATA_DIR/"task2_results.json","w") as f:
    json.dump(save_data, f, indent=2)
print("  Saved task2_results.json")
print("\nDone! All figures and results saved to tasks/task2/data/")
