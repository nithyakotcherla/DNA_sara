import { useState, useEffect } from 'react';
import { PocketChart } from './charts/PocketChart';
import { AffinityChart } from './charts/AffinityChart';
import { PlddtChart } from './charts/PlddtChart';
import { RadarAdmet } from './charts/RadarAdmet';
import { exportRun } from '../api';

// ── Segment definitions ───────────────────────────────────────────────────────
// Each segment has a clear scientific purpose. The viewer mode is set per segment.
// approveTask: approving this backend task happens when leaving this segment.
const SEGMENTS = [
  {
    id: 'target',
    name: 'Target Setup',
    icon: '🔬',
    color: '#0ea5e9',
    backendTask: 1,
    approveTask: null,       // task 1 runs automatically on start
    viewMode: 'protein',
    tagline: 'The disease protein',
    desc: 'Fetching and analyzing the 3D structure of the target protein from the AlphaFold database.',
  },
  {
    id: 'drug',
    name: 'Drug Profile',
    icon: '💊',
    color: '#a855f7',
    backendTask: 1,
    approveTask: 1,          // approving task 1 when we leave this segment launches task 2
    viewMode: 'drug',
    tagline: 'Your drug candidate',
    desc: 'Examining the molecular structure and basic properties of your drug.',
  },
  {
    id: 'pockets',
    name: 'Binding Sites',
    icon: '🕳️',
    color: '#f97316',
    backendTask: 2,
    approveTask: null,
    viewMode: 'protein',
    tagline: 'Where the drug can lock in',
    desc: 'Scanning the protein surface for grooves and pockets where a drug molecule can bind.',
  },
  {
    id: 'docking',
    name: 'Molecular Docking',
    icon: '🔗',
    color: '#ec4899',
    backendTask: 2,
    approveTask: 2,          // approving task 2 → launches task 3
    viewMode: 'fitpreview',
    tagline: 'Fitting the key into the lock',
    desc: 'Placing the drug molecule inside the selected binding pocket to estimate geometric compatibility.',
  },
  {
    id: 'potency',
    name: 'Potency Analysis',
    icon: '🧲',
    color: '#22c55e',
    backendTask: 3,
    approveTask: 3,          // approving task 3 → launches task 4
    viewMode: 'fitpreview',
    tagline: 'How strongly does it bind?',
    desc: 'AI models trained on hundreds of tested compounds predict how strongly your drug binds this target.',
  },
  {
    id: 'safety',
    name: 'Safety Profile',
    icon: '🛡️',
    color: '#f59e0b',
    backendTask: 4,
    approveTask: null,
    viewMode: 'fitpreview',
    tagline: 'Can the body use this drug?',
    desc: 'Checking absorption, toxicity risk, and drug-likeness — what happens after the drug enters the body.',
  },
  {
    id: 'verdict',
    name: 'Final Verdict',
    icon: '📋',
    color: '#64748b',
    backendTask: 4,
    approveTask: null,
    viewMode: 'fitpreview',
    tagline: 'Recommendation & Report',
    desc: 'All findings combined into a clear verdict with a downloadable report.',
  },
];

function SSEListener({ runId, taskNum, status, launched, updateTaskState }) {
  useEffect(() => {
    if (!runId || !launched) return;
    if (['approved', 'awaiting_review', 'error'].includes(status)) return;
    const es = new EventSource(`/run/${runId}/task/${taskNum}/stream`);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        updateTaskState(data);
        if (data.type === 'task_complete' || data.type === 'task_error') es.close();
      } catch (_) {}
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [runId, taskNum, status, launched]);
  return null;
}

export function PipelineStepper({
  session, onApprove, updateTaskState,
  selectedPocket, onSelectPocket, onViewModeChange,
}) {
  const { runId, tasks, params, launched = {} } = session;
  const [activeSegment, setActiveSegment] = useState('target');
  const [busy, setBusy] = useState(false);

  if (!runId) return null;

  const t1 = tasks['1']?.result;
  const t2 = tasks['2']?.result;
  const t3 = tasks['3']?.result;
  const t4 = tasks['4']?.result;

  function taskStatus(n) { return tasks[String(n)]?.status; }
  function taskDone(n) { return ['awaiting_review', 'approved'].includes(taskStatus(n)); }
  function taskRunning(n) { return taskStatus(n) === 'running'; }
  function taskError(n) { return taskStatus(n) === 'error'; }
  function taskErrorMsg(n) { return tasks[String(n)]?.error || ''; }

  function segmentUnlocked(seg) {
    return taskDone(seg.backendTask) || taskRunning(seg.backendTask);
  }

  const curSeg = SEGMENTS.find(s => s.id === activeSegment) || SEGMENTS[0];
  const curIdx = SEGMENTS.indexOf(curSeg);
  const nextSeg = SEGMENTS[curIdx + 1];
  const prevSeg = SEGMENTS[curIdx - 1];

  const canGoNext = nextSeg && taskDone(curSeg.backendTask) && (
    segmentUnlocked(nextSeg) ||
    nextSeg.backendTask === curSeg.backendTask ||
    !!curSeg.approveTask  // clicking next will approve & unlock the following task
  );
  const canGoPrev = !!prevSeg;

  async function goNext() {
    if (!canGoNext || busy) return;
    setBusy(true);
    try {
      if (curSeg.approveTask) await onApprove(curSeg.approveTask);
    } finally { setBusy(false); }
    const next = nextSeg;
    setActiveSegment(next.id);
    onViewModeChange?.(next.viewMode);
  }

  function goPrev() {
    if (!prevSeg) return;
    setActiveSegment(prevSeg.id);
    onViewModeChange?.(prevSeg.viewMode);
  }

  function jumpToSegment(seg) {
    if (!segmentUnlocked(seg) && seg.id !== 'target') return;
    setActiveSegment(seg.id);
    onViewModeChange?.(seg.viewMode);
  }

  const curBtRunning = taskRunning(curSeg.backendTask);
  const curBtError   = taskError(curSeg.backendTask);
  const curBtDone    = taskDone(curSeg.backendTask);

  const nextLabel = curSeg.approveTask
    ? `Confirm & go to ${nextSeg?.name} →`
    : nextSeg ? `Go to ${nextSeg.name} →` : 'Complete';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* SSE listeners */}
      {[1, 2, 3, 4].map(n => (
        <SSEListener key={n} runId={runId} taskNum={n}
          status={taskStatus(n)} launched={!!launched[String(n)]}
          updateTaskState={updateTaskState}
        />
      ))}

      {/* Segment nav bar */}
      <div style={{
        display: 'flex', gap: 0, overflowX: 'auto', flexShrink: 0,
        borderBottom: '1px solid #1e293b', background: '#050a14',
        scrollbarWidth: 'none',
      }}>
        {SEGMENTS.map((seg, i) => {
          const done = SEGMENTS.slice(0, i).every(s => taskDone(s.backendTask)) && taskDone(seg.backendTask);
          const active = seg.id === activeSegment;
          const unlocked = segmentUnlocked(seg) || seg.id === 'target';
          const running = taskRunning(seg.backendTask) && !taskDone(seg.backendTask);

          return (
            <button
              key={seg.id}
              onClick={() => jumpToSegment(seg)}
              title={seg.tagline}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                padding: '10px 14px', border: 'none', cursor: unlocked ? 'pointer' : 'default',
                background: active ? seg.color + '15' : 'transparent',
                borderBottom: active ? `2px solid ${seg.color}` : '2px solid transparent',
                transition: 'all 0.15s', flexShrink: 0, minWidth: 72,
              }}
            >
              <div style={{ position: 'relative' }}>
                <span style={{ fontSize: 18 }}>{seg.icon}</span>
                {running && (
                  <div style={{
                    position: 'absolute', top: -3, right: -3,
                    width: 8, height: 8, borderRadius: '50%',
                    background: '#3b82f6', animation: 'pulse 1.2s ease-in-out infinite',
                  }} />
                )}
              </div>
              <span style={{
                fontSize: 10, fontWeight: active ? 700 : 500,
                color: active ? seg.color : unlocked ? '#64748b' : '#1e3a5f',
                whiteSpace: 'nowrap',
              }}>
                {seg.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active segment header */}
      <div style={{
        padding: '14px 20px 12px',
        borderBottom: '1px solid #0f172a',
        background: curSeg.color + '08',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, color: curSeg.color,
            textTransform: 'uppercase', letterSpacing: '0.1em',
          }}>
            {curSeg.tagline}
          </span>
          {curBtRunning && <RunningPill />}
          {curBtError && <ErrorPill msg={taskErrorMsg(curSeg.backendTask)} />}
          {curBtDone && !curBtRunning && (
            <span style={{ fontSize: 10, color: '#22c55e', background: '#052e16', padding: '2px 6px', borderRadius: 10, fontWeight: 700 }}>
              ✓ Ready
            </span>
          )}
        </div>
        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#e2e8f0' }}>
          {curSeg.name}
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
          {curSeg.desc}
        </p>
      </div>

      {/* Segment content (scrollable) */}
      <div style={{ flex: 1, overflow: 'auto', padding: '18px 20px' }}>
        {curBtRunning && !t1 && curSeg.id === 'target' && (
          <LoadingCard label="Downloading protein structure from AlphaFold database…" />
        )}
        {curBtRunning && curSeg.id === 'pockets' && (
          <LoadingCard label="Scanning protein surface for druggable binding sites…" />
        )}
        {curBtRunning && curSeg.id === 'potency' && (
          <LoadingCard label="Training affinity models on ChEMBL bioactivity data…" />
        )}
        {curBtRunning && curSeg.id === 'safety' && (
          <LoadingCard label="Running safety checks and generating AI report…" />
        )}

        {curSeg.id === 'target'  && <TargetSegment t1={t1} params={params} />}
        {curSeg.id === 'drug'    && <DrugSegment t1={t1} params={params} />}
        {curSeg.id === 'pockets' && <PocketsSegment t2={t2} selectedPocket={selectedPocket} onSelect={onSelectPocket} />}
        {curSeg.id === 'docking' && <DockingSegment t2={t2} t1={t1} selectedPocket={selectedPocket} onSelect={onSelectPocket} />}
        {curSeg.id === 'potency' && <PotencySegment t3={t3} params={params} />}
        {curSeg.id === 'safety'  && <SafetySegment t4={t4} t2={t2} selectedPocket={selectedPocket} onSelect={onSelectPocket} />}
        {curSeg.id === 'verdict' && <VerdictSegment t4={t4} session={session} params={params} />}
      </div>

      {/* Navigation footer */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 20px', borderTop: '1px solid #1e293b',
        background: '#050a14', gap: 10, flexShrink: 0,
      }}>
        <button onClick={goPrev} disabled={!canGoPrev} style={navBtn(false)}>
          ← {prevSeg?.name || 'Back'}
        </button>

        <SegmentDots segments={SEGMENTS} active={activeSegment} />

        {activeSegment !== 'verdict' ? (
          <button onClick={goNext} disabled={!canGoNext || busy} style={navBtn(true, !canGoNext || busy)}>
            {busy ? 'Processing…' : nextLabel}
          </button>
        ) : (
          <button onClick={() => exportRun(runId)} style={navBtn(true, false)}>
            Download Report
          </button>
        )}
      </div>
    </div>
  );
}

// ── Segment panels ────────────────────────────────────────────────────────────

function TargetSegment({ t1, params }) {
  if (!t1) return <Placeholder />;
  const dist = t1.plddt_distribution || {};
  const frac70 = Math.round(t1.protein_frac_high_plddt * 100);
  const frac90 = Math.round(t1.protein_frac_very_high_plddt * 100);
  const target = params?.target || 'Unknown target';
  const disease = target.match(/\(([^)]+)\)/)?.[1] || '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#0ea5e9">
        <b>{target.split(' (')[0]}</b> — a key protein in {disease}. The drug must bind to this protein to fight the disease.
      </InfoBanner>

      <Section title="Structure Quality">
        <MetricRow>
          <Metric label="Total Residues" value={t1.n_residues} sub="amino acid chain length" />
          <Metric label="Mean Confidence" value={`${t1.protein_mean_plddt}%`} sub="average pLDDT score" ok={t1.protein_mean_plddt >= 70} warn={t1.protein_mean_plddt < 50} />
          <Metric label="Reliable Regions" value={`${frac70}%`} sub="residues pLDDT ≥ 70" ok={frac70 >= 70} warn={frac70 < 50} />
          <Metric label="High-Confidence Core" value={`${frac90}%`} sub="residues pLDDT ≥ 90" ok={frac90 >= 50} />
        </MetricRow>
        {frac70 < 60 && (
          <WarningBox>Less than 60% of the protein is reliably mapped. Binding site predictions in low-confidence regions should be treated cautiously.</WarningBox>
        )}
      </Section>

      <Section title="Confidence Distribution" sub="How certain are we about each region of the protein?">
        <PlddtChart distribution={dist} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
          {[
            { label: 'Very High (≥90%)', pct: dist.very_high, color: '#22c55e', meaning: 'Structure is very reliable — safe to use for drug binding predictions' },
            { label: 'High (70–90%)',     pct: dist.high,      color: '#84cc16', meaning: 'Generally reliable structure' },
            { label: 'Medium (50–70%)',   pct: dist.medium,    color: '#f59e0b', meaning: 'Flexible regions — predictions here are less certain' },
            { label: 'Low (<50%)',        pct: dist.low,       color: '#ef4444', meaning: 'Disordered regions — avoid relying on these for binding' },
          ].map(r => (
            <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', borderRadius: 6, background: '#0f172a' }}>
              <div style={{ width: 12, height: 12, borderRadius: 3, background: r.color, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 600 }}>{r.label}: {r.pct?.toFixed(0)}% </span>
                <span style={{ fontSize: 11, color: '#475569' }}>— {r.meaning}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="What you're seeing in the 3D viewer">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: '#64748b', lineHeight: 1.6 }}>
          <p style={{ margin: 0 }}>The protein is colored by confidence — <span style={{ color: '#22c55e' }}>green</span> regions are reliable, <span style={{ color: '#ef4444' }}>red</span> regions are uncertain.</p>
          <p style={{ margin: 0 }}>Rotate with left-click drag · Zoom with scroll · Use "Reset view" to re-center.</p>
        </div>
      </Section>
    </div>
  );
}

function DrugSegment({ t1, params }) {
  if (!t1?.drug) return <Placeholder />;
  const drug = t1.drug;
  const lip = drug.lipinski || {};

  const RULES = [
    { name: 'Molecular Weight',   val: `${lip.mw} Da`,    pass: lip.mw <= 500,           limit: '≤ 500 Da',   explain: 'Too-heavy molecules can\'t cross cell walls' },
    { name: 'Lipophilicity (LogP)', val: lip.logp,         pass: lip.logp <= 5,           limit: '≤ 5.0',      explain: 'Controls how well it dissolves and crosses membranes' },
    { name: 'H-Bond Donors',      val: lip.hbd,            pass: lip.hbd <= 5,            limit: '≤ 5',        explain: 'Too many slow down absorption in the gut' },
    { name: 'H-Bond Acceptors',   val: lip.hba,            pass: lip.hba <= 10,           limit: '≤ 10',       explain: 'Too many reduce ability to pass through membranes' },
    { name: 'Polar Surface Area', val: `${lip.tpsa} Å²`,   pass: lip.tpsa <= 140,         limit: '≤ 140 Å²',  explain: 'Large polar area means poor gut absorption' },
    { name: 'Rotatable Bonds',    val: lip.rotatable_bonds, pass: lip.rotatable_bonds <= 10, limit: '≤ 10',   explain: 'Too-flexible molecules have poor oral bioavailability' },
  ];
  const violations = RULES.filter(r => !r.pass).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#a855f7">
        <b>{drug.name}</b> — examining this drug in 3D. Switch between views using the buttons above the viewer.
      </InfoBanner>

      <Section title="Molecular Structure">
        {drug.svg_b64 && (
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <div style={{ textAlign: 'center', flexShrink: 0 }}>
              <img src={`data:image/svg+xml;base64,${drug.svg_b64}`} alt="Drug 2D"
                style={{ width: 180, borderRadius: 8, background: '#fff', padding: 6 }} />
              <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>2D structural formula</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <KeyVal label="Drug name" value={drug.name} />
              {drug.cid && <KeyVal label="PubChem CID" value={drug.cid} />}
              <KeyVal label="Molecular weight" value={`${lip.mw} Da`} />
              <KeyVal label="LogP (fat-solubility)" value={lip.logp} />
              <KeyVal label="Rotatable bonds" value={lip.rotatable_bonds} />
              <div style={{ fontSize: 11, color: '#334155', marginTop: 4 }}>
                Tip: Switch to "Drug 3D" in the viewer above to see the drug's 3D shape.
              </div>
            </div>
          </div>
        )}
      </Section>

      <Section title="Drug-Likeness Check" sub="Can this drug actually work in a human body? These 6 rules (Lipinski's Rule of Five + Veber) predict that.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {RULES.map(r => (
            <RuleRow key={r.name} {...r} />
          ))}
        </div>
        <div style={{ marginTop: 10, padding: '10px 14px', borderRadius: 8,
          background: violations === 0 ? '#052e16' : violations <= 1 ? '#1c1000' : '#1a0808',
          border: `1px solid ${violations === 0 ? '#22c55e40' : violations <= 1 ? '#f59e0b40' : '#ef444440'}`,
        }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: violations === 0 ? '#22c55e' : violations <= 1 ? '#f59e0b' : '#ef4444' }}>
            {violations === 0
              ? 'All rules passed — excellent drug-likeness'
              : violations === 1
              ? '1 rule violated — acceptable, but watch absorption'
              : `${violations} rules violated — may have significant absorption issues`}
          </div>
          {violations > 0 && (
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Note: Some approved drugs violate 1–2 rules (like Miltefosine). Expert judgment is still needed.
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}

function PocketsSegment({ t2, selectedPocket, onSelect }) {
  if (!t2) return <Placeholder />;
  const pockets = t2.pockets || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#f97316">
        Found <b>{pockets.length} binding site{pockets.length !== 1 ? 's' : ''}</b> on the protein. Pick the one you want to test your drug against.
      </InfoBanner>

      <Section title="Pocket Comparison" sub="Click a bar or card to select a pocket. Pockets are ranked by binding quality score.">
        <PocketChart pockets={pockets} selectedPocket={selectedPocket} onSelect={onSelect} />
      </Section>

      {pockets.length > 0 && (
        <Section title="Pocket Details">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pockets.slice(0, 4).map((p, i) => (
              <PocketCard key={i} pocket={p} idx={i} selected={i === selectedPocket} onSelect={onSelect} />
            ))}
          </div>
          {t2.low_confidence_warning && (
            <WarningBox>Top pocket is in a low-confidence structural region (pLDDT below 70). Consider choosing a higher-confidence pocket if available.</WarningBox>
          )}
        </Section>
      )}

      <Section title="What the colours mean">
        <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.7 }}>
          <p style={{ margin: '0 0 4px' }}>Glowing spheres in the viewer mark each pocket's centre. The selected pocket glows brighter and larger.</p>
          <p style={{ margin: 0 }}>The <b style={{ color: '#e2e8f0' }}>V2 Score</b> = pocket size × fraction of high-confidence residues. Higher is better.</p>
        </div>
      </Section>
    </div>
  );
}

function DockingSegment({ t2, t1, selectedPocket, onSelect }) {
  if (!t2) return <Placeholder />;
  const pockets = t2.pockets || [];
  const pocket  = pockets[selectedPocket] || pockets[0];
  const box     = t2.docking_box || {};
  const drug    = t1?.drug || {};
  const lip     = drug.lipinski || {};

  const pocketVol = pocket ? Math.round((pocket.size || 5) * 118) : 0;
  const drugVol   = Math.round((lip.mw || 300) / 1.25);
  const fillRatio = pocketVol > 0 ? Math.min(drugVol / pocketVol, 1) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#ec4899">
        The drug (orange) is placed inside <b>Pocket {pocket?.label || 'A'}</b> in the 3D viewer. This is a geometric preview — actual binding strength is measured in the next step.
      </InfoBanner>

      <Section title="Selected Binding Site">
        {pocket && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <Metric label="Pocket" value={`Pocket ${pocket.label}`} sub={pocket.description} />
            <Metric label="Confidence" value={`${pocket.plddt_mean?.toFixed(0)}%`} ok={pocket.plddt_mean >= 70} warn={pocket.plddt_mean < 50} sub="pLDDT mean" />
            <Metric label="Size" value={`${pocket.size} residues`} sub={`~${pocketVol} Å³ est. volume`} />
            <Metric label="V2 Score" value={pocket.v2_score?.toFixed(1)} sub="confidence-weighted" />
          </div>
        )}
        <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
          Not happy with this pocket?{' '}
          <button onClick={() => {}} style={{ background: 'none', border: 'none', color: '#0ea5e9', cursor: 'pointer', fontSize: 12, padding: 0 }}>
            ← Go back to Binding Sites to change it
          </button>
        </div>
      </Section>

      <Section title="Size Compatibility" sub="Does the drug physically fit inside the pocket?">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            { label: 'Pocket volume (estimated)', val: pocketVol, color: '#f97316' },
            { label: 'Drug volume (estimated from MW)', val: drugVol, color: '#a855f7' },
          ].map(b => {
            const maxV = Math.max(pocketVol, drugVol, 100);
            return (
              <div key={b.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b', marginBottom: 3 }}>
                  <span>{b.label}</span><span style={{ color: '#e2e8f0' }}>{b.val} Å³</span>
                </div>
                <div style={{ height: 14, background: '#1e293b', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.min(b.val / maxV * 100, 100)}%`, background: b.color, borderRadius: 6, transition: 'width 0.6s' }} />
                </div>
              </div>
            );
          })}
          <div style={{ fontSize: 12, color: fillRatio < 0.3 ? '#f59e0b' : fillRatio > 1.0 ? '#ef4444' : '#22c55e', marginTop: 4 }}>
            {fillRatio < 0.3 ? 'Drug may be too small — pocket could fit larger compounds'
              : fillRatio > 1.0 ? 'Drug may be too large for this pocket'
              : `Good size match — drug fills ~${Math.round(fillRatio * 100)}% of pocket volume`}
          </div>
          <div style={{ fontSize: 11, color: '#334155' }}>Volume estimates only — actual fit requires full molecular simulation.</div>
        </div>
      </Section>

      <Section title="Docking Box Coordinates" sub="These coordinates define the search area for AutoDock Vina (downloadable in the report).">
        <div style={{ background: '#080d1a', borderRadius: 6, padding: '10px 12px', fontFamily: 'monospace', fontSize: 12, color: '#64748b', lineHeight: 1.8 }}>
          {box.vina_config_text || 'Docking box not yet computed'}
        </div>
        {box.c1_vs_c4_shift_angstrom != null && (
          <div style={{ fontSize: 12, color: '#475569', marginTop: 6 }}>
            pLDDT weighting shifted pocket centre by <b style={{ color: '#e2e8f0' }}>{box.c1_vs_c4_shift_angstrom} Å</b> compared to unweighted centroid — better accuracy in uncertain regions.
          </div>
        )}
      </Section>

      <Section title="All Pockets — Compare before committing">
        <PocketChart pockets={t2.pockets || []} selectedPocket={selectedPocket} onSelect={onSelect} />
      </Section>
    </div>
  );
}

function PotencySegment({ t3, params }) {
  if (!t3) return <Placeholder />;
  if (t3.note) return <InfoBox>{t3.note}</InfoBox>;

  const prob = t3.ensemble_prob;
  const rank = t3.rank_vs_known;
  const total = t3.n_reference_compounds;
  const pct  = rank && total ? Math.round((1 - rank / total) * 100) : null;
  const drug = params?.drug_input || 'Your drug';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#22c55e">
        AI models trained on <b>{total} compounds</b> from the ChEMBL bioactivity database predict how active {drug} is against this target.
      </InfoBanner>

      <Section title="Activity Prediction">
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <div style={{
            fontSize: 64, fontWeight: 900, lineHeight: 1,
            color: prob >= 0.7 ? '#22c55e' : prob >= 0.5 ? '#f59e0b' : '#ef4444',
          }}>
            {(prob * 100).toFixed(0)}%
          </div>
          <div style={{ fontSize: 14, color: '#64748b', marginTop: 6 }}>predicted activity probability</div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge active={prob >= 0.5}>
              {prob >= 0.7 ? 'Likely Active' : prob >= 0.5 ? 'Possibly Active' : 'Likely Inactive'}
            </StatusBadge>
          </div>
          <div style={{ fontSize: 13, color: '#475569', marginTop: 8 }}>
            Threshold: 50% — compounds above this line are predicted to inhibit the target
          </div>
        </div>

        {/* Activity bar */}
        <div style={{ margin: '8px 0' }}>
          <div style={{ height: 20, background: '#1e293b', borderRadius: 10, overflow: 'hidden', position: 'relative' }}>
            <div style={{
              height: '100%', borderRadius: 10, transition: 'width 0.8s',
              width: `${prob * 100}%`,
              background: `linear-gradient(90deg, ${prob >= 0.5 ? '#22c55e' : '#ef4444'}, ${prob >= 0.5 ? '#4ade80' : '#f87171'})`,
            }} />
            <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 2, height: '80%', background: '#334155' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#334155', marginTop: 3 }}>
            <span>Inactive (0%)</span><span>Threshold (50%)</span><span>Active (100%)</span>
          </div>
        </div>
      </Section>

      <Section title="Rank Among Known Compounds" sub={`How does ${drug} compare to ${total} compounds previously tested against this target?`}>
        {pct != null && (
          <>
            <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
              <Metric label="Rank" value={`#${rank}`} sub={`of ${total} compounds`} />
              <Metric label="Top" value={`${100 - pct}%`} sub="percentile (lower = better)" ok={pct >= 70} />
              <Metric label="Active in dataset" value={`${t3.active_ref_count || '?'}`} sub={`of ${total}`} />
            </div>
            <div style={{ height: 14, background: '#1e293b', borderRadius: 7, overflow: 'hidden', position: 'relative' }}>
              <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg, #ef4444 0%, #f59e0b 50%, #22c55e 100%)', borderRadius: 7 }} />
              <div style={{ position: 'absolute', top: 0, left: `${pct}%`, transform: 'translateX(-50%)', height: '100%', width: 3, background: '#fff', borderRadius: 1 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#334155', marginTop: 3 }}>
              <span>Weakest</span><span style={{ color: '#e2e8f0' }}>← {drug} is here</span><span>Strongest</span>
            </div>
          </>
        )}
      </Section>

      <Section title="Drug vs Best Known Active">
        <AffinityChart
          ensemble_prob={prob}
          drug_name={drug}
          top_reference={t3.top_reference}
          n_total={total}
          active_count={t3.active_ref_count}
        />
      </Section>

      <Section title="Model Agreement" sub="Three different AI models voted on this prediction. High agreement = higher confidence.">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {Object.entries(t3.model_probs || {}).map(([k, v]) => (
            <ModelBadge key={k} name={k.replace('prob_', '').toUpperCase()} prob={v} />
          ))}
        </div>
        <div style={{ fontSize: 12, color: '#334155', marginTop: 8 }}>
          Final score is the average of all models. Agreement between models increases confidence in the prediction.
        </div>
      </Section>
    </div>
  );
}

function SafetySegment({ t4, t2, selectedPocket, onSelect }) {
  if (!t4) return <Placeholder />;
  const admet = t4.admet || {};
  const flags = admet.flags || [];

  const SAFETY_CHECKS = [
    { label: 'GI Absorption',  value: admet.gi_absorption,              pass: admet.gi_absorption === 'High',  neutral: false, explain: 'Can it be absorbed from the digestive system?' },
    { label: 'BBB Penetrant',  value: admet.bbb_penetrant ? 'Yes' : 'No', pass: false, neutral: true,          explain: 'Does it cross into the brain? (often undesirable for antiparasitic drugs)' },
    { label: 'Lipinski Rules', value: admet.lipinski_pass ? '✓ Pass' : `✗ ${admet.lipinski_violations} fail`, pass: admet.lipinski_pass, explain: 'Basic oral drug-likeness (Lipinski Rule of Five)' },
    { label: 'Veber Rules',    value: admet.veber_pass ? '✓ Pass' : '✗ Fail',  pass: admet.veber_pass, explain: 'Oral bioavailability (polar surface area + flexibility)' },
    { label: 'PAINS Alert',    value: admet.pains_flag ? '⚠ Alert' : '✓ Clean', pass: !admet.pains_flag, explain: 'Pan-assay interference — chemicals that fake results in lab tests' },
    { label: 'TPSA',           value: `${admet.tpsa} Å²`,                pass: admet.tpsa <= 140, neutral: false, explain: 'Polar surface area — affects gut and cell-membrane permeability' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <InfoBanner color="#f59e0b">
        Safety check covers 6 key properties. A drug must pass most of these to be viable for human use.
      </InfoBanner>

      <Section title="ADMET Radar" sub="Each axis shows one property. Values inside the grey boundary = within safe limits. Values outside = potential concern.">
        <RadarAdmet admet={admet} />
      </Section>

      <Section title="Safety Checklist">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {SAFETY_CHECKS.map(c => (
            <div key={c.label} style={{
              padding: '9px 11px', borderRadius: 7,
              background: c.neutral ? '#0f172a' : c.pass ? '#052e1614' : '#450a0a18',
              border: `1px solid ${c.neutral ? '#1e293b' : c.pass ? '#22c55e22' : '#ef444422'}`,
            }}>
              <div style={{ fontSize: 11, color: '#475569', marginBottom: 2 }}>{c.label}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: c.neutral ? '#94a3b8' : c.pass ? '#22c55e' : '#ef4444', marginBottom: 2 }}>
                {c.value}
              </div>
              <div style={{ fontSize: 10, color: '#334155', lineHeight: 1.4 }}>{c.explain}</div>
            </div>
          ))}
        </div>
      </Section>

      {flags.length > 0 && (
        <Section title="Flags to Investigate">
          {flags.map((f, i) => <WarningBox key={i}>{f}</WarningBox>)}
        </Section>
      )}

      <Section title="What-If: Different Binding Site?" sub="How would pocket choice affect downstream safety scores?">
        {t2?.pockets ? (
          <>
            <PocketChart pockets={t2.pockets} selectedPocket={selectedPocket} onSelect={onSelect} />
            <div style={{ fontSize: 12, color: '#475569', marginTop: 6 }}>
              Binding site selection affects docking and downstream predictions. Pocket {t2.pockets[0]?.label} has the highest confidence score.
            </div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: '#334155' }}>Pocket data not available.</div>
        )}
      </Section>
    </div>
  );
}

function VerdictSegment({ t4, session, params }) {
  if (!t4) return <Placeholder />;
  const v = t4.verdict;
  const col = v === 'Promising' ? '#22c55e' : v === 'Uncertain' ? '#f59e0b' : '#ef4444';
  const bg  = v === 'Promising' ? '#052e16' : v === 'Uncertain' ? '#1c1000' : '#1a0808';
  const drug = params?.drug_input || 'This drug';
  const target = params?.target?.split(' (')[0] || 'the target';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Big verdict */}
      <div style={{ padding: '20px', borderRadius: 14, background: bg, border: `2px solid ${col}40`, textAlign: 'center' }}>
        <div style={{ fontSize: 11, color: col, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>
          {t4.verdict_confidence} Confidence
        </div>
        <div style={{ fontSize: 36, fontWeight: 900, color: col, marginBottom: 8 }}>{v}</div>
        <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>{t4.verdict_reason}</div>
      </div>

      {/* AI summary */}
      {t4.summary?.length > 0 && (
        <Section title="Plain English Summary" sub="AI-generated explanation of the full analysis">
          {t4.summary.map((line, i) => (
            <p key={i} style={{ fontSize: 14, color: '#94a3b8', margin: '0 0 10px', lineHeight: 1.7 }}>{line}</p>
          ))}
        </Section>
      )}

      {/* Score breakdown */}
      <Section title="What drove this verdict?">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {[
            { label: 'Binding sites detected', val: session.tasks['2']?.result?.n_pockets, unit: 'pocket(s)' },
            { label: 'Top pocket confidence', val: session.tasks['2']?.result?.pockets?.[0]?.plddt_mean?.toFixed(0), unit: '%' },
            { label: 'Predicted activity score', val: session.tasks['3']?.result?.ensemble_prob != null ? `${(session.tasks['3'].result.ensemble_prob * 100).toFixed(0)}%` : '—' },
            { label: 'Drug-likeness', val: t4.admet?.lipinski_pass ? 'Passes Lipinski' : `${t4.admet?.lipinski_violations} Lipinski violation(s)` },
            { label: 'PAINS alert', val: t4.admet?.pains_flag ? 'Yes — investigate' : 'No' },
          ].map(r => (
            <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 6, background: '#0f172a', fontSize: 13 }}>
              <span style={{ color: '#64748b' }}>{r.label}</span>
              <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{r.val}{r.unit ? ` ${r.unit}` : ''}</span>
            </div>
          ))}
        </div>
      </Section>

      {/* Download options */}
      <Section title="Download Your Results">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <DownloadBtn
            onClick={() => exportRun(session.runId)}
            icon="📦" label="Full ZIP Archive"
            sub="JSON results + Markdown report + Vina docking config"
          />
          <DownloadBtn
            onClick={() => window.print()}
            icon="🖨️" label="Print / Save as PDF"
            sub="Uses your browser's print dialog"
          />
        </div>
        <div style={{ fontSize: 11, color: '#334155', marginTop: 8 }}>
          The ZIP archive includes the full Gemini AI narrative, all ADMET properties, pocket coordinates, and ChEMBL comparison data.
        </div>
      </Section>
    </div>
  );
}

// ── Shared small components ────────────────────────────────────────────────────

function Section({ title, sub, children }) {
  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#94a3b8' }}>{title}</div>
        {sub && <div style={{ fontSize: 11, color: '#334155', marginTop: 2 }}>{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function MetricRow({ children }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>{children}</div>;
}

function Metric({ label, value, sub, ok, warn }) {
  const col = ok === true ? '#22c55e' : warn ? '#ef4444' : '#e2e8f0';
  return (
    <div style={{ padding: '10px 12px', borderRadius: 8, background: '#0f172a', border: '1px solid #1e293b' }}>
      <div style={{ fontSize: 10, color: '#475569', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: col, lineHeight: 1.2 }}>{value ?? '—'}</div>
      {sub && <div style={{ fontSize: 10, color: '#334155', marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

function KeyVal({ label, value }) {
  return (
    <div style={{ fontSize: 13 }}>
      <span style={{ color: '#475569' }}>{label}: </span>
      <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{value ?? '—'}</span>
    </div>
  );
}

function RuleRow({ name, val, pass, limit, explain }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '8px 11px', borderRadius: 6,
      background: pass ? '#052e1610' : '#450a0a18',
      border: `1px solid ${pass ? '#22c55e20' : '#ef444428'}`,
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500 }}>{name}</div>
        <div style={{ fontSize: 11, color: '#334155' }}>{explain} · limit: {limit}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginLeft: 12 }}>
        <span style={{ fontSize: 15, fontWeight: 800, color: pass ? '#22c55e' : '#ef4444' }}>{val}</span>
        <span style={{ fontSize: 10, color: pass ? '#22c55e' : '#ef4444', fontWeight: 700 }}>{pass ? '✓ OK' : '✗ Exceeds limit'}</span>
      </div>
    </div>
  );
}

function PocketCard({ pocket, idx, selected, onSelect }) {
  const COLORS = ['#f97316', '#38bdf8', '#4ade80', '#a78bfa'];
  const c = COLORS[idx] || '#94a3b8';
  return (
    <div
      onClick={() => onSelect(idx)}
      style={{
        padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
        border: `1.5px solid ${selected ? c : '#1e293b'}`,
        background: selected ? c + '12' : '#0f172a',
        transition: 'all 0.15s',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: c }} />
          <span style={{ fontSize: 14, fontWeight: 700, color: selected ? c : '#e2e8f0' }}>Pocket {pocket.label}</span>
          {selected && <span style={{ fontSize: 10, background: c, color: '#000', padding: '1px 6px', borderRadius: 10, fontWeight: 700 }}>Selected</span>}
        </div>
        <span style={{ fontSize: 12, color: pocket.is_phantom ? '#ef4444' : '#22c55e' }}>
          {pocket.is_phantom ? 'Low confidence' : 'Reliable'}
        </span>
      </div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>{pocket.description}</div>
      <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
        <KeyVal label="Confidence" value={`${pocket.plddt_mean?.toFixed(0)}%`} />
        <KeyVal label="V2 Score" value={pocket.v2_score?.toFixed(1)} />
        <KeyVal label="Size" value={`${pocket.size} res.`} />
      </div>
    </div>
  );
}

function InfoBanner({ color, children }) {
  return (
    <div style={{ padding: '10px 14px', borderRadius: 8, background: color + '0f', border: `1px solid ${color}30`, fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>
      {children}
    </div>
  );
}

function StatusBadge({ active, children }) {
  return (
    <span style={{
      display: 'inline-block', padding: '5px 16px', borderRadius: 20,
      background: active ? '#052e16' : '#1a0808',
      color: active ? '#22c55e' : '#ef4444',
      fontSize: 14, fontWeight: 700,
    }}>{children}</span>
  );
}

function ModelBadge({ name, prob }) {
  return (
    <div style={{ padding: '6px 12px', borderRadius: 8, background: '#0f172a', border: '1px solid #1e293b', textAlign: 'center' }}>
      <div style={{ fontSize: 10, color: '#475569' }}>{name}</div>
      <div style={{ fontSize: 16, fontWeight: 800, color: prob >= 0.5 ? '#22c55e' : '#ef4444' }}>
        {(prob * 100).toFixed(0)}%
      </div>
    </div>
  );
}

function WarningBox({ children }) {
  return (
    <div style={{ fontSize: 12, color: '#fbbf24', background: '#1c1500', border: '1px solid #78350f40', borderRadius: 6, padding: '7px 11px', marginBottom: 4 }}>
      ⚠ {children}
    </div>
  );
}

function InfoBox({ children }) {
  return (
    <div style={{ fontSize: 13, color: '#64748b', background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, padding: '12px 14px' }}>
      {children}
    </div>
  );
}

function LoadingCard({ label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderRadius: 8, background: '#0f172a', border: '1px solid #1e293b', marginBottom: 12 }}>
      <Spinner />
      <span style={{ fontSize: 13, color: '#64748b' }}>{label}</span>
    </div>
  );
}

function Placeholder() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px', borderRadius: 8, background: '#0f172a', border: '1px dashed #1e293b', color: '#334155', fontSize: 13 }}>
      <Spinner />  Waiting for analysis to complete…
    </div>
  );
}

function DownloadBtn({ onClick, icon, label, sub }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 8,
      background: '#0f172a', border: '1px solid #1e293b', cursor: 'pointer', textAlign: 'left',
    }}>
      <span style={{ fontSize: 22 }}>{icon}</span>
      <div>
        <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 700 }}>{label}</div>
        <div style={{ fontSize: 11, color: '#475569' }}>{sub}</div>
      </div>
    </button>
  );
}

function SegmentDots({ segments, active }) {
  const idx = segments.findIndex(s => s.id === active);
  return (
    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
      {segments.map((s, i) => (
        <div key={s.id} style={{
          width: i === idx ? 18 : 6, height: 6, borderRadius: 3,
          background: i < idx ? '#22c55e' : i === idx ? s.color : '#1e293b',
          transition: 'all 0.25s',
        }} />
      ))}
    </div>
  );
}

function RunningPill() {
  return (
    <span style={{ fontSize: 10, color: '#3b82f6', background: '#0c1e3d', padding: '2px 8px', borderRadius: 10, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
      <Spinner size={8} /> Running
    </span>
  );
}

function ErrorPill({ msg }) {
  return (
    <span title={msg} style={{ fontSize: 10, color: '#ef4444', background: '#1a0808', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>
      ✗ Error
    </span>
  );
}

function Spinner({ size = 14 }) {
  return (
    <div style={{
      width: size, height: size,
      border: `${Math.max(1, size / 7)}px solid #1e293b`,
      borderTop: `${Math.max(1, size / 7)}px solid #3b82f6`,
      borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0,
    }} />
  );
}

function navBtn(primary, disabled) {
  return {
    padding: '9px 18px', borderRadius: 8, border: 'none', flexShrink: 0,
    background: disabled ? '#1e293b' : primary ? '#0ea5e9' : '#1e3a5f',
    color: disabled ? '#334155' : '#fff',
    cursor: disabled ? 'default' : 'pointer',
    fontWeight: 700, fontSize: 13,
    transition: 'all 0.15s',
    whiteSpace: 'nowrap',
  };
}
