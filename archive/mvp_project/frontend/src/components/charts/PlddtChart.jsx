import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ResponsiveContainer } from 'recharts';

export function PlddtChart({ distribution }) {
  if (!distribution) return null;

  const data = [
    { name: '≥90\n(Very High)', label: 'Very High', pct: distribution.very_high, color: '#22c55e' },
    { name: '70–90\n(High)',    label: 'High',       pct: distribution.high,      color: '#84cc16' },
    { name: '50–70\n(Medium)', label: 'Medium',      pct: distribution.medium,    color: '#f59e0b' },
    { name: '<50\n(Low)',       label: 'Low',         pct: distribution.low,       color: '#ef4444' },
  ];

  return (
    <div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
        Structural confidence breakdown (higher = more reliable)
      </div>
      <ResponsiveContainer width="100%" height={130}>
        <BarChart data={data}>
          <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={v => `${v}%`} tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} width={32} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }}
            formatter={(v) => [`${v.toFixed(1)}% of residues`]}
            labelStyle={{ color: '#e2e8f0' }}
          />
          <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
