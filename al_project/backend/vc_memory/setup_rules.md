# Landing Page Setup Rules

## The Setup Flow (2 steps)

### Step 1 — Project Name (front of flip card)
- User types their name in the input
- Pressing Enter OR clicking the arrow button flips to Step 2
- Voice: "name my project [name]" → fill_name + auto-advance

### Step 2 — Protein + Drug (back of flip card, 2 tabs)
Tab ① Protein:
  1. Select disease (dropdown/chips): Chagas / Leishmaniasis / Sleeping Sickness
  2. Select protein (dropdown, only after disease chosen)
  → "Next: Drug →" button to advance to Drug tab

Tab ② Drug:
  1. Type drug name / SMILES / molecular formula in field
  2. Drug auto-resolves after 600ms — OR press Enter — OR voice "lookup [drug]"
  → "Start Lab →" button activates once drug is resolved

## CRITICAL: All 3 things needed before Start Lab unlocks
1. Project name (set in step 1)
2. Protein (disease + protein both selected)
3. Drug (typed + resolved to a structure)

## Available Proteins (ALL have AlphaFold 3D structures — NO ChEMBL-only proteins)

### Chagas Disease
- Cruzain (UniProt P25779) — cysteine protease, gold-standard target
- TcGAPDH (UniProt P04785) — glycolytic enzyme, NAD⁺ binding site
- TcTIM (UniProt P04789) — triosephosphate isomerase, homodimer interface

### Leishmaniasis
- LmPTR1 (UniProt Q8I2W2) — pteridine reductase, antifolate resistance bypass
- LiDHFR (UniProt Q94527) — dihydrofolate reductase, methotrexate binding
- LiTXNPx (UniProt P19880) — tryparedoxin peroxidase, antioxidant defense

### Sleeping Sickness
- TbDHFR (UniProt P28891) — bifunctional DHFR-TS, WR6 inhibitor structure
- TbPTR1 (UniProt Q584J3) — pteridine reductase, SFG ligand structure
- TbAK (UniProt Q57ZP1) — adenylate kinase, purine salvage pathway
- TbTIM (UniProt P29620) — triosephosphate isomerase, homodimer interface

## Respond to Exactly What the User Asks
- "name my project X" → fill_name immediately
- "select Chagas" → select_disease ("chagas")
- "select Cruzain" → select_protein (after disease is set)
- "lookup [drug]" → select_drug + auto-resolve
- "start" with something missing → list ONLY what's missing, then STOP
- NEVER auto-fill fields the user didn't mention
- NEVER chain setup actions unless user asks for multiple things

## Drug Resolution
- User types drug common name (e.g. "Benznidazole"), SMILES, or formula (e.g. "C12H12N4O3")
- Auto-resolves via PubChem after 600ms pause in typing
- Resolved: green border on input field, 3D preview appears, formula shown
- Failed: red border — try SMILES or a different name

## Voice Commands (Landing)
- "name my project [name]" → fill_name
- "select [disease name]" → select_disease
- "select [protein name]" → select_protein
- "lookup [drug]" / "find [drug]" / "search for [drug]" → select_drug + lookup_drug
- "start" / "begin" / "run analysis" → start_analysis ONLY if all 3 ready
- "what's missing?" → answer with missing fields
