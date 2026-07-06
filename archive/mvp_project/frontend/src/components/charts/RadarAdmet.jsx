import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, Tooltip } from 'recharts';

export function RadarAdmet({ admet }) {
  if (!admet) return null;

  // Each value normalized 0-1 where 1 = at the Lipinski limit (ideal < 1)
  const data = [
    { prop: 'MW',    full: 'Mol. Weight',   val: Math.min((admet.mw || 0) / 500, 1.5),          limit: 'Max 500 Da',        actual: `${admet.mw} Da`    },
    { prop: 'LogP',  full: 'Lipophilicity', val: Math.min(Math.max(admet.logp || 0, 0) / 5, 1.5), limit: 'Max 5.0',           actual: admet.logp           },
    { prop: 'HBD',   full: 'H-Bond Donors', val: Math.min((admet.hbd || 0) / 5, 1.5),            limit: 'Max 5',             actual: admet.hbd            },
    { prop: 'HBA',   full: 'H-Bond Accept.', val: Math.min((admet.hba || 0) / 10, 1.5),           limit: 'Max 10',            actual: admet.hba            },
    { prop: 'TPSA',  full: 'Polar Surface',  val: Math.min((admet.tpsa || 0) / 140, 1.5),         limit: 'Max 140 Å²',        actual: `${admet.tpsa} Å²`  },
    { prop: 'RotB',  full: 'Flexibility',    val: Math.min((admet.rotatable_bonds || 0) / 10, 1.5), limit: 'Max 10 bonds',     actual: admet.rotatable_bonds},
  ];

  return (
    <div>
      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
        Drug-likeness profile — stay inside the safe zone (score &lt;1.0 per axis)
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <RadarChart data={data}>
          <PolarGrid stroke="#1e293b" />
          <PolarAngleAxis dataKey="prop" tick={{ fill: '#94a3b8', fontSize: 11 }} />
          <Radar dataKey="val" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.25} strokeWidth={2} dot />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }}
            formatter={(v, _, { payload }) => [
              `${payload.actual}  (limit: ${payload.limit})`,
              payload.full,
            ]}
          />
        </RadarChart>
      </ResponsiveContainer>
      <div style={{ fontSize: 10, color: '#334155', textAlign: 'center' }}>
        Values beyond 1.0 fail Lipinski/Veber rules
      </div>
    </div>
  );
}
