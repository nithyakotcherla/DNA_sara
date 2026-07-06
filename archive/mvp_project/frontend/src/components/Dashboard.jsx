export function Dashboard({ session }) {
  const { tasks, params } = session;

  const t1 = tasks['1']?.result;
  const t2 = tasks['2']?.result;
  const t3 = tasks['3']?.result;
  const t4 = tasks['4']?.result;

  const verdictColor = t4?.verdict === 'Promising' ? '#22c55e'
    : t4?.verdict === 'Uncertain' ? '#f59e0b'
    : t4?.verdict ? '#ef4444'
    : '#64748b';

  const metrics = [
    { label: 'Target', value: params?.target?.split(' (')[0] || '—' },
    { label: 'Drug', value: t1?.drug?.name || params?.drug_input || '—' },
    { label: 'Pockets', value: t2 ? `${t2.n_pockets}` : '—' },
    { label: 'Phantom', value: t2 ? `${t2.n_phantom}` : '—' },
    { label: 'Affinity', value: t3?.ensemble_prob != null ? `p=${t3.ensemble_prob.toFixed(2)}` : '—' },
    { label: 'Verdict', value: t4?.verdict || '—', color: verdictColor },
  ];

  return (
    <div style={{
      display: 'flex', gap: 16, flexWrap: 'wrap',
      background: '#0f172a', borderRadius: 12, padding: '12px 20px',
      marginBottom: 20, border: '1px solid #1e293b',
    }}>
      {metrics.map(m => (
        <div key={m.label} style={{ minWidth: 90 }}>
          <div style={{ color: '#334155', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {m.label}
          </div>
          <div style={{ color: m.color || '#e2e8f0', fontWeight: 700, fontSize: 16, marginTop: 2, wordBreak: 'break-word' }}>
            {m.value}
          </div>
        </div>
      ))}
    </div>
  );
}
