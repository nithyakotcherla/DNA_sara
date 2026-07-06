"""Task 1 - Structures & Drug Info: fetch AlphaFold PDB + resolve drug + Lipinski."""
import tempfile
from pathlib import Path

from utils.pdb import fetch_alphafold_sync, parse_plddt
from utils.drug import resolve_drug, smiles_to_sdf


def _plddt_distribution(vals: list) -> dict:
    """Bucket pLDDT values for chart display."""
    n = len(vals) or 1
    return {
        "very_high": round(sum(1 for v in vals if v >= 90) / n * 100, 1),
        "high": round(sum(1 for v in vals if 70 <= v < 90) / n * 100, 1),
        "medium": round(sum(1 for v in vals if 50 <= v < 70) / n * 100, 1),
        "low": round(sum(1 for v in vals if v < 50) / n * 100, 1),
    }


def run(session: dict) -> dict:
    params = session["params"]
    uniprot_id = params.get("uniprot_id")
    drug_input = params.get("drug_input", "")

    if not drug_input:
        raise RuntimeError("No drug input provided.")

    # Fetch protein structure (skip if no UniProt ID — some targets use geometric pockets only)
    pdb_string = ""
    plddt_map = {}
    if uniprot_id:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            pdb_path = fetch_alphafold_sync(uniprot_id, tmp_path)
            pdb_string = pdb_path.read_text()
            plddt_map = parse_plddt(pdb_path)
    # else: no UniProt ID — proceed without structure (affinity prediction still runs via ChEMBL)

    plddt_vals = list(plddt_map.values())
    mean_plddt = sum(plddt_vals) / len(plddt_vals) if plddt_vals else 0.0
    frac_high = sum(1 for v in plddt_vals if v >= 70) / len(plddt_vals) if plddt_vals else 0.0
    frac_very_high = sum(1 for v in plddt_vals if v >= 90) / len(plddt_vals) if plddt_vals else 0.0

    # Resolve drug — use pre-resolved SMILES from frontend if available (avoids second PubChem call)
    pre_smiles = params.get("drug_smiles", "").strip()
    if pre_smiles:
        from rdkit import Chem as _C
        _mol_check = _C.MolFromSmiles(pre_smiles)
        if _mol_check is not None:
            from utils.drug import _lipinski, _mol_to_svg_b64
            canon = _C.MolToSmiles(_mol_check)
            drug_info = {
                "smiles": canon,
                "name": drug_input,
                "cid": None,
                "svg_b64": _mol_to_svg_b64(_mol_check),
                "lipinski": _lipinski(_mol_check),
            }
        else:
            drug_info = resolve_drug(drug_input)
    else:
        drug_info = resolve_drug(drug_input)

    # Generate 3D SDF + compute molecular volume
    sdf_string = ""
    drug_volume_a3 = 0.0
    try:
        sdf_string = smiles_to_sdf(drug_info["smiles"])
        from rdkit import Chem as _C
        from rdkit.Chem import AllChem as _AC
        _m = _C.MolFromSmiles(drug_info["smiles"])
        if _m:
            _mh = _C.AddHs(_m)
            if _AC.EmbedMolecule(_mh, _AC.ETKDGv3()) == 0:
                _AC.MMFFOptimizeMolecule(_mh)
                drug_volume_a3 = float(_AC.ComputeMolVolume(_mh))
    except Exception:
        drug_volume_a3 = drug_info.get("lipinski", {}).get("mw", 400) * 1.5

    return {
        "pdb_string": pdb_string,
        "uniprot_id": uniprot_id,
        "protein_mean_plddt": round(mean_plddt, 1),
        "protein_frac_high_plddt": round(frac_high, 3),
        "protein_frac_very_high_plddt": round(frac_very_high, 3),
        "n_residues": len(plddt_map),
        "drug": drug_info,
        "drug_sdf": sdf_string,
        "drug_volume_angstrom3": round(drug_volume_a3, 1),
        "plddt_distribution": _plddt_distribution(plddt_vals),
    }
