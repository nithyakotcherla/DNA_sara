const BASE = '';

export async function startRun(params) {
  const r = await fetch(`${BASE}/run/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error(err.detail || `Start failed (${r.status})`);
  }
  return r.json();
}

export async function getState(runId) {
  const r = await fetch(`${BASE}/run/${runId}/state`);
  if (!r.ok) throw new Error(`getState failed: ${r.status}`);
  return r.json();
}

export async function approveTask(runId, taskNum) {
  const r = await fetch(`${BASE}/run/${runId}/task/${taskNum}/approve`, { method: 'POST' });
  if (!r.ok) throw new Error(`approveTask failed: ${r.status}`);
  return r.json();
}

export async function updateParams(runId, taskNum, params) {
  const r = await fetch(`${BASE}/run/${runId}/task/${taskNum}/params`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params }),
  });
  if (!r.ok) throw new Error(`updateParams failed: ${r.status}`);
  return r.json();
}

export async function executeTask(runId, taskNum) {
  const r = await fetch(`${BASE}/run/${runId}/task/${taskNum}/execute`, { method: 'POST' });
  if (!r.ok) throw new Error(`executeTask failed: ${r.status}`);
  return r.json();
}

export async function exportRun(runId) {
  const r = await fetch(`${BASE}/run/${runId}/export`, { method: 'POST' });
  if (!r.ok) throw new Error(`exportRun failed: ${r.status}`);
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ntdscout_${runId.slice(0, 8)}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
