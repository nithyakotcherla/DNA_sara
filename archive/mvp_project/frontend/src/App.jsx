import { useRef, useState } from 'react';
import { useSession } from './hooks/useSession';
import { PipelineStepper } from './components/PipelineStepper';
import { ProteinViewer } from './components/ProteinViewer';
import { exportRun } from './api';

const DISEASES = [
  {
    label: 'Chagas Disease', color: '#ef4444',
    targets: [
      { name: 'Cruzain', key: 'Cruzain (Chagas)' },
      { name: 'TcTryR', key: 'TcTryR (Chagas)' },
    ],
  },
  {
    label: 'Leishmaniasis', color: '#a855f7',
    targets: [
      { name: 'LmPTR1', key: 'LmPTR1 (Leishmaniasis)' },
      { name: 'LiDHFR', key: 'LiDHFR (Leishmaniasis)' },
      { name: 'LiTXNPx', key: 'LiTXNPx (Leishmaniasis)' },
      { name: 'LiTryR', key: 'LiTryR (Leishmaniasis)' },
    ],
  },
  {
    label: 'Sleeping Sickness', color: '#3b82f6',
    targets: [
      { name: 'TbDHFR', key: 'TbDHFR (Sleeping Sickness)' },
      { name: 'TbPTR1', key: 'TbPTR1 (Sleeping Sickness)' },
      { name: 'TbTryR', key: 'TbTryR (Sleeping Sickness)' },
    ],
  },
];

const EXAMPLE_DRUGS = ['Miltefosine', 'Amphotericin B', 'Pentamidine', 'Benznidazole', 'Nifurtimox'];

const VIEW_LABELS = {
  protein: 'Protein 3D',
  drug: 'Drug 3D',
  fitpreview: 'Fit Preview',
};

export default function App() {
  const viewerRef = useRef();
  const { session, start, approve, modifyParams, updateTaskState } = useSession();
  const hasRun = !!session.runId;

  const [selectedTarget, setSelectedTarget] = useState(null);
  const [drugInput, setDrugInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [inputError, setInputError] = useState('');
  const [selectedPocket, setSelectedPocket] = useState(0);
  const [viewMode, setViewMode] = useState('protein');

  async function handleStart() {
    if (!selectedTarget) { setInputError('Select a protein target above.'); return; }
    if (!drugInput.trim()) { setInputError('Enter a drug name or SMILES string.'); return; }
    setInputError('');
    setBusy(true);
    try {
      await start({ target: selectedTarget, drug_input: drugInput.trim(), confidence_mode: 'C4', stringency: 'balanced' });
    } catch (e) {
      setInputError(e.message || 'Failed to start. Check drug name / SMILES.');
    } finally {
      setBusy(false);
    }
  }

  // ── Pipeline view ─────────────────────────────────────────────────────────
  if (hasRun) {
    const t1 = session.tasks['1']?.result;
    const t2 = session.tasks['2']?.result;
    const pdbString = t1?.pdb_string || null;
    const pockets   = t2?.pockets   || [];
    const drugSdf   = t1?.drug_sdf  || null;

    return (
      <div style={{
        height: '100vh', overflow: 'hidden', background: '#020617',
        color: '#e2e8f0', fontFamily: 'system-ui, sans-serif',
        display: 'grid', gridTemplateRows: 'auto 1fr',
      }}>

        {/* Top bar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 20px', background: '#080d1a', borderBottom: '1px solid #1e293b',
          zIndex: 10,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontWeight: 900, color: '#38bdf8', fontSize: 18, letterSpacing: -0.5 }}>
              NTD Scout
            </span>
            <span style={{ color: '#334155', fontSize: 13 }}>|</span>
            <span style={{ color: '#64748b', fontSize: 13 }}>
              {session.params?.target || ''} · <span style={{ color: '#94a3b8' }}>{session.params?.drug_input || ''}</span>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => {
                if (window.confirm('Start a new analysis? Current results will be lost.')) {
                  window.location.reload();
                }
              }}
              style={{ background: 'none', color: '#475569', border: '1px solid #1e293b', padding: '5px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}
            >
              New Analysis
            </button>
            <button
              onClick={() => exportRun(session.runId)}
              style={{ background: '#7c3aed', color: '#fff', border: 'none', padding: '6px 16px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
            >
              Export ZIP
            </button>
          </div>
        </div>

        {/* Main grid: left panel + right viewer */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(380px, 48%) 1fr', overflow: 'hidden' }}>

          {/* Left panel: step stepper (scrollable) */}
          <div style={{
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            borderRight: '1px solid #1e293b', background: '#020617',
          }}>
            <PipelineStepper
              session={session}
              onApprove={approve}
              onModify={modifyParams}
              updateTaskState={updateTaskState}
              selectedPocket={selectedPocket}
              onSelectPocket={setSelectedPocket}
              onViewModeChange={setViewMode}
            />
          </div>

          {/* Right panel: 3D viewer (sticky full height) */}
          <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#0a0f1e' }}>
            {/* View mode toggle */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px',
              borderBottom: '1px solid #0f172a', background: '#080d1a',
            }}>
              <span style={{ fontSize: 11, color: '#334155', marginRight: 4 }}>View:</span>
              {Object.entries(VIEW_LABELS).map(([mode, label]) => {
                const available = mode === 'protein' || (mode === 'drug' && drugSdf) || (mode === 'fitpreview' && drugSdf && pockets.length);
                return (
                  <button
                    key={mode}
                    onClick={() => available && setViewMode(mode)}
                    disabled={!available}
                    style={{
                      padding: '4px 10px', borderRadius: 6, border: 'none', fontSize: 11, fontWeight: 600,
                      background: viewMode === mode ? '#0ea5e9' : 'transparent',
                      color: viewMode === mode ? '#fff' : available ? '#64748b' : '#1e293b',
                      cursor: available ? 'pointer' : 'default',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
              <div style={{ marginLeft: 'auto' }}>
                <button
                  onClick={() => viewerRef.current?.reset()}
                  style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #1e293b', background: 'none', color: '#64748b', fontSize: 11, cursor: 'pointer' }}
                >
                  Reset view
                </button>
              </div>
            </div>

            {/* Viewer */}
            <div style={{ flex: 1, position: 'relative' }}>
              <ProteinViewer
                ref={viewerRef}
                pdbString={pdbString}
                pockets={pockets}
                selectedPocket={selectedPocket}
                drugSdf={drugSdf}
                viewMode={viewMode}
              />
            </div>

            {/* Bottom info strip */}
            {pockets.length > 0 && (
              <div style={{ padding: '8px 12px', borderTop: '1px solid #0f172a', background: '#080d1a', display: 'flex', gap: 12, overflowX: 'auto' }}>
                {pockets.slice(0, 4).map((p, i) => (
                  <button key={i} onClick={() => setSelectedPocket(i)} style={{
                    flexShrink: 0, padding: '4px 10px', borderRadius: 6, border: `1px solid ${i === selectedPocket ? '#f97316' : '#1e293b'}`,
                    background: i === selectedPocket ? '#f9731620' : 'transparent',
                    cursor: 'pointer', fontSize: 11, color: i === selectedPocket ? '#fb923c' : '#64748b',
                  }}>
                    Pocket {p.label || String.fromCharCode(65 + i)} · {p.plddt_mean?.toFixed(0)}% conf
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Landing page ──────────────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: '100vh', background: '#020617', color: '#e2e8f0',
      fontFamily: 'system-ui, sans-serif',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 36, padding: 32,
    }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 52, lineHeight: 1, marginBottom: 8 }}>🔬</div>
        <h1 style={{ fontSize: 34, fontWeight: 900, color: '#38bdf8', margin: '0 0 8px' }}>
          NTD Scout
        </h1>
        <p style={{ color: '#475569', fontSize: 15, maxWidth: 460, margin: 0, lineHeight: 1.6 }}>
          Pick a disease protein and a drug candidate. The pipeline finds where the drug could bind,
          predicts how strongly, and checks safety — shown step-by-step in 3D.
        </p>
      </div>

      <div style={{ width: '100%', maxWidth: 600, display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div>
          <SectionLabel number="1" text="Select a protein target" />
          {DISEASES.map(({ label, color, targets }) => (
            <div key={label} style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div style={{ width: 3, height: 16, background: color, borderRadius: 2 }} />
                <span style={{ color, fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1.2 }}>
                  {label}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {targets.map(t => {
                  const active = selectedTarget === t.key;
                  return (
                    <button key={t.key} onClick={() => setSelectedTarget(t.key)} style={{
                      padding: '10px 18px', borderRadius: 8,
                      border: `2px solid ${active ? color : color + '40'}`,
                      background: active ? color + '28' : color + '0c',
                      color: active ? '#fff' : '#cbd5e1',
                      cursor: 'pointer', fontSize: 14, fontWeight: active ? 700 : 500,
                      transition: 'all 0.12s',
                    }}>
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div>
          <SectionLabel number="2" text="Enter a drug name or SMILES string" />
          <input
            type="text"
            value={drugInput}
            onChange={e => { setDrugInput(e.target.value); setInputError(''); }}
            onKeyDown={e => e.key === 'Enter' && handleStart()}
            placeholder="e.g. Miltefosine  or  CC(=O)Nc1ccc(O)cc1"
            style={{
              width: '100%', padding: '12px 16px', borderRadius: 10,
              border: `2px solid ${inputError ? '#ef4444' : '#1e3a5f'}`,
              background: '#0f172a', color: '#e2e8f0', fontSize: 15,
              outline: 'none', boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {EXAMPLE_DRUGS.map(d => (
              <button key={d} onClick={() => { setDrugInput(d); setInputError(''); }} style={{
                padding: '4px 10px', borderRadius: 20, fontSize: 12,
                border: '1px solid #1e3a5f', background: 'transparent',
                color: '#64748b', cursor: 'pointer',
              }}>
                {d}
              </button>
            ))}
          </div>
          {inputError && <p style={{ color: '#ef4444', fontSize: 13, margin: '6px 0 0' }}>{inputError}</p>}
        </div>

        <button
          onClick={handleStart} disabled={busy}
          style={{
            padding: '14px 0', borderRadius: 12, border: 'none',
            background: busy ? '#334155' : 'linear-gradient(135deg, #0ea5e9, #7c3aed)',
            color: '#fff', fontSize: 16, fontWeight: 700, cursor: busy ? 'wait' : 'pointer',
          }}
        >
          {busy ? 'Starting analysis…' : 'Analyse Drug–Protein Interaction →'}
        </button>
      </div>

      <p style={{ color: '#1e293b', fontSize: 12 }}>
        AlphaFold pLDDT · ChEMBL IC50 · RDKit ADMET · XGBoost + LightGBM + Gemini AI
      </p>
    </div>
  );
}

function SectionLabel({ number, text }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
      <div style={{
        width: 24, height: 24, borderRadius: '50%', background: '#0ea5e9',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 900, color: '#fff', flexShrink: 0,
      }}>
        {number}
      </div>
      <span style={{ color: '#94a3b8', fontSize: 14, fontWeight: 600 }}>{text}</span>
    </div>
  );
}
