import { useState } from 'react';

const STATUS_COLORS = {
  pending: '#475569',
  running: '#3b82f6',
  awaiting_review: '#f59e0b',
  approved: '#22c55e',
  stale: '#f97316',
  error: '#ef4444',
};

const STATUS_LABELS = {
  pending: 'Waiting',
  running: 'Running…',
  awaiting_review: 'Review',
  approved: 'Done',
  stale: 'Stale',
  error: 'Error',
};

const TASK_META = {
  1: { name: 'Step 1 — Structures & Drug Info',       icon: '🔬', desc: 'Fetch protein structure · Resolve drug · Lipinski check' },
  2: { name: 'Step 2 — Pocket Detection',             icon: '🕳️', desc: 'pLDDT analysis · DBSCAN pockets · Docking box (C4)' },
  3: { name: 'Step 3 — Binding Affinity Prediction',  icon: '💊', desc: 'Train on ChEMBL data · Predict IC50 class for your drug' },
  4: { name: 'Step 4 — ADMET & Verdict',              icon: '⚖️', desc: 'Drug-likeness · PAINS filter · Final recommendation' },
};

export function TaskCard({ taskNum, task, onApprove, onRerun, onModify }) {
  const [showParams, setShowParams] = useState(false);
  const [paramInput, setParamInput] = useState('');

  const meta = TASK_META[taskNum] || { name: `Task ${taskNum}`, icon: '⚙️', desc: '' };
  const color = STATUS_COLORS[task.status] || '#475569';
  const label = STATUS_LABELS[task.status] || task.status;

  const handleModify = () => {
    try {
      const parsed = JSON.parse(paramInput);
      onModify(taskNum, parsed);
      setShowParams(false);
      setParamInput('');
    } catch (_) {
      alert('Invalid JSON');
    }
  };

  return (
    <div style={{
      border: `1.5px solid ${color}30`,
      borderLeft: `4px solid ${color}`,
      borderRadius: 10,
      padding: '14px 18px',
      marginBottom: 14,
      background: '#0b1525',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 18 }}>{meta.icon}</span>
            <span style={{ color: '#e2e8f0', fontWeight: 700, fontSize: 14 }}>{meta.name}</span>
          </div>
          <div style={{ color: '#475569', fontSize: 12, marginTop: 2 }}>{meta.desc}</div>
        </div>
        <span style={{
          background: color + '25', color: color,
          padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
        }}>
          {label}
        </span>
      </div>

      {/* Progress bar */}
      {task.status === 'running' && (
        <div style={{ marginTop: 10, height: 3, background: '#1e293b', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: '60%', background: '#3b82f6', borderRadius: 2, animation: 'slide 1.5s ease-in-out infinite' }} />
        </div>
      )}

      {/* Result */}
      {task.result && task.status === 'awaiting_review' && (
        <div style={{ marginTop: 12, background: '#0f172a', borderRadius: 8, padding: 12 }}>
          <TaskResult taskNum={taskNum} result={task.result} />
        </div>
      )}

      {/* Approved summary */}
      {task.status === 'approved' && task.result && (
        <div style={{ marginTop: 8 }}>
          <TaskSummary taskNum={taskNum} result={task.result} />
        </div>
      )}

      {/* Error */}
      {task.error && (
        <div style={{ marginTop: 8, color: '#ef4444', fontSize: 13, background: '#1a0808', padding: '8px 12px', borderRadius: 6 }}>
          {task.error}
        </div>
      )}

      {/* Actions */}
      {['awaiting_review', 'stale', 'error'].includes(task.status) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          {task.status === 'awaiting_review' && (
            <Btn onClick={() => onApprove(taskNum)} color="#22c55e">Approve & Continue</Btn>
          )}
          <Btn onClick={() => onRerun(taskNum)} color="#3b82f6">Re-run</Btn>
          <Btn onClick={() => setShowParams(p => !p)} color="#94a3b8">Modify</Btn>
        </div>
      )}

      {showParams && (
        <div style={{ marginTop: 10 }}>
          <textarea
            value={paramInput}
            onChange={e => setParamInput(e.target.value)}
            placeholder='{"confidence_mode": "C1"}'
            style={{
              width: '100%', height: 70, background: '#020617',
              border: '1px solid #1e293b', borderRadius: 6, color: '#94a3b8',
              fontFamily: 'monospace', fontSize: 12, padding: 8, boxSizing: 'border-box',
            }}
          />
          <Btn onClick={handleModify} color="#f59e0b" style={{ marginTop: 6 }}>Apply & Re-run</Btn>
        </div>
      )}
    </div>
  );
}

function TaskResult({ taskNum, result }) {
  if (!result) return null;
  switch (taskNum) {
    case 1: return <Task1Result r={result} />;
    case 2: return <Task2Result r={result} />;
    case 3: return <Task3Result r={result} />;
    case 4: return <Task4Result r={result} />;
    default: return null;
  }
}

function TaskSummary({ taskNum, result }) {
  switch (taskNum) {
    case 1: return <Row label="Protein residues" value={result.n_residues} />;
    case 2: return <Row label="Pockets found" value={`${result.n_pockets} (${result.n_phantom} phantom)`} />;
    case 3: return result.ensemble_prob != null
      ? <Row label="Predicted active" value={`${result.predicted_active ? 'Yes' : 'No'} (p=${result.ensemble_prob})`} />
      : <Row label="Affinity" value={result.note || 'N/A'} />;
    case 4: return (
      <span style={{
        fontWeight: 700, fontSize: 13, padding: '3px 10px', borderRadius: 20,
        background: verdictBg(result.verdict), color: verdictColor(result.verdict),
      }}>
        {result.verdict}
      </span>
    );
    default: return null;
  }
}

function Task1Result({ r }) {
  const drug = r.drug || {};
  const lip = drug.lipinski || {};
  return (
    <div>
      <Grid>
        <Row label="Protein" value={r.uniprot_id} />
        <Row label="Residues" value={r.n_residues} />
        <Row label="Mean pLDDT" value={`${r.protein_mean_plddt}%`} />
        <Row label="High-conf (≥70)" value={`${(r.protein_frac_high_plddt * 100).toFixed(0)}%`} />
      </Grid>
      {drug.name && (
        <>
          <Divider />
          <Grid>
            <Row label="Drug" value={drug.name} />
            <Row label="MW" value={lip.mw ? `${lip.mw} Da` : '—'} />
            <Row label="LogP" value={lip.logp ?? '—'} />
            <Row label="HBD / HBA" value={lip.hbd != null ? `${lip.hbd} / ${lip.hba}` : '—'} />
          </Grid>
          <div style={{ marginTop: 8 }}>
            <Badge ok={lip.lipinski_pass}>
              Lipinski {lip.lipinski_pass ? 'PASS' : `FAIL (${lip.violations} violation${lip.violations > 1 ? 's' : ''})`}
            </Badge>
            {' '}
            <Badge ok={lip.veber_pass}>Veber {lip.veber_pass ? 'PASS' : 'FAIL'}</Badge>
          </div>
        </>
      )}
    </div>
  );
}

function Task2Result({ r }) {
  const top = r.pockets?.[0] || {};
  const box = r.docking_box || {};
  return (
    <div>
      <Grid>
        <Row label="Pockets" value={r.n_pockets} />
        <Row label="Phantom" value={r.n_phantom} />
        <Row label="Top pocket V2" value={top.v2_score?.toFixed(2)} />
        <Row label="Top pocket pLDDT" value={`${top.plddt_mean?.toFixed(0)}%`} />
      </Grid>
      {r.low_confidence_warning && (
        <Warning>Top pocket is in a low-confidence region (pLDDT &lt; 70). Results may be less reliable.</Warning>
      )}
      {box.center && (
        <>
          <Divider />
          <div style={{ color: '#64748b', fontSize: 12, marginBottom: 4 }}>Docking Box (C4 centroid)</div>
          <Grid>
            <Row label="Center X" value={box.center.x?.toFixed(1)} />
            <Row label="Center Y" value={box.center.y?.toFixed(1)} />
            <Row label="Center Z" value={box.center.z?.toFixed(1)} />
            <Row label="C1 vs C4 shift" value={`${box.c1_vs_c4_shift_angstrom}Å`} />
          </Grid>
        </>
      )}
    </div>
  );
}

function Task3Result({ r }) {
  if (r.note) {
    return <div style={{ color: '#94a3b8', fontSize: 13 }}>{r.note}</div>;
  }
  return (
    <div>
      <Grid>
        <Row label="Ensemble prob" value={r.ensemble_prob?.toFixed(3)} />
        <Row label="Predicted" value={r.predicted_active ? 'Active' : 'Inactive'} />
        <Row label="Rank vs known" value={r.rank_vs_known ? `#${r.rank_vs_known} of ${r.n_reference_compounds}` : '—'} />
        <Row label="Percentile" value={r.percentile_vs_known != null ? `Top ${(100 - r.percentile_vs_known).toFixed(0)}%` : '—'} />
      </Grid>
      {r.model_probs && Object.keys(r.model_probs).length > 0 && (
        <>
          <Divider />
          <div style={{ color: '#64748b', fontSize: 12, marginBottom: 4 }}>Per-model probabilities</div>
          <Grid>
            {Object.entries(r.model_probs).map(([k, v]) => (
              <Row key={k} label={k.replace('prob_', '').toUpperCase()} value={v?.toFixed(3)} />
            ))}
          </Grid>
        </>
      )}
    </div>
  );
}

function Task4Result({ r }) {
  const admet = r.admet || {};
  return (
    <div>
      {/* Verdict banner */}
      <div style={{
        padding: '10px 14px', borderRadius: 8, marginBottom: 10,
        background: verdictBg(r.verdict), border: `1px solid ${verdictColor(r.verdict)}40`,
      }}>
        <div style={{ fontWeight: 900, fontSize: 18, color: verdictColor(r.verdict) }}>{r.verdict}</div>
        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{r.verdict_reason}</div>
      </div>

      {/* Plain English */}
      {r.summary?.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          {r.summary.map((line, i) => (
            <div key={i} style={{ fontSize: 13, color: '#94a3b8', marginBottom: 4, lineHeight: 1.5 }}>
              {line}
            </div>
          ))}
        </div>
      )}

      <Divider />
      <div style={{ color: '#64748b', fontSize: 12, marginBottom: 4 }}>ADMET Properties</div>
      <Grid>
        <Row label="MW" value={`${admet.mw} Da`} />
        <Row label="LogP" value={admet.logp} />
        <Row label="TPSA" value={`${admet.tpsa} Å²`} />
        <Row label="Rotatable bonds" value={admet.rotatable_bonds} />
        <Row label="GI absorption" value={admet.gi_absorption} />
        <Row label="BBB" value={admet.bbb_penetrant ? 'Yes' : 'No'} />
      </Grid>

      {admet.flags?.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {admet.flags.map((f, i) => <Warning key={i}>{f}</Warning>)}
        </div>
      )}

      <div style={{ marginTop: 8 }}>
        <Badge ok={admet.lipinski_pass}>Lipinski {admet.lipinski_pass ? 'PASS' : 'FAIL'}</Badge>
        {' '}
        <Badge ok={admet.veber_pass}>Veber {admet.veber_pass ? 'PASS' : 'FAIL'}</Badge>
        {' '}
        <Badge ok={!admet.pains_flag}>PAINS {admet.pains_flag ? 'ALERT' : 'Clean'}</Badge>
      </div>
    </div>
  );
}

/* ── Tiny helpers ────────────────────────────────────────────────────────── */

function Grid({ children }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px' }}>
      {children}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ fontSize: 13 }}>
      <span style={{ color: '#475569' }}>{label}: </span>
      <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{value ?? '—'}</span>
    </div>
  );
}

function Divider() {
  return <div style={{ height: 1, background: '#1e293b', margin: '10px 0' }} />;
}

function Badge({ ok, children }) {
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
      background: ok ? '#052e16' : '#450a0a',
      color: ok ? '#22c55e' : '#ef4444',
    }}>
      {children}
    </span>
  );
}

function Warning({ children }) {
  return (
    <div style={{
      fontSize: 12, color: '#fbbf24', background: '#1c1500',
      border: '1px solid #78350f', borderRadius: 6,
      padding: '5px 10px', marginBottom: 4,
    }}>
      {children}
    </div>
  );
}

function Btn({ onClick, color, children, style = {} }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: color, color: '#fff', border: 'none',
        padding: '6px 14px', borderRadius: 6, cursor: 'pointer',
        fontWeight: 600, fontSize: 12, ...style,
      }}
    >
      {children}
    </button>
  );
}

function verdictColor(v) {
  if (v === 'Promising') return '#22c55e';
  if (v === 'Uncertain') return '#f59e0b';
  return '#ef4444';
}

function verdictBg(v) {
  if (v === 'Promising') return '#052e16';
  if (v === 'Uncertain') return '#1c1000';
  return '#1a0808';
}
