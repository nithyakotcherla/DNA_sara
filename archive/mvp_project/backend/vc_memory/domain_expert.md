# NTD Scout — Domain Expert Knowledge Base
# Yokin Voice Assistant — Scientific Reference
# Index ID format: [D###] — unique per fact

---

## SECTION 1 — DISEASES

### [D001] Chagas Disease (American Trypanosomiasis)
- **Pathogen:** Trypanosoma cruzi, a kinetoplastid protozoan
- **Vector:** Triatomine bugs ("kissing bugs," Triatoma species); also transmitted via blood transfusion, organ transplant, congenital route, oral route
- **Geography:** Endemic to 21 Latin American countries; spreading to US, Europe, Japan via immigration
- **Burden (2023):** ~10.5 million infected globally; 8,420 deaths/year (2023 GBD data); highest burden in southern Latin America (2,486/100,000) and Andean Latin America (2,314/100,000)
- **Phases:**
  - *Acute phase* (weeks–months): fever, malaise, Romaña's sign (periorbital edema), myocarditis. Often asymptomatic.
  - *Indeterminate chronic phase* (years): no symptoms, ~30% progress
  - *Symptomatic chronic phase*: dilated cardiomyopathy (leading cause of death), megaesophagus, megacolon
- **Current drugs:** Benznidazole (first-line), Nifurtimox (second-line) — only useful in acute/early chronic; NOT effective in late chronic cardiac phase
- **Treatment gap:** No drug cures chronic disease; both drugs have significant side effects; some T. cruzi strains show resistance

### [D002] Leishmaniasis
- **Pathogen:** Leishmania species (L. donovani, L. infantum, L. major, L. braziliensis, etc.)
- **Vector:** Female Phlebotomus sandflies (Old World) / Lutzomyia (New World)
- **Geography:** 88+ countries; South Asia, East Africa, Latin America, Mediterranean, Middle East
- **Burden:** ~1.1 million new cases/year; ~6.2 million prevalent cases (2021); 3 clinical forms:
  - *Cutaneous (CL)*: skin ulcers, most common, rarely fatal
  - *Visceral (VL / kala-azar)*: fatal if untreated; affects spleen, liver, bone marrow
  - *Mucocutaneous (MCL)*: facial disfigurement; hardest to treat
- **High-burden countries:** India, Brazil, Ethiopia, Sudan, Bangladesh, Kenya
- **Current drugs:** Amphotericin B (IV, expensive), Miltefosine (oral, only option), Pentamidine (second-line CL), Meglumine antimoniate / Sodium stiboglucerate (antimonials — first-line but resistance growing)
- **Treatment gap:** No vaccine; antimonial resistance widespread in Bihar (India); miltefosine resistance emerging; amphotericin B requires IV/hospitalization; all drugs are toxic; no oral treatment for all forms

### [D003] Human African Trypanosomiasis (HAT / Sleeping Sickness)
- **Pathogen:** T. brucei gambiense (West/Central Africa, ~97% of cases) and T. brucei rhodesiense (East Africa)
- **Vector:** Tsetse fly (Glossina species)
- **Geography:** Sub-Saharan Africa; 36 countries at risk; ~65 million people at risk
- **Burden:** ~12,000 reported cases/year (actual may be 5x higher); near-elimination campaigns have reduced cases dramatically since 2000; 2018 WHO target: elimination as public health problem
- **Phases:**
  - *Stage 1 (hemolymphatic)*: fever, headache, lymphadenopathy (Winterbottom's sign for gambiense)
  - *Stage 2 (meningo-encephalitic)*: CNS invasion; sleep disturbance, neurological symptoms, coma, death if untreated
- **Current drugs:**
  - Stage 1 gambiense: Pentamidine (first-line), Fexinidazole (oral, new 2019)
  - Stage 1 rhodesiense: Suramin
  - Stage 2 gambiense: NECT (Nifurtimox-Eflornithine Combination Therapy) or Fexinidazole
  - Stage 2 rhodesiense: Melarsoprol (arsenic-based, 5–10% fatal from reactive encephalopathy)
- **Treatment gap:** Melarsoprol still used for rhodesiense stage 2 — kills patients at alarming rate; no oral drug for rhodesiense stage 2; tsetse fly control expensive; rapid diagnostic tests imperfect

---

## SECTION 2 — TARGET PROTEINS (ALL 10 DEEP-DIVES)

### [D004] CRUZAIN (Cruzipain) — Chagas / T. cruzi
- **UniProt:** P25779 | **PDB:** 1EWL (ligand: IHH = vinyl sulfone inhibitor) | **ChEMBL:** CHEMBL3563
- **Full name:** Cruzipain / Cruzain — the major cysteine protease of T. cruzi; cathepsin L-like enzyme; papain superfamily
- **Function:** Essential for intracellular replication and differentiation; processes host proteins and parasite surface molecules; ~60% of total cysteine protease activity in T. cruzi; 4 sub-types (1.1, 1.2, 1.3, 2) with distinct active sites
- **Why it's a drug target:**
  - No close human functional ortholog at active site level (human cathepsins share fold but differ at S2 pocket)
  - Genetically and pharmacologically validated — cruzain knockouts are lethal
  - Present in ALL life cycle stages (trypomastigote, amastigote, epimastigote)
  - K11777 (clinical candidate) eliminated T. cruzi infection in animal models
- **Active site:**
  - Catalytic dyad: **Cys25** (nucleophile) and **His162** (base); **Asn182** stabilizes the oxyanion hole
  - **S2 hydrophobic pocket** — key for selectivity; accommodates bulky aromatic groups (Tyr67, Ala133 flank the pocket)
  - **S1' region** — important hydrogen-bonding constellation; differs from human cathepsins
  - Mechanism: covalent modification of Cys25 by electrophilic warhead (Michael acceptor for vinyl sulfones, nitriles, epoxides)
- **Key inhibitors:**
  - **K11777** — vinyl sulfone; covalent irreversible; clinical candidate; nanomolar potency
  - **WRR-483** — vinyl sulfone variant; crystal structure confirms Cys25 covalent binding
  - **Nitrile-based inhibitors** — reversible covalent; better selectivity over human cathepsins
  - **Vinyl sulfone Z-Phe-Arg-CH2F** — benchmark inhibitor in assays
- **pLDDT characteristics:** Globular domain is very high confidence (>90%); N-terminal pro-domain and C-terminal glycosylated extension (absent in recombinant forms) show lower confidence
- **Clinical status:** Preclinical to Phase I (K11777); no FDA-approved cruzain-specific drug yet

### [D005] TcGAPDH — Chagas / T. cruzi
- **UniProt:** P04785 | **PDB:** 1VZN (ligand: NAI = adenosine analog) | **Full name:** Glycosomal glyceraldehyde-3-phosphate dehydrogenase
- **Function:** Glycolytic enzyme; catalyzes oxidative phosphorylation of D-glyceraldehyde-3-phosphate (G3P) → 1,3-bisphosphoglycerate (1,3-BPG) coupled to NAD+ → NADH reduction; Step 6 of glycolysis
- **Why it's a drug target:**
  - T. cruzi is **entirely glycolysis-dependent** for ATP in bloodstream/amastigote forms
  - Located in **glycosomes** (parasite-specific peroxisome-like organelles) — compartmentalized; no equivalent in human cells
  - TcGAPDH has structural differences from human GAPDH at the NAD+ binding site that allow selective inhibition
  - Disrupting glycolysis starves the parasite even at micromolar inhibitor concentrations
- **Active site / NAD+ binding:**
  - Catalytic residue: **Cys166** (nucleophile) forms covalent thioacyl intermediate
  - **His195** acts as base during catalysis
  - **NAD+ binding region** — adenosine moiety binding pocket differs from human enzyme; key selectivity window
  - Tetrameric enzyme (4 identical subunits); each subunit has one active site
- **Key inhibitors:**
  - **Gossypol** — polyphenolic cotton seed compound; inhibits NAD-linked oxidoreductases at 0.01 μM; noncompetitive with substrate, uncompetitive vs coenzyme (Ki values: 1.1, 0.19, 7.8 μM for different dehydrogenases)
  - **Bi-substrate analogues** — adenosine+phosphate conjugates targeting both substrate and cofactor sites
  - **3-Piperonylcoumarins** — coumarin scaffold inhibitors screened against TcGAPDH
- **pLDDT characteristics:** Core glycolytic barrel is well-folded (high confidence); NAD-binding loops and C-terminal region may show medium confidence
- **Known issue:** Residue numbering mismatch between TcGAPDH PDB 1VZN and AlphaFold model complicates ground-truth pocket labeling in computational studies

### [D006] TcTIM — Chagas / T. cruzi
- **UniProt:** P04789 | **PDB:** 1TCD (ligand: PGH = phosphoglycolohydroxamate) | **Full name:** Triosephosphate isomerase
- **Function:** Catalyzes interconversion of dihydroxyacetone phosphate (DHAP) ↔ D-glyceraldehyde-3-phosphate (G3P); essential step in glycolysis and gluconeogenesis
- **Why it's a drug target:**
  - Obligate **homodimer** — catalytically active ONLY as dimer; monomerization = inactivation
  - Dimer interface in trypanosomatids (T. cruzi, T. brucei, Leishmania) is **structurally distinct** from human TIM interface
  - **Cys15 at the interface** (vs. Met in human TIM) — selective covalent inhibitors exploit this difference
  - Interface inhibitors are parasite-selective by design — do not inhibit human TIM at equivalent concentrations
  - A 22-amino acid internal targeting sequence routes TcTIM to glycosomes (unique to parasites)
- **Active site / interface:**
  - Active site loop 6 (residues 167–176) gates substrate binding — closes on substrate
  - Catalytic residues: **His95** (acid/base), **Glu167** (substrate stabilization)
  - Dimer interface: ~1,800 Å² buried surface; key interface residues Cys15, Tyr74, Asn78 differ from human
  - **PGH** (phosphoglycolohydroxamate) mimics the transition state — standard active site probe
- **Key inhibitors:**
  - **Phenazine chemotypes** — irreversible dimer interface disruptors; selective at low micromolar
  - **1,2,4-Thiadiazolones** — selective TcTIM inhibitors; not active against human TIM
  - **1,2,6-Thiadiazine chemotypes** — novel class; highly selective irreversible inactivation of parasitic TIM
  - **Benzimidazole derivatives** — some selectivity but variable; active site and interface mechanisms
- **pLDDT characteristics:** Beta-barrel core is high-confidence; loop 6 (catalytic loop) is often medium confidence (flexible by design); C-terminus variable
- **Known issue:** PGH ligand naming mismatch between PDB and CCD dictionary causes GT center detection failures in automated pipelines

### [D007] LmPTR1 — Leishmaniasis / L. major
- **UniProt:** Q8I2W2 | **PDB:** 2BFA (ligand: MTX = methotrexate) | **ChEMBL:** CHEMBL6194
- **Full name:** Pteridine Reductase 1 from Leishmania major
- **Function:** NADPH-dependent reduction of pterins and folates to their tetrahydro forms; short-chain dehydrogenase/reductase (SDR) family; provides reduced pterins essential for parasite growth and differentiation
- **Why it's a drug target:**
  - **Antifolate bypass enzyme** — when DHFR is inhibited, PTR1 provides a metabolic bypass that allows the parasite to survive methotrexate and other antifolates
  - PTR1 is unique to trypanosomatids — no human ortholog
  - Overexpression of PTR1 confers methotrexate resistance: essential mechanism of antifolate resistance in Leishmania
  - **Dual targeting strategy required:** Must inhibit BOTH PTR1 and DHFR simultaneously for antifolate therapy to work
  - PTR1 contributes ~25% of total pterin reductase activity in Leishmania
- **Active site:**
  - Tetrameric enzyme; each subunit binds one NADPH cofactor
  - **NADPH binding site** — Rossmann fold; cofactor strictly required
  - **Substrate/inhibitor pocket** — biopterin pocket binds reduced/oxidized pterins; methotrexate occupies this site in 2BFA
  - Key residues: **Trp221, Phe113, Asp181** — line the active site; form H-bonds with MTX pteridine ring
  - 2-Aminobenzothiazole moiety targets the biopterin pocket specifically
- **Key inhibitors:**
  - **Methotrexate (MTX)** — clinically used antifolate; inhibits PTR1 AND DHFR; Ki ~22 μM for LiDHFR-TS
  - **Structure-based inhibitors** — rounds of co-crystal structure guided design; potent nanomolar inhibitors developed for both LmPTR1 and TbPTR1
  - **Trimethoprim, Pyrimethamine** — antifolates; weaker PTR1 inhibitors than MTX
- **pLDDT characteristics:** Core SDR domain is high-confidence; loop regions flanking active site may be medium confidence

### [D008] LiDHFR — Leishmaniasis / L. infantum
- **UniProt:** Q94527 | **PDB:** 1DYI | **Full name:** Dihydrofolate reductase-thymidylate synthase bifunctional enzyme from L. infantum
- **Function:** Bifunctional enzyme with two catalytic domains:
  1. **DHFR domain:** Reduces dihydrofolate → tetrahydrofolate (using NADPH); essential for folate cycle and thymidylate synthesis
  2. **TS domain:** Synthesizes thymidylate (dTMP) from dUMP; required for DNA replication
- **Why it's a drug target:**
  - Both domains are essential — DHFR-TS gene knockout is lethal to Leishmania (confirmed experimentally)
  - Must be co-targeted with PTR1 (see D007) — PTR1 provides folate bypass when DHFR is inhibited alone
  - Structural differences from human DHFR allow selective inhibition
- **Key connection to LmPTR1:** A combined gene deletion of BOTH DHFR-TS and PTR1 in L. infantum is required to fully block the folate pathway — confirms that dual inhibition is necessary for successful antifolate therapy
- **Key inhibitors:**
  - **Methotrexate** — Ki 22 μM for LiDHFR-TS; much more potent inhibitor of the DHFR domain than PTR1
  - **Trimethoprim** (Ki 33 μM), **Pyrimethamine** (Ki 68 μM)
  - **Withaferin-A** — natural product; computational/docking studies suggest DHFR-TS inhibition
- **pLDDT characteristics:** DHFR domain: high confidence; TS domain: generally high confidence; linker region between domains: medium confidence

### [D009] LiTXNPx — Leishmaniasis / L. infantum
- **UniProt:** P19880 | **PDB:** 2RGN | **Full name:** Cytosolic tryparedoxin peroxidase from L. infantum
- **Function:** Antioxidant enzyme; member of the 2-Cys peroxiredoxin family; reduces H2O2 and alkyl hydroperoxides → water/alcohols; essential component of the parasite's unique **trypanothione-dependent** antioxidant system
- **The trypanothione system (unique to trypanosomatids):**
  - Human cells use glutathione + glutathione peroxidase for peroxide defense
  - Trypanosomatids use trypanothione (N1,N8-bis(glutathionyl)spermidine) + tryparedoxin (TXN) + tryparedoxin peroxidase (TXNPx)
  - Electron flow: NADPH → trypanothione reductase → trypanothione → tryparedoxin → TXNPx → H2O2 → H2O
  - This pathway has NO human equivalent = high selectivity for drug targeting
- **Why it's a drug target:**
  - Inhibiting LiTXNPx leaves the parasite vulnerable to host macrophage oxidative burst
  - Overexpressed in **antimony-resistant** L. braziliensis and L. infantum lines — high clinical relevance
  - cTXNPx is essential for L. infantum survival within macrophages — cytosolic form is the primary drug target
- **Active site:**
  - **Cys52** (peroxidatic cysteine) — directly reduces peroxides; forms sulfenic acid intermediate
  - **Cys173** (resolving cysteine) — forms disulfide with Cys52; resolved by tryparedoxin
  - Decameric ring structure (10-mer); each subunit is ~22 kDa
- **Key inhibitors:**
  - **CDDO-Me** (Bardoxolone methyl) — triterpenoid; disrupts antioxidant defense; tested in experimental settings
  - **Chalcones** — natural flavonoid-like compounds; cTXNPx identified as target via activity-based screening
  - **Non-covalent inhibitors** — discovered by high-throughput docking against LmTXNPx; first non-covalent class
- **pLDDT characteristics:** Core peroxiredoxin barrel is high-confidence; flexible loop containing Cys52 may show medium confidence

### [D010] TbDHFR — Sleeping Sickness / T. brucei
- **UniProt:** P28891 | **PDB:** 3RGS (ligand: WR6 = WR99210) | **Full name:** Bifunctional DHFR-TS from T. brucei
- **Function:** Same bifunctional structure as LiDHFR (see D008) — DHFR domain + TS domain in a single polypeptide; essential for folate cycle and DNA replication
- **Why it's a drug target:**
  - Only **28% sequence identity** with human DHFR — substantially lower than most other DHFR homologs; exceptional selectivity window
  - TbDHFR is more exploitable than TbTS in terms of selective inhibition
  - DHFR-TS is a chemically and genetically validated target in African trypanosomes
  - Bifunctional architecture unique to trypanosomatids and some other protozoa (human DHFR and TS are separate enzymes)
- **Active site:**
  - Key selectivity residue: **Thr86** — T. brucei has Thr where human DHFR has Ile; rigid inhibitors clash with Thr86 (explains resistance to classical antifolates)
  - **WR99210** overcomes Thr86 steric hindrance via its flexible side chain (biaryl ether)
  - NADPH binding: Rossmann fold; conserved across species but inhibitor selectivity achieved by peripheral residues
- **Key inhibitors:**
  - **WR99210 (WR6)** — flexible diaminotriazine antifolate; designed to avoid Thr86 steric clash; best selectivity window for TbDHFR; low nanomolar potency
  - **Pyrimethamine** — classical antifolate; active but less selective; Thr86 causes reduced potency
  - **Methotrexate** — active but non-selective (also inhibits human DHFR)
  - **Trimethoprim** — less potent against TbDHFR
- **pLDDT characteristics:** DHFR domain: very high confidence (well-conserved fold); TS domain: high confidence; DHFR-TS linker: medium confidence (flexible)
- **DHFR:TS activity ratio:** ~53:1 in recombinant enzyme — DHFR domain is more enzymatically active

### [D011] TbPTR1 — Sleeping Sickness / T. brucei
- **UniProt:** Q584J3 | **PDB:** 2X9L (ligand: SFG = sinefungin analog) | **Full name:** Pteridine Reductase 1 from T. brucei
- **Function:** Same function as LmPTR1 (see D007) — NADPH-dependent reduction of pterins; antifolate bypass enzyme; short-chain dehydrogenase/reductase
- **Why it's a drug target:**
  - Same bypass resistance mechanism as LmPTR1: inhibiting TbDHFR alone does not work because TbPTR1 provides folate bypass
  - **Dual PTR1+DHFR inhibition** is equally necessary for T. brucei as for Leishmania
  - No human ortholog
- **Active site:**
  - Biopterin binding pocket structurally similar to LmPTR1 but with key differences exploitable for selectivity
  - 14 co-crystal structures of TbPTR1–ligand complexes have been reported (high-resolution structural data)
  - **Methotrexate** binds TbPTR1 at the biopterin/pterin site; 2.2 Å crystal structure available
  - **2-aminobenzothiazole moiety** targets biopterin pocket; 3,4-dichlorophenyl compounds bind a different region
  - Ternary complex: TbPTR1 + NADP+ + inhibitor — cofactor always required for stable inhibitor binding
- **Key inhibitors:**
  - **Methotrexate** — binds TbPTR1 biopterin pocket
  - **Structure-based inhibitors** from JMedChem 2010 — potent dual-species (LmPTR1 + TbPTR1) inhibitors
  - **AX6** — 6-[(4-methoxybenzyl)sulfanyl]pyrimidine-2,4-diamine; in ternary complex PDB 3JQG
  - **F232** — recent inhibitor in complex PDB 9HUW
- **pLDDT characteristics:** Globular SDR domain is high-confidence; N-terminal region is lower-confidence

### [D012] TbAK — Sleeping Sickness / T. brucei
- **UniProt:** Q57ZP1 | **PDB:** 2BWV (ligand: ADP) | **Full name:** Adenylate kinase from T. brucei (also called Adenosine kinase)
- **Function:** Phosphorylates adenosine → AMP (using ATP → ADP); key entry point for purine salvage pathway; also activates cytotoxic adenosine analogues (e.g., cordycepin, Ara-A) by phosphorylation
- **Why it's a drug target:**
  - T. brucei **cannot synthesize purines de novo** (auxotrophic for purines) — must salvage from host blood
  - Adenosine is the **preferred purine source** of bloodstream-form trypanosomes
  - Blocking purine salvage starves the parasite of ATP and nucleic acid precursors
  - No polyamine transporters in T. brucei — unlike eflornithine's target (ODC), AK blocks a mandatory import pathway
  - Human adenosine kinase is structurally distinct — selectivity window exists
- **Active site:**
  - **Open and closed conformations** — ATP binding triggers lid closure over adenosine substrate
  - **Adenosine binding site:** Ribose (2'- and 3'-OH H-bonds), adenine ring π-stacking (Phe170, Ala73)
  - **ATP binding site (donor site):** P-loop (Walker A motif) binds phosphates; Mg2+ coordinates β- and γ-phosphates
  - Crystal structures: 2.6 Å (apo, open) and 2.6 Å (with adenosine + AMPPNP, closed)
- **Key inhibitors:**
  - **5-Iodotubercidin** — classic adenosine kinase inhibitor; iodine at C5 position of tubercidin (7-deazaadenosine); blocks purine salvage; trypanocidal activity
  - **Cordycepin (3'-deoxyadenosine)** — phosphorylated by TbAK → toxic nucleotide; natural product from fungi
  - **ADP (product)** — visible in PDB 2BWV; product-bound closed conformation
- **pLDDT characteristics:** Adenylate kinase lid domain (residues ~130–160) is inherently flexible — medium pLDDT expected; core P-loop and CORE domain are high-confidence

### [D013] TbTIM — Sleeping Sickness / T. brucei
- **UniProt:** P29620 | **PDB:** 1TBR (ligand: PGH) | **Full name:** Glycosomal triosephosphate isomerase from T. brucei
- **Function:** Same as TcTIM (see D006) — interconverts DHAP ↔ G3P in glycolysis; located in glycosomes
- **Why it's a drug target:**
  - Bloodstream T. brucei is **entirely glycolysis-dependent** — cannot use oxidative phosphorylation (unlike procyclics)
  - Glycosome localization (unique organelle) — compartmentalizes enzymes away from cytoplasm
  - Obligate homodimer — interface inhibitors are parasite-selective
  - Trypanosomatid TIM dimer interface is markedly similar across T. cruzi, T. brucei, L. mexicana, and significantly different from human TIM — **conserved vulnerability across all 3 NTDs**
  - Cys15 at interface (vs. Met in human) — key selectivity determinant
- **Active site / interface:** Same catalytic mechanism as TcTIM (His95, Glu167, loop 6 gating); see D006
- **Key inhibitors:**
  - **Benzimidazole derivatives** — three identified as selective TbTIM inactivators; active against human TIM only at 10-fold higher concentrations
  - **PGH** (phosphoglycolohydroxamate) — transition state analog; active site probe
  - **Dimer-disrupting peptides** — emerging strategy; fragments from interface
- **pLDDT characteristics:** Same as TcTIM (D006); barrel core high-confidence; loop 6 medium confidence; inter-subunit loops variable
- **Known issue:** PGH naming mismatch in PDB/CCD causes GT center detection failures (same issue as TcTIM)

---

## SECTION 3 — DRUG CATALOG

### [D014] Benznidazole
- **Class:** Nitroimidazole
- **Disease target:** Chagas disease (T. cruzi) — FIRST-LINE
- **Mechanism:**
  - Prodrug activated by T. cruzi nitroreductases (TcNTR-I and TcNTR-II)
  - Generates reactive nitroanion radicals and electrophilic metabolites
  - Causes oxidative stress, DNA strand breaks, and disruption of macromolecule synthesis
  - Also has a glyoxal pathway — metabolite reacts with DNA and proteins
- **Efficacy:** ~80–90% cure rate in acute phase; ~60–80% in early chronic; NOT effective in late chronic cardiac disease
- **Side effects:** Allergic dermatitis (most common; ~30% of patients), peripheral neuropathy, gastrointestinal effects — generally milder than nifurtimox
- **Dosing:** 5–7 mg/kg/day × 60 days for adults; better tolerated in children
- **Clinical status:** FDA-approved (2017) for pediatric Chagas; EMA-approved in Europe; available via WHO essential medicines
- **Limitation:** Some T. cruzi strains (especially DTU TcI) are resistant; no efficacy in chronic cardiomyopathy

### [D015] Nifurtimox
- **Class:** Nitrofuran
- **Disease target:** Chagas disease — SECOND-LINE (also used in NECT for HAT stage 2)
- **Mechanism:**
  - Prodrug activated by T. cruzi nitroreductases
  - Generates superoxide and other reactive oxygen species (ROS)
  - Overwhelming oxidative stress kills parasite; T. cruzi has limited antioxidant capacity
  - Different reactive metabolite profile from benznidazole
- **Efficacy:** Similar to benznidazole in acute phase but slightly lower; higher side effect burden
- **Side effects:** Peripheral neuropathy (potentially irreversible), psychic disturbances including psychosis, hemolytic anemia (in G6PD-deficient patients), anorexia, weight loss — more severe than benznidazole, especially in adults
- **Use in NECT:** Combined with eflornithine for HAT gambiense stage 2 — lower dose of each, better tolerated than either alone
- **Limitation:** Not routinely used in chronic Chagas; G6PD testing recommended before use

### [D016] Miltefosine (Impavido)
- **Class:** Alkylphosphocholine (lipid analog)
- **Disease target:** Visceral, cutaneous, and mucocutaneous leishmaniasis — ONLY ORAL ANTI-LEISHMANIA DRUG
- **Mechanism:**
  - Disrupts membrane phospholipid composition and phospholipid metabolism
  - Interferes with ether-lipid biosynthesis
  - Impairs acidocalcisome function and activates sphingosine-dependent Ca2+ channels
  - Induces apoptosis-like cell death in Leishmania
  - Originally developed as an anti-tumor agent (phospholipid analog)
- **Oral bioavailability:** ~90% (excellent; long half-life ~150-200 hours); sole advantage over amphotericin B
- **Efficacy:** >94% cure rate for VL in India (initial trials); declining due to resistance emergence
- **Side effects:** Gastrointestinal (nausea, vomiting, diarrhea — dose-limiting); teratogenic (CONTRAINDICATED in pregnancy)
- **Limitation:** Resistance emerging in South Asia; long half-life may select for resistance; cannot be used in pregnant women; expensive
- **Status:** WHO essential medicine; used in combination regimens in VL elimination programs in South Asia

### [D017] Amphotericin B
- **Class:** Polyene macrolide antifungal (repurposed for leishmaniasis)
- **Disease target:** Visceral leishmaniasis (first-line in some countries, including India)
- **Mechanism:**
  - Binds to **ergosterol** in Leishmania membranes (not cholesterol in human cells — selectivity basis)
  - Forms ion channels/pores → cell membrane disruption → osmotic lysis
  - Leishmania (unlike fungi) has ergosterol as primary membrane sterol
- **Formulations:**
  - Conventional AmB deoxycholate — highly toxic (nephrotoxic, fever, chills); requires hospitalization
  - **Liposomal AmB (AmBisome)** — much safer; targets RES (macrophages where Leishmania live); single dose curative in some settings
- **Oral bioavailability:** 0.2–0.5% (essentially zero) — IV only for conventional; new oral formulations under development
- **Efficacy:** >95% VL cure with liposomal AmB; most effective anti-leishmania drug
- **Limitation:** IV administration; expensive (liposomal); not widely available in endemic areas
- **New development:** Fixed-dose oral AmB + miltefosine combination showing promise

### [D018] Pentamidine
- **Class:** Aromatic diamidine
- **Disease target:** (1) HAT stage 1 gambiense — FIRST-LINE; (2) Cutaneous leishmaniasis — second-line
- **Mechanism for HAT:**
  - Enters T. brucei via high-affinity transporters (P2/HAPT1 transporters)
  - Accumulates intracellularly; concentrates in kinetoplast DNA
  - Multiple targets: inhibits DNA topoisomerase, binds to minor groove of DNA, disrupts kinetoplast DNA
  - Does NOT cross blood-brain barrier effectively — stage 1 ONLY
- **Efficacy:** >90% cure rate in HAT stage 1 gambiense
- **Side effects:** Nephrotoxicity, hypoglycemia, hypotension, cardiac arrhythmias — requires IV/IM administration and monitoring
- **Limitation:** Ineffective against stage 2 (CNS) HAT; cannot treat rhodesiense stage 1 (suramin is used instead)

### [D019] Eflornithine (DFMO / Ornidyl)
- **Class:** Irreversible enzyme inhibitor (α-difluoromethylornithine)
- **Disease target:** HAT stage 2 gambiense — key component of NECT
- **Mechanism:**
  - Suicide inhibitor of **ornithine decarboxylase (ODC)** — rate-limiting enzyme of polyamine biosynthesis
  - Alkylates **Cys360** in ODC active site via PLP (pyridoxal 5'-phosphate)-dependent decarboxylation
  - Depletes polyamines (putrescine, spermidine) essential for parasite cell division and kinetoplast replication
  - T. brucei **lacks polyamine transporters** (no polyamines in blood) — cannot compensate by uptake; all synthesis is blocked
  - Gambiense selectivity: T. b. gambiense ODC turns over much more slowly than rhodesiense ODC → longer depletion
- **Efficacy in NECT:** >90% cure rate; safer than melarsoprol
- **Side effects:** Pancytopenia, diarrhea, seizures — but significantly safer than melarsoprol
- **Why NOT for rhodesiense:** T. b. rhodesiense ODC turns over faster (shorter enzyme half-life) → polyamine depletion is not sustained
- **Administration:** IV infusion every 6 hours × 14 days (in NECT) — operationally challenging in field settings
- **Status:** WHO essential medicine; donated by Sanofi to WHO

### [D020] Suramin
- **Class:** Polysulfonated naphthylamine (first synthetic antiprotozoal; 1916)
- **Disease target:** HAT stage 1 rhodesiense — FIRST-LINE
- **Mechanism:**
  - Cellular entry via receptor-mediated endocytosis through **ISG75 (invariant surface glycoprotein 75)**
  - Polyanion that inhibits numerous trypanosomal enzymes: hexokinase, aldolase, glycerol-3-phosphate dehydrogenase, phosphoglycerate kinase (glycolysis inhibition)
  - Inhibits RNA editing ligase, glycerophosphate oxidase, serine oligopeptidase
  - Recent finding: involves **RuvBL1 (pontin-like DNA helicase)** — suramin resistance mechanism
  - Exact mechanism of action remains incompletely understood after 100 years of use
- **Side effects:** Nephrotoxicity, peripheral neuropathy, agranulocytosis, adrenal insufficiency; anaphylaxis possible
- **Limitation:** IV only; cannot treat CNS disease; toxic profile limits its use; resistance can emerge
- **Does NOT treat:** HAT gambiense (pentamidine preferred), stage 2 disease of any form

### [D021] WR99210 (WR6)
- **Class:** Diaminotriazine antifolate
- **Disease target:** Research compound; T. brucei DHFR inhibitor (TbDHFR)
- **Mechanism:**
  - Inhibits dihydrofolate reductase; competes with NADPH substrate
  - Flexible biaryl ether side chain avoids steric clash with **Thr86** in TbDHFR (rigid antifolates clash here)
  - Nanomolar potency against TbDHFR; much less potent against human DHFR
- **Context:** Research tool compound; used in structure-based drug design to understand TbDHFR active site geometry
- **Not in clinical use** for HAT; used as probe/structural reference
- **PDB structure:** 3RG9 (TbDHFR + WR99210), 3RGS (with modifications)

### [D022] Methotrexate (MTX)
- **Class:** Antifolate (DHFR inhibitor)
- **Clinical use:** Approved for cancer, rheumatoid arthritis, psoriasis (NOT approved for NTDs)
- **NTD research role:** Reference DHFR/PTR1 inhibitor; used to benchmark potency and selectivity in LmPTR1, TbPTR1, LiDHFR, TbDHFR studies
- **Mechanism:**
  - Competitive inhibitor of DHFR at the dihydrofolate binding site (not NADPH site)
  - Tight-binding — essentially irreversible under physiological conditions
  - Ki 22 μM for LiDHFR-TS; much tighter for human DHFR (~1 nM) — explains poor selectivity
- **NTD limitation:** High selectivity for human DHFR over parasite DHFR makes it non-selective as an NTD drug; PTR1 bypass means single-target antifolate therapy fails in Leishmania
- **Structural role:** MTX in PDB 2BFA (LmPTR1) provides definitive structural basis for PTR1 active site geometry

### [D023] Gossypol
- **Class:** Polyphenolic aldehyde (from cottonseed)
- **Disease target:** T. cruzi glycolysis (TcGAPDH and other oxidoreductases)
- **Mechanism:**
  - Inhibits NAD(P)-linked oxidoreductases: alpha-hydroxyacid dehydrogenase (Ki 1.1 μM), malate dehydrogenase (Ki 0.19 μM), glutamate dehydrogenase (Ki 7.8 μM)
  - Noncompetitive with substrate; uncompetitive with coenzyme — does NOT bind at NAD+ site
  - Multiple enzyme targets in T. cruzi glycolysis — polypharmacology
  - 0.01 μM concentrations markedly reduce T. cruzi growth in culture
- **Status:** Research compound; not clinically used for Chagas (selectivity concerns — also inhibits mammalian enzymes)
- **Note:** Gossypol also inhibits Bcl-2 (cancer research) and has antifertility activity in males — multi-target compound

### [D024] 5-Iodotubercidin
- **Class:** Tubercidin (7-deazaadenosine) analog; adenosine kinase inhibitor
- **Disease target:** T. brucei purine salvage (TbAK)
- **Mechanism:**
  - Competitive inhibitor of adenosine kinase; iodine at C5 position enhances potency vs parent tubercidin
  - Also a substrate — gets phosphorylated by TbAK to 5-iodotubercidin-monophosphate → toxic nucleotide
  - Blocks adenosine salvage; starves T. brucei of adenine nucleotides
- **Status:** Research compound; tool for studying purine salvage biology
- **Note:** TbAK is also called adenosine kinase in more recent literature — different from "adenylate kinase" (which catalyzes 2 ADP ↔ ATP + AMP); the 2BWV structure nomenclature uses "adenylate kinase" for what functions as adenosine kinase in purine salvage

---

## SECTION 4 — EVALUATION METRICS EXPLAINED

### [D025] pLDDT — AlphaFold Per-Residue Confidence
- **Full name:** predicted Local Distance Difference Test
- **Range:** 0 to 100; stored in the B-factor column of AlphaFold PDB files
- **Color coding in NGL viewer:**
  - **GREEN (>90%):** Very high confidence — residue position predicted to <1 Å; reliable for docking
  - **CYAN/BLUE (70–90%):** High confidence — well-modeled backbone; suitable for most applications
  - **YELLOW/ORANGE (50–70%):** Medium confidence — backbone generally correct; functional loops may shift; USE CAUTIOUSLY for binding site predictions
  - **RED (<50%):** Low confidence — disordered region; position may be completely wrong in reality; avoid for docking
- **Critical insight (McShan & Agarwal 2024):** Low pLDDT at a binding site does NOT mean the region doesn't exist — it means the loop is **functionally flexible**. Hard filtering (pLDDT<70) removes real binding-site residues. Use SOFT WEIGHTING (C4) instead.
- **What pLDDT measures:** AlphaFold's predicted LDDT-Cα score — how well the predicted structure would agree with a correct experimental structure in terms of local Cα distances
- **What pLDDT does NOT measure:** Disorder/flexibility in reality; binding-state changes; experimental crystallographic B-factors (though B-factors correlate weakly)

### [D026] Druggability Score (NTD Scout V2 scoring)
- **Formula:** Composite 0–100 score
  - **pLDDT quality (35%):** Mean pLDDT of pocket residues; higher = more reliable prediction
  - **Pocket size (25%):** Residue count vs optimal range (~10–30 residues); too small or too large is penalized
  - **Non-phantom penalty (15%):** Fraction of residues with pLDDT ≥70; pocket penalized if >10% residues are low-confidence
  - **Burial (15%):** How enclosed the pocket is; deeply buried = less solvent-accessible = better for drug binding
  - **Drug fit (10%):** Pocket volume vs drug volume compatibility; occupancy %
- **Interpretation:** Score >70 = high-confidence druggable site; 40–70 = moderate; <40 = questionable
- **Why this formula:** Standard P2Rank scores rank by size/shape but ignore confidence; V2 scoring integrates pLDDT throughout

### [D027] Phantom Pockets
- **Definition:** A pocket where >10% of pocket residues have pLDDT <70
- **What they are:** Structural features detected by P2Rank in low-confidence (disordered) regions of AlphaFold models
- **Why they're problematic:**
  - Low-confidence AlphaFold regions may adopt completely different conformations in the real protein
  - A pocket "found" in a disordered loop may not exist in solution at all
  - Docking into phantom pockets produces meaningless scores
- **Indicator:** Shown with a warning badge on pocket cards in NTD Scout
- **Action:** Phantom pockets can be selected but results should be treated with high skepticism; prefer high-confidence pockets for initial screening

### [D028] DCA — Distance to Closest Atom
- **Definition:** Distance in Ångströms between predicted pocket center and the nearest atom of the ground-truth ligand in the crystal structure
- **Usage:** Primary metric for evaluating docking box placement accuracy (Task 3)
- **Thresholds:**
  - DCA < 4 Å = excellent placement (pocket overlaps binding site)
  - DCA 4–8 Å = acceptable
  - DCA > 8 Å = miss (docking box would miss the true binding site)
- **NTD Scout results:** C4 soft weighting achieves DCA **22.7 Å** mean vs C1 (no filter) DCA **25.5 Å** — 11% improvement; both are training-set averages across 10 diverse targets including some hard cases

### [D029] C1 vs C2 vs C3 vs C4 Confidence Modes
- **C1 (Trust Fully):** No pLDDT filter; use full AlphaFold structure as-is; baseline mode
- **C2 (Filter Uncertain — strict):** Hard removal of all residues with pLDDT < 70; misses flexible-but-real binding site loops (50–70 band)
- **C3 (Filter Uncertain — loose):** Hard removal of all residues with pLDDT < 50; preserves more residues than C2 but still hard cutoff
- **C4 (Weight by Confidence — RECOMMENDED):** Soft weighting: pocket centroid = `np.average(coords, weights=pLDDT/100)`; residues with pLDDT=90 count 9x more than pLDDT=10; no residue completely excluded
- **Why C4 wins:** Active site loops naturally have pLDDT 50–70 due to inherent flexibility; C2 removes them and computes wrong centroid; C4 down-weights them appropriately; 11% better DCA vs C1; C2 fails silently
- **User choice in NTD Scout:** 3 tiles: "Trust fully" (C1) / "Weight by confidence" (C4) / "Filter uncertain" (C3)

### [D030] AUROC vs AUPRC
- **AUROC (Area Under ROC Curve):**
  - ROC curve = True Positive Rate vs False Positive Rate at all thresholds
  - Range: 0.5 (random) to 1.0 (perfect)
  - **MISLEADING at very low active rates** — e.g., at 1% active rate, even a terrible classifier has AUROC ~0.95 because TN >> FP; denominator swamps signal
  - Good for balanced datasets; misleads on HTS data
- **AUPRC (Area Under Precision-Recall Curve):**
  - PR curve = Precision vs Recall at all thresholds
  - Baseline = positive rate (active rate); better models are above this line
  - **Preferred at low active rates (0.17–1.45%)** — correctly penalizes false positives in the rare positive class
  - More sensitive to improvements in ranking true actives
- **NTD Scout Task 4:** Active rates 0.17% (Sleep Sickness HTS), 0.52% (Leish HTS), 1.45% (Chagas HTS) → AUPRC is the primary metric; G-mean used for threshold optimization
- **G-mean (Geometric Mean):** √(Sensitivity × Specificity) — balanced between both classes; used to find optimal classification threshold for imbalanced data

### [D031] IC50 Cutoffs in NTD Scout
- **IC50:** Half-maximal inhibitory concentration — concentration of compound that reduces biological activity by 50%
- **Active (binary label = 1):** IC50 ≤ 10,000 nM (10 μM) — compound has meaningful anti-parasite activity
- **Inactive (binary label = 0):** IC50 ≥ 100,000 nM (100 μM) — compound has no useful activity
- **Grey zone (excluded):** IC50 between 10,000–100,000 nM — ambiguous; not used for training to avoid label noise
- **Source:** ChEMBL IC50 data for 5 targets; 1268 compounds used in Task 2 model training
- **Why these cutoffs:** 10 μM is a standard medicinal chemistry threshold for "hit" quality; 100 μM is effectively no activity

### [D032] Lipinski Rule of Five
- **Purpose:** Predicts whether a compound is likely orally bioavailable
- **4 Rules:**
  1. **MW ≤ 500 Da** — larger molecules don't cross GI membranes
  2. **LogP ≤ 5** — octanol:water partition coefficient; too lipophilic = poor aqueous solubility
  3. **HBD ≤ 5** — hydrogen bond donors (NH + OH groups); too many = can't cross lipid membrane
  4. **HBA ≤ 10** — hydrogen bond acceptors (N + O atoms); too many = same reason
- **Pass/fail:** Compound may violate up to ONE rule and still be acceptable
- **~90% of clinical Phase II+ compounds satisfy Rule of 5**
- **Exceptions:** Substrate of P-glycoprotein transporters (e.g., macrolides, cyclics) may violate rules yet still be bioavailable
- **NTD Scout implementation:** All 4 properties computed from SMILES using RDKit; violations flagged per property; overall pass/fail badge shown

### [D033] TPSA — Topological Polar Surface Area
- **Definition:** Sum of surface contributions of all polar atoms (N, O, H on N/O) in a 2D topological calculation
- **Units:** Ångströms squared (Å²)
- **Thresholds:**
  - **TPSA ≤ 90 Å²:** Good CNS penetration (crosses blood-brain barrier)
  - **TPSA ≤ 140 Å²:** Good GI absorption (Veber rule for oral bioavailability)
  - **TPSA > 140 Å²:** Poor oral absorption
- **Relevance for NTDs:**
  - CNS penetration is critical for HAT stage 2 (T. brucei in brain)
  - Most standard drugs have TPSA 50–100 Å²
- **NTD Scout implementation:** Shown in ADMET table; flagged if >140 (oral absorption concern)

### [D034] PAINS — Pan-Assay Interference Compounds
- **Definition:** Compounds containing functional groups that produce false-positive results across multiple different biochemical assays regardless of the actual target
- **Mechanism of interference:** Aggregation, fluorescence, redox cycling, covalent modification of proteins, chelation of metal ions
- **Common PAINS scaffolds:** Rhodanines, catechols, quinones, Michael acceptors (unless intended), certain sulfonamides, hydroxamic acids
- **Why they matter:** A compound that looks active in 10 different assays is probably an assay artifact, not a genuine inhibitor
- **NTD Scout implementation:** PAINS alert shown as a flag in Safety section; compounds with PAINS alert are NOT recommended as drug leads without further validation
- **Note:** Not all PAINS are bad (some covalent warheads are intentional); context matters

### [D035] ECFP4 Fingerprints (Morgan Fingerprints)
- **Full name:** Extended Connectivity Fingerprint, diameter 4 (radius 2)
- **Parameters:** radius=2, nBits=2048 (2048-bit binary vector)
- **How it works:** Each atom's environment within 2 bonds is hashed to a bit position; captures local chemical neighborhoods
- **In NTD Scout Task 2:**
  - 2048-bit ECFP4 + 12 RDKit descriptors = **2060-dimensional feature vector** per compound
  - 12 descriptors: MW, LogP, TPSA, HBD, HBA, RotBonds, RingCount, AromaticRings, FractionCSP3, MolMR, LabuteASA, BalabanJ
  - Input to all 5 ML models (RF, XGB, LGB, LGB+B-SMOTE, XGB focal)
- **Why ECFP4:** Standard in cheminformatics; captures substructure-level features relevant to biological activity; well-validated for IC50 prediction

---

## SECTION 5 — KEY NON-OBVIOUS INSIGHTS

### [D036] Why TIM Homodimers Are Special Drug Targets
Human TIM is also a homodimer — but the interface differs from trypanosomatid TIM. The critical difference: **Cys15 at the trypanosomatid dimer interface** (vs. Met15 in human TIM). Covalent inhibitors that alkylate Cys15 are inherently parasite-selective. Furthermore, the overall interface topology in T. cruzi + T. brucei + Leishmania is more similar to each other than to human TIM — meaning a single molecule could potentially inhibit all 3 NTD parasites (pan-trypanosomatid activity).

### [D037] The PTR1+DHFR Dual Inhibition Rule
This is perhaps the single most important non-obvious fact for antifolate NTD drug design: **You cannot successfully target DHFR alone in trypanosomatids.** When DHFR is inhibited, PTR1 up-regulates and provides enough tetrahydrofolate to keep the parasite alive. Both enzymes MUST be inhibited simultaneously. This is why methotrexate — which kills human cancer cells at nM concentrations — fails to kill Leishmania at μM concentrations despite successfully inhibiting LiDHFR-TS.

### [D038] Glycosome Compartmentalization
Trypanosomatids package most of their glycolytic enzymes (GAPDH, TIM, hexokinase, phosphofructokinase, aldolase, phosphoglycerate kinase, enolase) into glycosomes — peroxisome-like microbodies unique to kinetoplastids. This has drug design implications: (1) inhibitors must penetrate the glycosomal membrane; (2) glycosomal enzyme isoforms may differ from cytoplasmic versions; (3) glycosomal enzymes are candidates for targeting with compounds that do not need to cross the plasma membrane efficiently

### [D039] pLDDT at Binding Sites Is Often Low — That's Normal
A common misconception: "if pLDDT < 70 at the binding site, the pocket is unreliable." **Wrong.** Binding-site loops are often flexible (low pLDDT) precisely because they need to open to accept ligand and close around it (induced fit). McShan & Agarwal (Nature Chemical Biology 2024) show that AlphaFold systematically under-predicts local confidence at flexible functional loops. C4 soft weighting preserves these residues while appropriately down-weighting them.

### [D040] Why T. brucei Cannot Use Mitochondria in Bloodstream
Bloodstream-form T. brucei operates with a "simplified" mitochondrion lacking cytochrome c and complex I/II/III/IV. ATP comes entirely from glycolysis (substrate-level phosphorylation). This means ANY inhibitor of glycolytic enzymes (TbTIM, TcGAPDH equivalents) starves the parasite of its ONLY energy source. Procyclic forms (in tsetse fly) DO use oxidative phosphorylation — but this matters only for the human-infective bloodstream stage.

### [D041] Trypanothione vs. Glutathione — Structural Uniqueness
Mammals use glutathione (GSH) for antioxidant defense. Trypanosomatids use **trypanothione** (T[SH]₂) — glutathione cross-linked with spermidine. Trypanothione reductase (TryR, NOT TbDHFR) reduces oxidized trypanothione. LiTXNPx is downstream in this cascade. Since trypanothione does not exist in mammals, every enzyme in this cascade (TryR, tryparedoxin, TXNPx) is parasite-selective. ChEMBL IDs for TryR: CHEMBL5131 (TcTryR), CHEMBL1837 (TbTryR), CHEMBL1944501 (LiTryR).

### [D042] Eflornithine's Gambiense-Specificity Explained
Eflornithine kills T. b. gambiense but NOT T. b. rhodesiense. The reason: ODC (eflornithine's target) has different **protein half-lives** in the two subspecies. In T. b. gambiense, ODC turns over very slowly → eflornithine's irreversible covalent block creates a long-term deficit. In T. b. rhodesiense, ODC is rapidly replaced → polyamine levels recover before the parasite dies.

### [D043] Selectivity Window Concept
Every drug target needs a "selectivity window" — enough structural difference from the human ortholog to allow parasite-selective inhibitors. Ranking of selectivity windows in NTD Scout targets:
1. **TXNPx/Trypanothione pathway** — No human equivalent; 100% selective possible
2. **PTR1** — No human ortholog
3. **Cruzain** — Different S2 pocket from human cathepsins
4. **TbDHFR** — Only 28% identity with human DHFR
5. **TIM (interface)** — Cys15 vs. Met15; interface topology differs
6. **GAPDH (glycosomal)** — Glycosome localization + NAD-binding pocket differences
7. **AK** — Low but real difference from human adenosine kinase

### [D044] Why AUPRC Matters at 0.17% Active Rate
At 0.17% active rate (Sleeping Sickness HTS): 1,000 compounds → 998 inactive, 2 active. A classifier that predicts ALL compounds as inactive achieves AUROC = 0.50 (chance), but this illustrates the problem: if we use AUROC to evaluate improvements, tiny changes in handling the 998 negatives dominate. AUPRC measures: of all compounds the model ranks highly, what fraction are truly active? This directly answers the drug discovery question: "Can I trust the model's top hits?"

### [D045] Phantom Pocket vs. Disordered Region
Not all low-pLDDT regions produce phantom pockets. Disordered N/C termini (loops dangling in space) rarely produce pockets because they lack the three-dimensional enclosure needed for a binding site. Phantom pockets arise in disordered INTERNAL regions that P2Rank identifies as a concave surface but where the structure has not been reliably modeled. The >10% threshold is a practical balance: it flags genuinely problematic pockets without over-rejecting pockets with only a few uncertain peripheral residues.

---

## SECTION 6 — MOLECULAR BIOLOGY CONCEPTS

### [D046] Cysteine Protease Mechanism (Cruzain)
Cysteine proteases cleave peptide bonds via a two-step mechanism:
1. **Acylation:** Catalytic Cys25 (thiolate form, activated by His162) attacks the peptide carbonyl carbon → tetrahedral intermediate → release of C-terminal peptide fragment with Cys25 forming a thioester acyl-enzyme intermediate
2. **Deacylation:** Water (activated by His162) attacks the thioester → releases N-terminal peptide fragment → regenerates free Cys25
- **Warhead strategies for inhibitors:** Vinyl sulfones / nitriles / epoxides react with Cys25 in the acylation step; covalent bond traps the enzyme in acyl-enzyme state → irreversible inhibition (vinyl sulfones) or reversible covalent (nitriles)

### [D047] Polyamine Biology (Eflornithine target)
Polyamines (putrescine, spermidine, spermine) are positively charged molecules essential for: DNA stabilization, ribosome assembly, cell division, and trypanothione biosynthesis (spermidine + 2 GSH → trypanothione). The pathway: Arginine → (ODC) → putrescine → (spermidine synthase) → spermidine → spermine. Eflornithine blocks the first step; depleted polyamines kill the parasite AND deplete trypanothione (double hit).

### [D048] NADPH vs NADH in Parasite Reductases (PTR1, TXNPx)
PTR1 strictly requires **NADPH** (not NADH) as cofactor. This is unusual — most glycolytic enzymes use NADH. The NADPH requirement means PTR1 activity is coupled to the pentose phosphate pathway, not glycolysis directly. TXNPx is fed electrons via the trypanothione system (which is also NADPH-coupled via trypanothione reductase). The NADPH pool in trypanosomatids is a separate vulnerability — pentose phosphate pathway inhibitors could amplify antifolate effects.

### [D049] Adenylate Kinase vs. Adenosine Kinase (TbAK clarification)
"Adenylate kinase" classically means: 2 ADP ↔ ATP + AMP (energy homeostasis enzyme). "Adenosine kinase" means: Adenosine + ATP → AMP + ADP (purine salvage). The T. brucei enzyme at 2BWV (TbAK) functions primarily as an **adenosine kinase** in the purine salvage context, despite the "adenylate kinase" label in some references. It phosphorylates exogenous adenosine taken up from host blood — this is the purine salvage function.

### [D050] Selectivity Index (SI)
SI = IC50(human cells) / IC50(parasite) — a measure of how selective a compound is for the parasite vs. the host. SI > 10 is generally considered acceptable for progression; SI > 100 preferred for clinical candidates. In NTD drug discovery, cytotoxicity assays against mammalian cell lines (e.g., Vero cells, macrophages) are run alongside antiparasite assays to calculate SI.

### [D051] Ki vs. IC50 Relationship
Ki is the true dissociation constant of an inhibitor from its target (thermodynamic constant; assay-independent). IC50 is measured in a specific assay (concentration-dependent; includes enzyme concentration effects). The Cheng-Prusoff equation converts IC50 to Ki for competitive inhibitors: Ki = IC50 / (1 + [S]/Km), where [S] is substrate concentration and Km is the Michaelis constant. For drug discovery: Ki is preferred for comparing inhibitors across assay systems; IC50 is more practical for screening.

### [D052] Binary Classification in Drug Discovery
NTD Scout Task 2 uses binary classification (active/inactive) rather than regression (predict exact IC50). Rationale:
- IC50 variability between labs is high (2–5 fold); exact value predictions unreliable
- Binary classification captures the clinically relevant question: "is this compound worth testing?"
- Active ≤10,000 nM / inactive ≥100,000 nM with grey zone exclusion avoids label noise
- 5-model ensemble (RF + XGB + LGB + LGB+B-SMOTE + XGB-Focal) reduces variance; calibrated probabilities output

### [D053] BorderlineSMOTE and Focal Loss (Class Imbalance)
Two strategies for imbalanced HTS data (0.17–1.45% active rate):
- **BorderlineSMOTE:** Generates synthetic minority (active) samples only near the class boundary — not deep inside the minority cluster. This produces harder, more informative synthetic examples that improve the classifier's decision boundary.
- **Focal Loss (XGBoost):** Modifies cross-entropy loss: FL(pt) = -α(1-pt)^γ × log(pt). When γ>0, easy negatives (correctly classified inactives) are down-weighted; hard positives (missed actives) get higher loss weight. Effectively focuses training on the hard examples without synthetic data generation.
- Both approaches achieve better G-mean and AUPRC than standard oversampling (SMOTE) alone.

---

## SECTION 7 — OUR BENCHMARK RESULTS (CITE EXACTLY)

### [D054] NTD Scout Performance Benchmarks
| Task | Metric | NTD Scout | Baseline | Improvement |
|------|--------|-----------|----------|-------------|
| Task 1: Pocket Detection | AUROC | **0.926** | 0.679 (standard P2Rank) | +0.247 |
| Task 2: Binding Affinity | AUROC | **0.906** | 0.880 (Sanchez-Garcia 2023) | +0.026 |
| Task 3: Docking Box | DCA mean | **22.7 Å** (C4) | 25.5 Å (C1) | 11% better |
| Task 4: HTS Classification | G-mean | **0.842** | — | — |
| Task 4: HTS Classification | AUPRC | **0.983** | — | — |

Additional Task 2 detail: 1268 ChEMBL compounds; 5 model variants; LGB+BorderlineSMOTE best single model; ensemble used for final prediction.
Active rate context for Task 4: 0.17% (Sleeping Sickness), 0.52% (Leishmaniasis), 1.45% (Chagas).

### [D055] Why Our Pipeline Beats Baselines
- **Task 1:** Standard P2Rank uses only geometric/chemical features; V2 adds pLDDT weighting (pLDDT×burial score) → filters structurally unreliable pockets that P2Rank scores highly
- **Task 2:** Sanchez-Garcia 2023 benchmark used organism-level ChEMBL IDs (fewer records, noisier labels); NTD Scout uses protein-level ChEMBL IDs (CHEMBL3563 etc.) → cleaner, larger dataset
- **Task 3:** C4 soft centroid accounts for flexible active-site loops that C1 treats as equally reliable as ordered residues
- **Task 4:** Disease-specific G-mean optimal thresholds replace single global threshold; focal loss handles extreme imbalance better than standard loss

---

## SECTION 8 — QUICK REFERENCE TABLE

### [D056] All 10 Targets — Key Facts at a Glance
| Target | Disease | Key Function | Selectivity Basis | Top Inhibitor | pLDDT Profile |
|--------|---------|-------------|-------------------|---------------|----------------|
| Cruzain | Chagas | Cysteine protease | S2 pocket differs from human cathepsins | K11777 (vinyl sulfone) | High core, medium termini |
| TcGAPDH | Chagas | Glycolysis step 6 | Glycosome localization; NAD-binding pocket | Gossypol | High core, medium NAD loops |
| TcTIM | Chagas | Glycolysis (DHAP↔G3P) | Cys15 at dimer interface | Phenazines, thiadiazolones | High barrel, medium loop 6 |
| LmPTR1 | Leishmania | Pterin reduction; antifolate bypass | No human ortholog | MTX (benchmark) | High SDR core |
| LiDHFR | Leishmania | Folate cycle; thymidylate synthesis | Structural differences from human DHFR | Methotrexate (non-selective) | High DHFR, medium linker |
| LiTXNPx | Leishmania | Antioxidant (H2O2 → H2O) | No human equivalent pathway | Chalcones, CDDO-Me | High barrel, medium Cys52 loop |
| TbDHFR | Sleep Sick | Folate cycle; bifunctional | Only 28% identity with human DHFR | WR99210 (flexible antifolate) | High DHFR, medium TS-DHFR linker |
| TbPTR1 | Sleep Sick | Pterin reduction; antifolate bypass | No human ortholog | Structure-based JMedChem 2010 | High SDR core |
| TbAK | Sleep Sick | Purine salvage (Ado→AMP) | Purine auxotrophy — no mammalian parallel | 5-Iodotubercidin | High core, medium lid domain |
| TbTIM | Sleep Sick | Glycolysis (DHAP↔G3P) | Cys15 at dimer interface (same as TcTIM) | Benzimidazoles | High barrel, medium loop 6 |

### [D057] Disease Treatment Summary
| Disease | Stage | First-Line Drug | Second-Line | Gap |
|---------|-------|----------------|-------------|-----|
| Chagas | Acute | Benznidazole | Nifurtimox | No cure for chronic cardiac |
| Chagas | Chronic | Benznidazole (limited) | Nifurtimox | Major unmet need |
| VL (Leishmania) | All | Liposomal AmB | Miltefosine | No oral + inexpensive option |
| CL (Leishmania) | All | Antimonials | Pentamidine | Resistance widespread |
| HAT gambiense | Stage 1 | Pentamidine | Fexinidazole (oral) | Good options now |
| HAT gambiense | Stage 2 | NECT | Fexinidazole | Improving |
| HAT rhodesiense | Stage 1 | Suramin | — | Adequate but old drug |
| HAT rhodesiense | Stage 2 | Melarsoprol | — | 5–10% drug-induced death rate |
