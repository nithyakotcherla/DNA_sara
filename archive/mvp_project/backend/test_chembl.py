import sys
sys.path.insert(0, '.')
from utils.chembl import fetch_chembl_ic50, label_compounds
print('Fetching ChEMBL CHEMBL3563...')
records = fetch_chembl_ic50('CHEMBL3563')
print(f'Fetched {len(records)} records')
labeled = label_compounds(records, ic50_cutoff_active=10000)
active = sum(c['label'] == 1 for c in labeled)
inactive = sum(c['label'] == 0 for c in labeled)
print(f'Labeled {len(labeled)} compounds. Active: {active}, Inactive: {inactive}')
print('SMILES sample:', labeled[0]['smiles'][:60] if labeled else 'none')
