import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ResponsiveContainer } from 'recharts';

const COLORS = ['#f97316', '#38bdf8', '#4ade80', '#a78bfa'];

export function PocketChart({ pockets, selectedPocket, onSelect }) {
  if (!pockets?.length) return null;

  const data = pockets.map((p, i) => ({
    name: `Pocket ${p.label || String.fromCharCode(65 + i)}`,
    score: p.v2_score || 0,
    confidence: p.plddt_mean || 0,
    phantom: p.is_phantom,
    idx: i,
  }));

  return (
    <div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>
        Binding score per pocket — click a bar to select
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={data} onClick={(e) => e?.activePayload && onSelect(e.activePayload[0].payload.idx)}>
          <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#475569', fontSize: 10 }} axisLine={false} tickLine={false} width={28} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }}
            formatter={(v, n) => [v.toFixed(2), n === 'score' ? 'V2 Score' : 'Confidence %']}
            labelStyle={{ color: '#e2e8f0' }}
          />
          <Bar dataKey="score" radius={[4, 4, 0, 0]} cursor="pointer">
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={i === selectedPocket ? COLORS[i] : COLORS[i] + '60'}
                stroke={i === selectedPocket ? COLORS[i] : 'none'}
                strokeWidth={2}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        {data.map((d, i) => (
          <button
            key={i}
            onClick={() => onSelect(i)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px',
              borderRadius: 6, border: `1px solid ${i === selectedPocket ? COLORS[i] : '#1e293b'}`,
              background: i === selectedPocket ? COLORS[i] + '20' : 'transparent',
              cursor: 'pointer', fontSize: 12, color: '#e2e8f0',
            }}
          >
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: COLORS[i] }} />
            <span style={{ fontWeight: i === selectedPocket ? 700 : 400 }}>
              Pocket {d.name.split(' ')[1]}
            </span>
            <span style={{ color: '#64748b' }}>{d.confidence.toFixed(0)}% conf</span>
            {d.phantom && <span style={{ color: '#ef4444', fontSize: 10 }}>low-conf</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
