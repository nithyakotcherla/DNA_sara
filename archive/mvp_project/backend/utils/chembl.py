import time
import httpx

CHEMBL_URL = (
    "https://www.ebi.ac.uk/chembl/api/data/activity"
    "?target_chembl_id={target_id}&standard_type=IC50&limit=500&offset={offset}&format=json"
)

_TIMEOUT = httpx.Timeout(connect=30.0, read=120.0, write=30.0, pool=10.0)
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; NTDScout/1.0; research)",
    "Accept": "application/json",
}


def fetch_chembl_ic50(target_chembl_id: str) -> list[dict]:
    records = []
    offset = 0
    with httpx.Client(timeout=_TIMEOUT, follow_redirects=True, headers=_HEADERS) as client:
        while True:
            url = CHEMBL_URL.format(target_id=target_chembl_id, offset=offset)
            r = None
            last_exc = None
            for attempt in range(5):
                wait = 5 * (attempt + 1)
                try:
                    r = client.get(url)
                    if r.status_code == 200:
                        break
                    if r.status_code == 404:
                        break
                    # 500 or other server error - wait and retry
                    r = None
                    time.sleep(wait)
                except (httpx.ReadTimeout, httpx.ConnectTimeout) as e:
                    last_exc = e
                    if attempt == 4:
                        raise RuntimeError(f"ChEMBL timed out after 5 attempts for {target_chembl_id}")
                    time.sleep(wait)
            if r is None:
                # All 5 attempts failed — treat as no data rather than hard crash.
                # task3 handles len(labeled) < 10 by falling back to _predict_without_chembl.
                if last_exc:
                    print(f"[chembl] WARNING: connection failed for {target_chembl_id}: {last_exc} — returning {len(records)} records collected so far")
                else:
                    print(f"[chembl] WARNING: server error for {target_chembl_id} after 5 retries — returning {len(records)} records collected so far")
                break
            if r.status_code != 200:
                raise RuntimeError(f"ChEMBL fetch failed for {target_chembl_id} (HTTP {r.status_code})")
            data = r.json()
            activities = data.get("activities", [])
            records.extend(activities)
            page_meta = data.get("page_meta", {})
            if page_meta.get("next") is None:
                break
            offset += 500
    return records


def label_compounds(records: list[dict], ic50_cutoff_active: float = 10000, ic50_cutoff_inactive: float = 100000) -> list[dict]:
    labeled = []
    for rec in records:
        value = rec.get("standard_value")
        smiles = rec.get("canonical_smiles") or rec.get("molecule_smiles")
        cid = rec.get("molecule_chembl_id")
        if not value or not smiles:
            continue
        try:
            ic50 = float(value)
        except (ValueError, TypeError):
            continue
        if ic50 <= ic50_cutoff_active:
            label = 1
        elif ic50 >= ic50_cutoff_inactive:
            label = 0
        else:
            continue  # grey zone
        labeled.append({"chembl_id": cid, "smiles": smiles, "ic50": ic50, "label": label})
    return labeled
