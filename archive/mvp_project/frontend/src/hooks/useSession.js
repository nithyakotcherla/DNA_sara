import { useState, useCallback, useRef, useEffect } from 'react';
import { startRun, getState, approveTask, updateParams, executeTask } from '../api';

const INITIAL_STATE = {
  runId: null,
  stage: 1,
  status: 'idle',
  params: {},
  tasks: {
    '1': { status: 'pending', result: null, approved: false },
    '2': { status: 'pending', result: null, approved: false },
    '3': { status: 'pending', result: null, approved: false },
    '4': { status: 'pending', result: null, approved: false },
  },
  launched: {},
  error: null,
};

export function useSession() {
  const [session, setSession] = useState(INITIAL_STATE);
  const sessionRef = useRef(session);
  useEffect(() => { sessionRef.current = session; }, [session]);

  const _launch = useCallback((runId, taskNum) => {
    setSession(s => ({ ...s, launched: { ...s.launched, [String(taskNum)]: true } }));
    return executeTask(runId, taskNum);
  }, []);

  const start = useCallback(async (params) => {
    setSession(s => ({ ...s, status: 'starting', error: null }));
    try {
      const { run_id } = await startRun(params);
      const state = await getState(run_id);
      setSession({ ...state, runId: run_id, launched: { '1': true }, error: null });
      await executeTask(run_id, 1);
      return run_id;
    } catch (e) {
      setSession(s => ({ ...s, status: 'error', error: e.message }));
      throw e;
    }
  }, []);

  const approve = useCallback(async (taskNum) => {
    const cur = sessionRef.current;
    if (!cur.runId) return;
    if (cur.tasks[String(taskNum)]?.approved) return;

    const { session: updated } = await approveTask(cur.runId, taskNum);
    setSession(s => {
      const mergedTasks = { ...updated.tasks };
      const safe = new Set(['running', 'awaiting_review', 'approved', 'error']);
      for (const k of Object.keys(s.tasks)) {
        if (safe.has(s.tasks[k]?.status)) mergedTasks[k] = s.tasks[k];
      }
      return { ...s, ...updated, tasks: mergedTasks, runId: s.runId, launched: s.launched };
    });

    // Sequential: auto-execute next task after approval
    const next = taskNum + 1;
    if (next <= 4) {
      await _launch(cur.runId, next);
    }
  }, [_launch]);

  const modifyParams = useCallback(async (taskNum, params) => {
    if (!session.runId) return;
    const { session: updated } = await updateParams(session.runId, taskNum, params);
    setSession(s => ({ ...s, ...updated, runId: s.runId, launched: s.launched }));
    await _launch(session.runId, taskNum);
  }, [session.runId, _launch]);

  const updateTaskState = useCallback((event) => {
    setSession(s => {
      const key = String(event.task);
      const tasks = { ...s.tasks };
      const task = { ...(tasks[key] || {}) };
      if (event.type === 'task_started') task.status = 'running';
      if (event.type === 'task_progress') task.progress = event.message;
      if (event.type === 'task_complete') {
        task.status = 'awaiting_review';
        task.result = event.result;
        task.progress = null;
      }
      if (event.type === 'task_error') {
        task.status = 'error';
        task.error = event.error;
      }
      tasks[key] = task;
      return { ...s, tasks };
    });
  }, []);

  return { session, start, approve, modifyParams, updateTaskState };
}
