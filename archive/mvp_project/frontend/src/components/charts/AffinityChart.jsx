import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ReferenceLine, ResponsiveContainer } from 'recharts';

export function AffinityChart({ ensemble_prob, drug_name, top_reference, n_total, active_count }) {
  if (ensemble_prob == null) return null;

  const data = [
    { name: drug_name || 'Your drug', prob: ensemble_prob, isUser: true },
    top_reference ? { name: 'Best known active', prob: top_reference.prob, isUser: false } : null,
  ].filter(Boolean);

  return (
    <div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
        Predicted activity vs best known compound ({n_total} total tested)
      </div>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={data} layout="vertical" margin={{ left: 8 }}>
          <XAxis type="number" domain={[0, 1]} tickFormatter={v => `${(v * 100).toFixed(0)}%`}
            tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={100}
            tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }}
            formatter={(v) => [`${(v * 100).toFixed(1)}% activity probability`]}
            labelStyle={{ color: '#e2e8f0' }}
          />
          <ReferenceLine x={0.5} stroke="#475569" strokeDasharray="4 4" />
          <Bar dataKey="prob" radius={[0, 4, 4, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.isUser ? (d.prob >= 0.5 ? '#22c55e' : '#ef4444') : '#38bdf8'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 11, color: '#64748b' }}>
        <span>Active threshold: 50%</span>
        {active_count != null && <span>Active in dataset: {active_count}/{n_total}</span>}
      </div>
    </div>
  );
}
