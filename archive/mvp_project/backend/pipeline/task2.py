"""Task 2 - Pocket Detection + Docking Box: pLDDT-aware DBSCAN + C4 centroid."""
import csv
import subprocess
import tempfile
from pathlib import Path

import numpy as np

from utils.pdb import parse_plddt, get_residue_coords

P2RANK_JAR = Path(__file__).parent.parent.parent / "p2rank" / "p2rank.jar"


def run(session: dict) -> dict:
    params = session["params"]
    confidence_mode = params.get("confidence_mode", "C4")
    plddt_threshold = params.get("plddt_threshold", 50)

    task1_result = session["tasks"].get("1", {}).get("result") or {}
    pdb_string = task1_result.get("pdb_string", "")
    if not pdb_string:
        # No AlphaFold structure available (target has no UniProt ID)
        # Return a graceful empty result so task3/4 can still run via ChEMBL
        return {
            "pockets": [],
            "n_pockets": 0,
            "n_phantom": 0,
            "confidence_mode": confidence_mode,
            "low_confidence_warning": False,
            "docking_box": None,
            "no_structure": True,
            "note": "No AlphaFold structure available for this target — pocket detection skipped. Affinity prediction uses ChEMBL data only.",
        }

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        pdb_path = tmp_path / "protein.pdb"
        pdb_path.write_text(pdb_string)

        plddt_map = parse_plddt(pdb_path)
        residues = get_residue_coords(pdb_path)

        if confidence_mode == "C3":
            pdb_path = _filter_pdb_by_plddt(pdb_path, plddt_map, plddt_threshold, tmp_path)

        pockets_raw = _run_p2rank(pdb_path, tmp_path)

    if not pockets_raw:
        raise RuntimeError("Pocket detection returned 0 pockets. Check protein structure.")

    drug_volume = session["tasks"].get("1", {}).get("result", {}).get("drug_volume_angstrom3", 0.0)
    pockets = _score_pockets_v2(pockets_raw, plddt_map, residues, confidence_mode, drug_volume=drug_volume)

    # Compute docking box from top pocket (C4 soft-weighted centroid)
    top_pocket = pockets[0]
    docking_box = _compute_docking_box(top_pocket, residues, plddt_map, confidence_mode)

    # Confidence gate: warn if top pocket is mostly low-confidence
    low_conf_warning = top_pocket.get("frac_lt70", 0) > 0.4

    return {
        "pockets": pockets,
        "n_pockets": len(pockets),
        "n_phantom": sum(1 for p in pockets if p.get("is_phantom")),
        "confidence_mode": confidence_mode,
        "low_confidence_warning": low_conf_warning,
        "docking_box": docking_box,
    }


def _filter_pdb_by_plddt(pdb_path: Path, plddt_map: dict, threshold: float, tmp: Path) -> Path:
    filtered = []
    with open(pdb_path) as f:
        for line in f:
            if line.startswith(("ATOM", "HETATM")):
                try:
                    res_id = int(line[22:26].strip())
                except ValueError:
                    filtered.append(line)
                    continue
                if plddt_map.get(res_id, 100.0) >= threshold:
                    filtered.append(line)
            else:
                filtered.append(line)
    out = tmp / "filtered.pdb"
    out.write_text("".join(filtered))
    return out


def _run_p2rank(pdb_path: Path, output_dir: Path) -> list[dict]:
    if not P2RANK_JAR.exists():
        return _geometric_pockets(pdb_path)
    p2rank_out = output_dir / "p2rank_out"
    p2rank_out.mkdir(exist_ok=True)
    cmd = ["java", "-jar", str(P2RANK_JAR), "predict", "-f", str(pdb_path), "-o", str(p2rank_out)]
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=300)
    except (subprocess.CalledProcessError, FileNotFoundError):
        return _geometric_pockets(pdb_path)

    csv_file = next(p2rank_out.rglob("predictions_*.csv"), None)
    if not csv_file:
        raise RuntimeError("P2Rank ran but no predictions CSV found.")

    pockets = []
    with open(csv_file) as f:
        for row in csv.DictReader(f):
            pockets.append({
                "rank": int(row.get("rank", 0)),
                "center_x": float(row.get("center_x", 0)),
                "center_y": float(row.get("center_y", 0)),
                "center_z": float(row.get("center_z", 0)),
                "size": int(row.get("surf_atom_ids", "").count(",") + 1) if row.get("surf_atom_ids") else 0,
                "p2rank_score": float(row.get("score", 0)),
                "residue_ids": [int(x) for x in row.get("residue_ids", "").split() if x.isdigit()],
            })
    return pockets


def _geometric_pockets(pdb_path: Path) -> list[dict]:
    """
    Grid-density + Non-Maximum Suppression pocket finder.

    1. Scan a 3-Å probe grid: keep points with MODERATE Cα density (surface pockets,
       not empty space, not buried core).
    2. Sort all probe points by density and greedily select peaks with ≥10 Å separation
       (NMS). Each surviving peak is a distinct binding pocket center.

    This guarantees multiple distinct pockets regardless of protein size.
    """
    residues = get_residue_coords(pdb_path)
    if not residues:
        raise RuntimeError("PDB has no residues.")
    coords = np.array([[r["x"], r["y"], r["z"]] for r in residues])
    n_res = len(coords)

    GRID_STEP  = 3.0          # Å between grid probe points
    PROBE_R    = 8.0          # Å radius for counting Cα neighbors
    NMS_RADIUS = 10.0         # Å minimum distance between pocket centers
    MAX_POCKETS = 12
    MIN_N = max(4, n_res // 80)   # fewer → empty space
    MAX_N = max(20, n_res // 10)  # more  → buried core

    lo = coords.min(axis=0) - 1.5
    hi = coords.max(axis=0) + 1.5

    pocket_sites: list = []
    pocket_dens:  list = []

    for x in np.arange(lo[0], hi[0], GRID_STEP):
        for y in np.arange(lo[1], hi[1], GRID_STEP):
            for z in np.arange(lo[2], hi[2], GRID_STEP):
                pt = np.array([x, y, z])
                nbrs = int((np.linalg.norm(coords - pt, axis=1) < PROBE_R).sum())
                if MIN_N <= nbrs <= MAX_N:
                    pocket_sites.append(pt)
                    pocket_dens.append(nbrs)

    if len(pocket_sites) < 4:
        return _fallback_region_pockets(residues, coords)

    arr_sites = np.array(pocket_sites)
    arr_dens  = np.array(pocket_dens, dtype=np.float32)

    # Non-Maximum Suppression: pick highest-density point, suppress 10 Å radius, repeat
    order     = np.argsort(arr_dens)[::-1]
    sites_ord = arr_sites[order]
    dens_ord  = arr_dens[order]
    used      = np.zeros(len(sites_ord), dtype=bool)

    selected_centers: list = []
    selected_scores:  list = []

    for i in range(len(sites_ord)):
        if used[i]:
            continue
        center = sites_ord[i]
        selected_centers.append(center)
        selected_scores.append(float(dens_ord[i]))
        dists = np.linalg.norm(sites_ord - center, axis=1)
        used[dists < NMS_RADIUS] = True
        if len(selected_centers) >= MAX_POCKETS:
            break

    pockets = []
    for i, (center, score) in enumerate(zip(selected_centers, selected_scores)):
        near = np.linalg.norm(coords - center, axis=1) < PROBE_R
        res_ids = [residues[j]["res_id"] for j in range(n_res) if near[j]]
        pockets.append({
            "rank": i + 1,
            "center_x": float(center[0]),
            "center_y": float(center[1]),
            "center_z": float(center[2]),
            "size": max(int(near.sum()), 1),
            "p2rank_score": round(score / float(MAX_N), 3),
            "residue_ids": res_ids,
        })

    # Already sorted by NMS (highest density first)
    for i, p in enumerate(pockets):
        p["rank"] = i + 1
    return pockets


def _fallback_region_pockets(residues: list, coords: np.ndarray) -> list[dict]:
    """KMeans fallback: splits the protein into spatial regions."""
    from sklearn.cluster import KMeans
    n_clusters = min(5, max(2, len(residues) // 30))
    km = KMeans(n_clusters=n_clusters, n_init=5, random_state=42).fit(coords)
    pockets = []
    for k in range(n_clusters):
        mask = km.labels_ == k
        res_ids = [residues[i]["res_id"] for i in range(len(residues)) if mask[i]]
        center = coords[mask].mean(axis=0)
        pockets.append({
            "rank": k + 1,
            "center_x": float(center[0]),
            "center_y": float(center[1]),
            "center_z": float(center[2]),
            "size": int(mask.sum()),
            "p2rank_score": 0.4,
            "residue_ids": res_ids,
        })
    pockets.sort(key=lambda p: p["size"], reverse=True)
    return pockets


def _druggability_score(plddt_mean: float, size: int, is_phantom: bool,
                        v2_score: float, pocket_vol: float, drug_vol: float) -> float:
    """Expert druggability score 0-100: pLDDT 35% | size 25% | phantom 15% | burial 15% | fit 10%."""
    plddt_s = plddt_mean / 100.0

    if size < 8:
        size_s = size / 8 * 0.5
    elif size <= 30:
        size_s = 0.5 + (size - 8) / 22 * 0.5
    else:
        size_s = max(0.2, 1.0 - (size - 30) / 60)

    phantom_s = 0.0 if is_phantom else 1.0
    burial_s = min(1.0, v2_score / 30.0)

    if drug_vol and drug_vol > 0 and pocket_vol > 0:
        ratio = min(drug_vol, pocket_vol) / max(drug_vol, pocket_vol)
        fit_s = ratio
    else:
        fit_s = 0.5

    score = plddt_s * 0.35 + size_s * 0.25 + phantom_s * 0.15 + burial_s * 0.15 + fit_s * 0.10
    return round(score * 100, 1)


def _score_pockets_v2(pockets, plddt_map, residues, confidence_mode, drug_volume: float = 0.0):
    res_plddt = {r["res_id"]: plddt_map.get(r["res_id"], 50.0) for r in residues}
    scored = []
    for p in pockets:
        res_ids = p.get("residue_ids", [])
        plddts = [res_plddt.get(rid, 50.0) for rid in res_ids] if res_ids else []
        if plddts:
            arr = np.array(plddts)
            plddt_mean = float(arr.mean())
            frac_gte90 = float((arr >= 90).mean())
            frac_lt70 = float((arr < 70).mean())
        else:
            plddt_mean, frac_gte90, frac_lt70 = 50.0, 0.0, 1.0

        v2_score = float(p.get("size", 1)) * frac_gte90
        is_phantom = frac_lt70 > 0.1

        if confidence_mode == "C4" and res_ids:
            r_coords = np.array([[r["x"], r["y"], r["z"]] for r in residues if r["res_id"] in res_ids])
            weights = np.array([res_plddt.get(rid, 50.0) / 100.0 for rid in res_ids if rid in res_plddt])
            if len(r_coords) > 0 and len(weights) == len(r_coords):
                c4 = np.average(r_coords, weights=weights, axis=0)
            else:
                c4 = np.array([p["center_x"], p["center_y"], p["center_z"]])
        else:
            c4 = np.array([p["center_x"], p["center_y"], p["center_z"]])

        pocket_vol = max(1, p.get("size", 0)) * 120  # Å³ estimate (~120 Å³/residue contact area)
        drugg = _druggability_score(plddt_mean, p.get("size", 0), is_phantom, v2_score, pocket_vol, drug_volume)

        scored.append({
            "rank": p["rank"],
            "center_x": float(c4[0]),
            "center_y": float(c4[1]),
            "center_z": float(c4[2]),
            "size": p.get("size", 0),
            "v2_score": round(v2_score, 3),
            "p2rank_score": p.get("p2rank_score", 0.0),
            "plddt_mean": round(plddt_mean, 1),
            "frac_gte90": round(frac_gte90, 3),
            "frac_lt70": round(frac_lt70, 3),
            "is_phantom": is_phantom,
            "residue_ids": res_ids,
            "pocket_volume_angstrom3": pocket_vol,
            "druggability_score": drugg,
        })

    scored.sort(key=lambda x: x["druggability_score"], reverse=True)
    for i, p in enumerate(scored):
        p["rank"] = i + 1
        p["label"] = chr(65 + i)  # A, B, C ...
        p["confidence_pct"] = round(p["plddt_mean"], 0)
        p["description"] = _pocket_description(p)
    return scored


def _pocket_description(p: dict) -> str:
    conf = p["plddt_mean"]
    phantom = p["is_phantom"]
    score = p["v2_score"]
    if phantom:
        return "Low-confidence region — treat results cautiously"
    if conf >= 90 and score >= 50:
        return "High-confidence, well-defined pocket — best target"
    if conf >= 70:
        return "Good confidence — suitable for docking"
    return "Moderate confidence — may be flexible loop region"


def _compute_docking_box(top_pocket: dict, residues: list, plddt_map: dict, confidence_mode: str) -> dict:
    res_ids = set(top_pocket.get("residue_ids", []))
    pocket_res = [r for r in residues if r["res_id"] in res_ids] if res_ids else residues[:20]
    if not pocket_res:
        pocket_res = residues[:20]

    coords = np.array([[r["x"], r["y"], r["z"]] for r in pocket_res])
    weights = np.array([plddt_map.get(r["res_id"], 50.0) / 100.0 for r in pocket_res])

    c1 = coords.mean(axis=0)
    c4 = np.average(coords, weights=weights, axis=0) if weights.sum() > 0 else c1

    active = c4 if confidence_mode == "C4" else c1
    extent = np.ptp(coords, axis=0) + 5.0
    box_size = np.maximum(extent, 15.0)
    displacement = float(np.linalg.norm(c4 - c1))

    vina_config = (
        f"center_x = {active[0]:.3f}\n"
        f"center_y = {active[1]:.3f}\n"
        f"center_z = {active[2]:.3f}\n"
        f"size_x = {box_size[0]:.1f}\n"
        f"size_y = {box_size[1]:.1f}\n"
        f"size_z = {box_size[2]:.1f}\n"
    )

    return {
        "center": {"x": float(active[0]), "y": float(active[1]), "z": float(active[2])},
        "box_size": {"x": float(box_size[0]), "y": float(box_size[1]), "z": float(box_size[2])},
        "c1_vs_c4_shift_angstrom": round(displacement, 2),
        "vina_config_text": vina_config,
        "confidence_mode": confidence_mode,
    }
