"""Task 3 - Binding Affinity: train on ChEMBL data, predict for the user's specific drug."""
import json
from pathlib import Path

import joblib
import numpy as np

from utils.chembl import fetch_chembl_ic50, label_compounds
from utils.featurize import featurize_batch

MODELS_DIR = Path(__file__).parent.parent / "models"
MODELS_DIR.mkdir(exist_ok=True)

CHEMBL_IDS = {
    "Cruzain": "CHEMBL3563",
    "TcTryR": "CHEMBL5131",
    "TbTryR": "CHEMBL1837",
    "LiTryR": "CHEMBL1944501",
    "LmPTR1": "CHEMBL6194",
}


class XGBFocalWrapper:
    def __init__(self, bst):
        self._bst = bst

    def predict_proba(self, X):
        import xgboost as _xgb
        dm = _xgb.DMatrix(X)
        raw = self._bst.predict(dm)
        prob = 1 / (1 + np.exp(-raw))
        return np.column_stack([1 - prob, prob])


def run(session: dict) -> dict:
    params = session["params"]
    chembl_id = params.get("chembl_id") or CHEMBL_IDS.get(params.get("target", ""))
    target = params.get("target", "unknown")
    ic50_cutoff = params.get("ic50_cutoff", 10000)

    # Drug can come from task1 result OR from a re-test override in params
    override_smiles = params.get("override_drug_smiles", "")
    if override_smiles:
        drug_smiles = override_smiles
        drug_name = params.get("drug_input") or "Re-test Drug"
    else:
        task1_result = session["tasks"].get("1", {}).get("result") or {}
        drug_info = task1_result.get("drug", {})
        drug_smiles = drug_info.get("smiles", "")
        drug_name = params.get("drug_input") or drug_info.get("name", "Drug")

    if not drug_smiles:
        raise RuntimeError("No drug SMILES available from Task 1.")

    if not chembl_id:
        # No ChEMBL data for this target — just featurize and score with generic model
        return _predict_without_chembl(drug_smiles, drug_name, target)

    # Fetch ChEMBL reference compounds
    records = fetch_chembl_ic50(chembl_id)
    labeled = label_compounds(records, ic50_cutoff_active=ic50_cutoff)

    if len(labeled) < 10:
        return _predict_without_chembl(drug_smiles, drug_name, target)

    ref_smiles = [c["smiles"] for c in labeled]
    ref_labels = np.array([c["label"] for c in labeled])

    X_ref, valid_idx = featurize_batch(ref_smiles)
    y_ref = ref_labels[valid_idx]
    ref_meta = [labeled[i] for i in valid_idx]
    valid_ref_smiles = [ref_smiles[i] for i in valid_idx]

    # Featurize user's drug
    X_drug, drug_valid = featurize_batch([drug_smiles])
    if len(drug_valid) == 0:
        raise RuntimeError(f"Could not featurize drug SMILES: {drug_smiles}")
    x_drug = X_drug[0]

    # Train or load models
    models = _load_or_train(X_ref, y_ref, target)

    # Predict for user's drug
    drug_probs = {}
    for name, model in models.items():
        prob = float(model.predict_proba(x_drug.reshape(1, -1))[0][1])
        drug_probs[name] = round(prob, 4)

    # Ensemble probability (average across models)
    ensemble_prob = round(float(np.mean(list(drug_probs.values()))), 4)
    predicted_active = ensemble_prob >= 0.5

    # Rank drug vs reference compounds
    ref_probs = []
    for feat in X_ref:
        probs_row = {}
        for name, model in models.items():
            probs_row[name] = float(model.predict_proba(feat.reshape(1, -1))[0][1])
        ref_probs.append(np.mean(list(probs_row.values())))

    rank_vs_known = int(np.sum(np.array(ref_probs) > ensemble_prob)) + 1
    percentile = round((1 - rank_vs_known / len(ref_probs)) * 100, 1) if ref_probs else 50.0

    # Top 10 reference compounds by predicted activity (for recommendation panel)
    _combined = sorted(zip(ref_probs, valid_ref_smiles, ref_meta), key=lambda x: -x[0])
    top_references = [
        {
            "name": m.get("chembl_id", f"Ref-{i+1}"),
            "smiles": s,
            "prob": round(float(p), 3),
            "ic50_nm": m.get("ic50"),
        }
        for i, (p, s, m) in enumerate(_combined[:10])
    ]

    # Find top active for comparison chart
    top_ref = None
    if ref_probs:
        best_idx = int(np.argmax(ref_probs))
        top_ref = {
            "name": ref_meta[best_idx].get("chembl_id", "Best known active"),
            "prob": round(float(ref_probs[best_idx]), 4),
            "ic50_nm": ref_meta[best_idx].get("ic50"),
        }

    return {
        "drug_name": drug_name,
        "drug_smiles": drug_smiles,
        "ensemble_prob": ensemble_prob,
        "predicted_active": predicted_active,
        "model_probs": drug_probs,
        "rank_vs_known": rank_vs_known,
        "n_reference_compounds": len(ref_probs),
        "percentile_vs_known": percentile,
        "active_rate_reference": round(float(y_ref.mean()), 4),
        "chembl_id": chembl_id,
        "ic50_cutoff_nm": ic50_cutoff,
        "top_reference": top_ref,
        "active_ref_count": int(y_ref.sum()),
        "inactive_ref_count": int((y_ref == 0).sum()),
        "top_references": top_references,
    }


def _predict_without_chembl(drug_smiles: str, drug_name: str, target: str) -> dict:
    X, valid = featurize_batch([drug_smiles])
    if len(valid) == 0:
        raise RuntimeError(f"Could not featurize drug SMILES: {drug_smiles}")
    return {
        "drug_name": drug_name,
        "drug_smiles": drug_smiles,
        "ensemble_prob": None,
        "predicted_active": None,
        "model_probs": {},
        "rank_vs_known": None,
        "n_reference_compounds": 0,
        "percentile_vs_known": None,
        "active_rate_reference": None,
        "chembl_id": None,
        "ic50_cutoff_nm": None,
        "no_reference_data": True,
        "top_references": [],
    }


def _load_or_train(X: np.ndarray, y: np.ndarray, target: str) -> dict:
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.calibration import CalibratedClassifierCV
    from sklearn.model_selection import train_test_split
    import xgboost as xgb
    import lightgbm as lgb
    from imblearn.over_sampling import BorderlineSMOTE

    safe = target.replace(" ", "_").replace("(", "").replace(")", "").lower()
    paths = {
        "rf": MODELS_DIR / f"{safe}_rf.pkl",
        "xgb": MODELS_DIR / f"{safe}_xgb.pkl",
        "lgb_bsmote": MODELS_DIR / f"{safe}_lgb_bsmote.pkl",
    }

    loaded = {}
    missing = []
    for name, path in paths.items():
        if path.exists() and path.stat().st_size > 100:
            try:
                loaded[name] = joblib.load(path)
            except Exception:
                path.unlink(missing_ok=True)
                missing.append(name)
        else:
            if path.exists():
                path.unlink(missing_ok=True)
            missing.append(name)

    if missing and len(X) >= 20:
        X_tr, X_val, y_tr, y_val = train_test_split(
            X, y, test_size=0.2, random_state=42,
            stratify=y if y.sum() >= 2 else None
        )
        scale_pos = float((y_tr == 0).sum()) / max(float((y_tr == 1).sum()), 1)

        if "rf" in missing:
            rf = RandomForestClassifier(n_estimators=200, class_weight="balanced", random_state=42, n_jobs=-1)
            rf.fit(X_tr, y_tr)
            loaded["rf"] = CalibratedClassifierCV(rf, cv="prefit").fit(X_val, y_val)
            joblib.dump(loaded["rf"], paths["rf"])

        if "xgb" in missing:
            xgb_m = xgb.XGBClassifier(
                n_estimators=200, scale_pos_weight=scale_pos,
                eval_metric="logloss", random_state=42, verbosity=0
            )
            xgb_m.fit(X_tr, y_tr)
            loaded["xgb"] = CalibratedClassifierCV(xgb_m, cv="prefit").fit(X_val, y_val)
            joblib.dump(loaded["xgb"], paths["xgb"])

        if "lgb_bsmote" in missing:
            try:
                X_res, y_res = BorderlineSMOTE(random_state=42).fit_resample(X_tr, y_tr)
            except ValueError:
                X_res, y_res = X_tr, y_tr
            lgb_b = lgb.LGBMClassifier(n_estimators=200, random_state=42, verbosity=-1)
            lgb_b.fit(X_res, y_res)
            loaded["lgb_bsmote"] = CalibratedClassifierCV(lgb_b, cv="prefit").fit(X_val, y_val)
            joblib.dump(loaded["lgb_bsmote"], paths["lgb_bsmote"])

    return loaded
