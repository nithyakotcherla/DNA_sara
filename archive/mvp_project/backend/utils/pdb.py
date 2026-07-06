import tempfile
from pathlib import Path
import httpx
from Bio import PDB


ALPHAFOLD_URL = "https://alphafold.ebi.ac.uk/files/AF-{uniprot_id}-F1-model_v6.pdb"
RCSB_URL = "https://files.rcsb.org/download/{pdb_id}.pdb"


async def fetch_alphafold(uniprot_id: str, out_dir: Path) -> Path:
    url = ALPHAFOLD_URL.format(uniprot_id=uniprot_id)
    async with httpx.AsyncClient(timeout=60.0) as client:
        r = await client.get(url)
    if r.status_code != 200:
        raise RuntimeError(f"AlphaFold fetch failed for {uniprot_id} (HTTP {r.status_code}). URL: {url}")
    out_path = out_dir / f"AF_{uniprot_id}.pdb"
    out_path.write_bytes(r.content)
    return out_path


def fetch_alphafold_sync(uniprot_id: str, out_dir: Path) -> Path:
    import httpx as _httpx
    url = ALPHAFOLD_URL.format(uniprot_id=uniprot_id)
    with _httpx.Client(timeout=60.0) as client:
        r = client.get(url)
    if r.status_code != 200:
        raise RuntimeError(f"AlphaFold fetch failed for {uniprot_id} (HTTP {r.status_code}). URL: {url}")
    out_path = out_dir / f"AF_{uniprot_id}.pdb"
    out_path.write_bytes(r.content)
    return out_path


def parse_plddt(pdb_path: Path) -> dict:
    parser = PDB.PDBParser(QUIET=True)
    structure = parser.get_structure("prot", str(pdb_path))
    plddt = {}
    for model in structure:
        for chain in model:
            for residue in chain:
                res_id = residue.get_id()[1]
                atoms = list(residue.get_atoms())
                if atoms:
                    plddt[res_id] = atoms[0].bfactor
    return plddt


def get_residue_coords(pdb_path: Path) -> list[dict]:
    parser = PDB.PDBParser(QUIET=True)
    structure = parser.get_structure("prot", str(pdb_path))
    residues = []
    for model in structure:
        for chain in model:
            for residue in chain:
                atoms = list(residue.get_atoms())
                if not atoms:
                    continue
                ca = next((a for a in atoms if a.get_name() == "CA"), atoms[0])
                residues.append({
                    "res_id": residue.get_id()[1],
                    "x": float(ca.get_vector()[0]),
                    "y": float(ca.get_vector()[1]),
                    "z": float(ca.get_vector()[2]),
                })
    return residues
