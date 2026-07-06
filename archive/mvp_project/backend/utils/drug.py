"""Drug resolution: name / SMILES / molecular formula → 3D SDF + properties via RDKit."""
import base64
import re
import urllib.parse

import httpx
from rdkit import Chem
from rdkit.Chem import Descriptors, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D

PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug"

# ── Input-type detection ────────────────────────────────────────────────────

_FORMULA_RE = re.compile(r'^(?:[A-Z][a-z]?\d*)+$')
_AROMATIC_ATOMS = set('cnosp')   # lowercase SMILES aromatic ring atoms
_STRONG_SMILES  = set('=#@[]\\/%+-()')

def _looks_like_formula(s: str) -> bool:
    """Detect molecular formulas like C12H12N4O3 or C6H6."""
    if not s or not s[0].isupper():
        return False
    # No spaces, no aromatic lowercase letters
    if ' ' in s or any(c in _AROMATIC_ATOMS for c in s):
        return False
    return bool(_FORMULA_RE.match(s))


def _looks_like_smiles(s: str) -> bool:
    """
    Detect SMILES strings including aromatic notation (Cc1ccccc1, c1ccccc1, etc).
    Also catches Kekulé SMILES like C1=CC=CC=C1.
    Returns False for molecular formulas and drug names.
    """
    if not s or ' ' in s:
        return False
    # Already identified as formula → not SMILES
    if _looks_like_formula(s):
        return False
    # Strong SMILES punctuation
    if any(c in _STRONG_SMILES for c in s):
        return True
    # Aromatic ring SMILES: lowercase aromatic atom + ring-closure digit
    has_aromatic = any(c in _AROMATIC_ATOMS for c in s)
    has_digit    = any(c.isdigit() for c in s)
    if has_aromatic and has_digit:
        return True
    return False


# ── Public API ──────────────────────────────────────────────────────────────

def resolve_drug(drug_input: str) -> dict:
    """
    Accept a drug common name, SMILES string, or molecular formula.
    Returns a dict including: smiles, name, formula, cid, sdf_3d, svg_b64,
    mw, logp, hbd, hba, tpsa, rotatable_bonds, lipinski_pass, lipinski (full dict).
    """
    s = drug_input.strip()
    if not s:
        raise RuntimeError("Drug input is empty.")

    smiles = None
    name   = s
    cid    = None
    formula = None
    identified_from = "name"

    if _looks_like_formula(s):
        identified_from = "formula"
        info = _pubchem_formula_to_info(s)
        smiles  = info["smiles"]
        name    = info.get("name") or s
        cid     = info.get("cid")
        formula = info.get("formula") or s

    elif _looks_like_smiles(s):
        identified_from = "smiles"
        smiles = s
        try:
            info = _pubchem_smiles_to_info(smiles)
            if info.get("name"):
                name = info["name"]
            cid = info.get("cid")
            formula = info.get("formula")
        except Exception:
            pass  # Name identification optional — 3D still works

    else:
        info   = _pubchem_name_to_info(s)
        smiles = info["smiles"]
        cid    = info.get("cid")

    if not smiles:
        raise RuntimeError(f"Could not resolve '{s}' to a SMILES string.")

    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise RuntimeError(f"Invalid SMILES '{smiles}' from input '{s}'.")

    canon_smiles = Chem.MolToSmiles(mol)
    if not formula:
        formula = rdMolDescriptors.CalcMolFormula(mol)

    sdf_3d  = _smiles_to_3d_sdf(canon_smiles)
    svg_b64 = _mol_to_svg_b64(mol)
    lip     = _lipinski(mol)

    return {
        "smiles":            canon_smiles,
        "name":              name,
        "cid":               cid,
        "formula":           formula,
        "identified_from":   identified_from,
        "sdf_3d":            sdf_3d,
        "svg_b64":           svg_b64,
        "lipinski":          lip,
        # Flat copies for convenience
        "mw":                lip["mw"],
        "logp":              lip["logp"],
        "hbd":               lip["hbd"],
        "hba":               lip["hba"],
        "tpsa":              lip["tpsa"],
        "rotatable_bonds":   lip["rotatable_bonds"],
        "lipinski_pass":     lip["lipinski_pass"],
        "veber_pass":        lip["veber_pass"],
    }


# ── PubChem helpers ─────────────────────────────────────────────────────────

def _pubchem_name_to_info(name: str) -> dict:
    encoded = urllib.parse.quote(name)
    url = (f"{PUBCHEM}/compound/name/{encoded}"
           "/property/IsomericSMILES,CanonicalSMILES,IUPACName,MolecularFormula/JSON")
    resp = httpx.get(url, timeout=20)
    if resp.status_code != 200:
        raise RuntimeError(
            f"PubChem could not find '{name}' (HTTP {resp.status_code}). "
            "Try a SMILES string or molecular formula instead."
        )
    props = resp.json()["PropertyTable"]["Properties"][0]
    # PubChem sometimes returns "SMILES" instead of "IsomericSMILES"/"CanonicalSMILES"
    smiles = (props.get("IsomericSMILES") or props.get("CanonicalSMILES")
              or props.get("SMILES") or props.get("ConnectivitySMILES") or "")
    if not smiles:
        raise RuntimeError(f"PubChem returned no SMILES for '{name}'.")
    return {
        "smiles":  smiles,
        "cid":     str(props.get("CID", "")),
        "formula": props.get("MolecularFormula", ""),
    }


def _pubchem_smiles_to_info(smiles: str) -> dict:
    """SMILES → PubChem reverse lookup: identify name + formula."""
    encoded = urllib.parse.quote(smiles)
    url = (f"{PUBCHEM}/compound/smiles/{encoded}"
           "/property/IUPACName,MolecularFormula,MolecularWeight/JSON")
    resp = httpx.get(url, timeout=15)
    if resp.status_code != 200:
        return {}
    props = resp.json().get("PropertyTable", {}).get("Properties", [{}])[0]
    return {
        "name":    props.get("IUPACName", ""),
        "cid":     str(props.get("CID", "")),
        "formula": props.get("MolecularFormula", ""),
    }


def _pubchem_formula_to_info(formula: str) -> dict:
    """Molecular formula → PubChem formula search → first compound."""
    encoded = urllib.parse.quote(formula)
    url = (f"{PUBCHEM}/compound/fastformula/{encoded}"
           "/property/IsomericSMILES,IUPACName,MolecularFormula/JSON")
    resp = httpx.get(url, timeout=20)
    if resp.status_code != 200:
        raise RuntimeError(
            f"PubChem could not find formula '{formula}' (HTTP {resp.status_code})."
        )
    props = resp.json()["PropertyTable"]["Properties"][0]
    # PubChem formula search returns "SMILES" not "IsomericSMILES"
    smiles = props.get("IsomericSMILES") or props.get("SMILES") or ""
    if not smiles:
        raise RuntimeError(f"PubChem returned no SMILES for formula '{formula}'.")
    return {
        "smiles":  smiles,
        "name":    props.get("IUPACName", formula),
        "cid":     str(props.get("CID", "")),
        "formula": props.get("MolecularFormula", formula),
    }


# ── RDKit helpers ───────────────────────────────────────────────────────────

def _smiles_to_3d_sdf(smiles: str) -> str:
    """Generate an MMFF-optimised 3D SDF block from a SMILES string using RDKit."""
    from rdkit.Chem import AllChem
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        return ""
    mol_h = Chem.AddHs(mol)
    params = AllChem.ETKDGv3()
    params.randomSeed = 0xF00D
    rc = AllChem.EmbedMolecule(mol_h, params)
    if rc != 0:
        # Fallback to random coords
        AllChem.EmbedMolecule(mol_h, randomSeed=42)
    try:
        AllChem.MMFFOptimizeMolecule(mol_h, maxIters=2000)
    except Exception:
        pass
    mol_noh = Chem.RemoveHs(mol_h)
    return Chem.MolToMolBlock(mol_noh)


# Keep old name as alias so other callers don't break
smiles_to_sdf = _smiles_to_3d_sdf


def _mol_to_svg_b64(mol) -> str:
    from rdkit.Chem import AllChem
    AllChem.Compute2DCoords(mol)
    drawer = rdMolDraw2D.MolDraw2DSVG(300, 200)
    drawer.drawOptions().addStereoAnnotation = True
    drawer.DrawMolecule(mol)
    drawer.FinishDrawing()
    svg = drawer.GetDrawingText()
    return base64.b64encode(svg.encode()).decode()


def _lipinski(mol) -> dict:
    mw   = Descriptors.MolWt(mol)
    logp = Descriptors.MolLogP(mol)
    hbd  = rdMolDescriptors.CalcNumHBD(mol)
    hba  = rdMolDescriptors.CalcNumHBA(mol)
    tpsa = Descriptors.TPSA(mol)
    rot  = rdMolDescriptors.CalcNumRotatableBonds(mol)
    violations = sum([mw > 500, logp > 5, hbd > 5, hba > 10])
    return {
        "mw":               round(mw, 2),
        "logp":             round(logp, 2),
        "hbd":              hbd,
        "hba":              hba,
        "tpsa":             round(tpsa, 2),
        "rotatable_bonds":  rot,
        "violations":       violations,
        "lipinski_pass":    violations == 0,
        "veber_pass":       tpsa <= 140 and rot <= 10,
    }
