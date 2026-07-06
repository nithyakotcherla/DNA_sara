import numpy as np
from rdkit import Chem
from rdkit.Chem import Descriptors

try:
    from rdkit.Chem.rdFingerprintGenerator import GetMorganGenerator
    _morgan_gen = GetMorganGenerator(radius=2, fpSize=2048)
    def _get_fp(mol):
        return _morgan_gen.GetFingerprintAsNumPy(mol).astype(np.float32)
except ImportError:
    from rdkit.Chem import AllChem
    def _get_fp(mol):
        fp = AllChem.GetMorganFingerprintAsBitVect(mol, radius=2, nBits=2048)
        return np.array(fp, dtype=np.float32)

DESCRIPTOR_FNS = [
    Descriptors.MolWt,
    Descriptors.MolLogP,
    Descriptors.NumHDonors,
    Descriptors.NumHAcceptors,
    Descriptors.TPSA,
    Descriptors.NumRotatableBonds,
    Descriptors.RingCount,
    Descriptors.NumAromaticRings,
    Descriptors.FractionCSP3,
    Descriptors.NumAliphaticRings,
    Descriptors.NumSaturatedRings,
    Descriptors.HeavyAtomCount,
]


def smiles_to_features(smiles: str) -> np.ndarray:
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise ValueError(f"RDKit cannot parse SMILES: {smiles[:80]}")
    fp_arr = _get_fp(mol)
    desc = np.array([fn(mol) for fn in DESCRIPTOR_FNS], dtype=np.float32)
    return np.concatenate([fp_arr, desc])  # 2060-dim


def featurize_batch(smiles_list: list[str]) -> tuple[np.ndarray, list[int]]:
    features = []
    valid_indices = []
    for i, smi in enumerate(smiles_list):
        try:
            features.append(smiles_to_features(smi))
            valid_indices.append(i)
        except ValueError:
            raise  # per spec: do NOT silently skip
    return np.array(features, dtype=np.float32), valid_indices
