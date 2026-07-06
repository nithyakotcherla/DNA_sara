export function StepTimeline({ steps, currentStep, onStepClick }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 0,
      padding: '12px 16px', overflowX: 'auto',
      background: '#080d1a', borderBottom: '1px solid #1e293b',
    }}>
      {steps.map((s, i) => {
        const done = s.id < currentStep;
        const active = s.id === currentStep;
        const locked = s.id > currentStep;
        return (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
            <button
              onClick={() => !locked && onStepClick && onStepClick(s.id)}
              title={s.label}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                background: 'none', border: 'none', cursor: locked ? 'default' : 'pointer',
                padding: '2px 4px',
              }}
            >
              <div style={{
                width: 30, height: 30, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: done ? 14 : 12, fontWeight: 700,
                background: active ? '#0ea5e9' : done ? '#22c55e' : '#1e293b',
                color: locked ? '#334155' : '#fff',
                border: active ? '2px solid #38bdf8' : done ? '2px solid #22c55e' : '2px solid #334155',
                transition: 'all 0.2s',
                boxShadow: active ? '0 0 12px #0ea5e940' : 'none',
              }}>
                {done ? '✓' : s.icon || s.id}
              </div>
              <span style={{
                fontSize: 9, color: active ? '#38bdf8' : done ? '#22c55e' : '#334155',
                maxWidth: 52, textAlign: 'center', lineHeight: 1.2, whiteSpace: 'nowrap',
                overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {s.label}
              </span>
            </button>
            {i < steps.length - 1 && (
              <div style={{
                width: 24, height: 2, flexShrink: 0, margin: '0 0 12px',
                background: steps[i + 1].id <= currentStep ? '#22c55e' : '#1e293b',
                transition: 'background 0.3s',
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}
