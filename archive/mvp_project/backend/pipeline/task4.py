"""Task 4 - ADMET + Verdict: RDKit drug-likeness properties + final recommendation."""
import numpy as np
from rdkit import Chem
from rdkit.Chem import Descriptors, rdMolDescriptors
from rdkit.Chem.FilterCatalog import FilterCatalog, FilterCatalogParams


def run(session: dict) -> dict:
    params = session.get("params", {})
    task1 = session["tasks"].get("1", {}).get("result") or {}
    task2 = session["tasks"].get("2", {}).get("result") or {}
    task3 = session["tasks"].get("3", {}).get("result") or {}

    drug_info = task1.get("drug", {})
    override_smiles = params.get("override_drug_smiles", "")
    smiles = override_smiles or drug_info.get("smiles", "")
    drug_name = params.get("drug_input") or drug_info.get("name", "Drug")

    if not smiles:
        raise RuntimeError("No drug SMILES from Task 1.")

    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise RuntimeError(f"Invalid SMILES: {smiles}")

    admet = _compute_admet(mol)
    verdict, reason, confidence = _compute_verdict(task2, task3, admet, drug_info)
    template_summary = _plain_english_summary(verdict, task2, task3, admet, drug_name)
    ai_summary = _gemini_summary(
        drug_name=drug_name,
        target=params.get("target", "unknown target"),
        verdict=verdict,
        task2=task2,
        task3=task3,
        admet=admet,
        template_lines=template_summary,
    )

    return {
        "drug_name": drug_name,
        "smiles": smiles,
        "admet": admet,
        "verdict": verdict,
        "verdict_reason": reason,
        "verdict_confidence": confidence,
        "summary": ai_summary,
    }


def _compute_admet(mol) -> dict:
    mw = Descriptors.MolWt(mol)
    logp = Descriptors.MolLogP(mol)
    hbd = rdMolDescriptors.CalcNumHBD(mol)
    hba = rdMolDescriptors.CalcNumHBA(mol)
    tpsa = Descriptors.TPSA(mol)
    rot = rdMolDescriptors.CalcNumRotatableBonds(mol)
    rings = rdMolDescriptors.CalcNumRings(mol)
    arom = rdMolDescriptors.CalcNumAromaticRings(mol)
    heavy = mol.GetNumHeavyAtoms()

    # Lipinski
    lip_violations = sum([mw > 500, logp > 5, hbd > 5, hba > 10])
    lip_pass = lip_violations == 0

    # Veber (oral bioavailability)
    veber_pass = tpsa <= 140 and rot <= 10

    # Egan (GI absorption)
    egan_pass = logp <= 5.88 and tpsa <= 131.6

    # PAINS filter (pan-assay interference compounds)
    params = FilterCatalogParams()
    params.AddCatalog(FilterCatalogParams.FilterCatalogs.PAINS)
    catalog = FilterCatalog(params)
    pains_flag = catalog.HasMatch(mol)
    pains_alerts = []
    if pains_flag:
        for match in catalog.GetMatches(mol):
            pains_alerts.append(match.GetDescription())

    # Absorption estimate (simple heuristic)
    gi_absorption = "High" if tpsa < 60 and logp > 0 else ("Low" if tpsa > 140 else "Medium")

    # BBB estimate (blood-brain barrier)
    bbb_penetrant = tpsa < 90 and mw < 450 and logp < 4.5

    flags = []
    if not lip_pass:
        flags.append(f"Lipinski violation ({lip_violations} rule(s) broken)")
    if not veber_pass:
        flags.append("Poor oral bioavailability (Veber)")
    if pains_flag:
        flags.append(f"PAINS alert: {', '.join(pains_alerts[:2])}")
    if mw > 800:
        flags.append("Very high molecular weight — difficult to formulate")

    return {
        "mw": round(mw, 2),
        "logp": round(logp, 2),
        "hbd": hbd,
        "hba": hba,
        "tpsa": round(tpsa, 2),
        "rotatable_bonds": rot,
        "rings": rings,
        "aromatic_rings": arom,
        "heavy_atoms": heavy,
        "lipinski_pass": lip_pass,
        "lipinski_violations": lip_violations,
        "veber_pass": veber_pass,
        "egan_pass": egan_pass,
        "gi_absorption": gi_absorption,
        "bbb_penetrant": bbb_penetrant,
        "pains_flag": pains_flag,
        "pains_alerts": pains_alerts[:3],
        "flags": flags,
    }


def _compute_verdict(task2_result: dict, task3_result: dict, admet: dict, drug_info: dict):
    score = 0
    reasons = []

    # Pocket confidence
    n_pockets = task2_result.get("n_pockets", 0)
    low_conf = task2_result.get("low_confidence_warning", False)
    if n_pockets > 0:
        score += 2
        reasons.append(f"{n_pockets} druggable pocket(s) detected")
    if low_conf:
        score -= 1
        reasons.append("top pocket is in a low-confidence structural region")

    # Affinity
    predicted_active = task3_result.get("predicted_active")
    ensemble_prob = task3_result.get("ensemble_prob")
    percentile = task3_result.get("percentile_vs_known")
    if predicted_active is True:
        score += 3
        reasons.append(f"predicted active (probability {ensemble_prob:.2f})")
    elif predicted_active is False:
        score -= 2
        reasons.append(f"predicted inactive (probability {ensemble_prob:.2f})")
    if percentile is not None and percentile >= 80:
        score += 1
        reasons.append(f"ranks in top {100 - percentile:.0f}% of known compounds")

    # Drug-likeness
    if admet["lipinski_pass"]:
        score += 2
        reasons.append("passes Lipinski drug-likeness rules")
    else:
        score -= 1
        reasons.append(f"{admet['lipinski_violations']} Lipinski violation(s)")
    if admet["veber_pass"]:
        score += 1
    if admet["pains_flag"]:
        score -= 2
        reasons.append("PAINS alert (may interfere with assays)")

    # Verdict
    if score >= 6:
        verdict = "Promising"
        confidence = "High"
    elif score >= 3:
        verdict = "Uncertain"
        confidence = "Medium"
    else:
        verdict = "Not Recommended"
        confidence = "Low"

    reason_str = "; ".join(reasons[:4])
    return verdict, reason_str, confidence


def _gemini_summary(
    drug_name: str, target: str, verdict: str,
    task2: dict, task3: dict, admet: dict, template_lines: list[str]
) -> list[str]:
    """Generate a richer plain-English summary using Gemini. Falls back to template on error."""
    try:
        import os
        import google.generativeai as genai
        api_key = os.getenv("GEMINI_API_KEY", "")
        if not api_key:
            return template_lines

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        n_pockets = task2.get("n_pockets", 0)
        top_plddt = task2.get("pockets", [{}])[0].get("plddt_mean", 0) if n_pockets else 0
        prob = task3.get("ensemble_prob")
        rank = task3.get("rank_vs_known")
        n_ref = task3.get("n_reference_compounds", 0)

        prompt = f"""You are a drug discovery scientist explaining results to a researcher in plain English.

Drug: {drug_name}
Target protein: {target}
Overall verdict: {verdict}

Pipeline findings:
- Binding pockets detected: {n_pockets} (top pocket structural confidence: {top_plddt:.0f}%)
- Affinity prediction: {'active, probability ' + str(round(prob, 2)) if prob is not None else 'not available'}
- Rank among {n_ref} known compounds: {rank if rank else 'N/A'}
- Molecular weight: {admet.get('mw')} Da, LogP: {admet.get('logp')}, TPSA: {admet.get('tpsa')} Å²
- Lipinski pass: {admet.get('lipinski_pass')}, Veber pass: {admet.get('veber_pass')}, PAINS flag: {admet.get('pains_flag')}

Write exactly 3 sentences as a JSON array of strings (no markdown, just plain text):
1. What the protein structure analysis found (pocket quality and confidence)
2. What the affinity prediction means for this drug-target pair
3. What the drug-likeness properties mean for real-world use

Return ONLY a JSON array like: ["sentence1", "sentence2", "sentence3"]"""

        resp = model.generate_content(prompt)
        text = resp.text.strip()
        # Extract JSON array from response
        import json, re
        match = re.search(r'\[.*?\]', text, re.DOTALL)
        if match:
            lines = json.loads(match.group())
            if isinstance(lines, list) and len(lines) >= 2:
                return [str(l) for l in lines]
    except Exception:
        pass
    return template_lines


def _plain_english_summary(verdict: str, task2: dict, task3: dict, admet: dict, drug_name: str) -> list[str]:
    lines = []

    n_pockets = task2.get("n_pockets", 0)
    if n_pockets > 0:
        top = task2.get("pockets", [{}])[0]
        conf = top.get("plddt_mean", 0)
        lines.append(
            f"The target protein has {n_pockets} binding pocket(s). "
            f"The best pocket has {conf:.0f}% average structural confidence."
        )
    else:
        lines.append("No binding pockets were detected on this protein.")

    prob = task3.get("ensemble_prob")
    n_ref = task3.get("n_reference_compounds", 0)
    pct = task3.get("percentile_vs_known")
    if prob is not None:
        activity = "likely active" if prob >= 0.5 else "likely inactive"
        lines.append(
            f"{drug_name} is {activity} against this target (score {prob:.2f}). "
            + (f"It ranks better than {pct:.0f}% of {n_ref} known compounds." if pct else "")
        )
    else:
        lines.append(f"Affinity prediction was not available for this target.")

    lip = "passes" if admet["lipinski_pass"] else "fails"
    flags = admet.get("flags", [])
    lines.append(
        f"Drug-likeness: {drug_name} {lip} Lipinski's Rule of Five "
        + (f"({', '.join(flags[:2])})" if flags else "(no major concerns)") + "."
    )

    return lines
