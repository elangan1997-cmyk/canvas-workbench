// Wall time per stage, not the sum of overlapping workers. Persisted with the
// task so UI and automation consumers see the same evidence.
export function beginLayerTiming(task, now = Date.now()) {
  if (task.performance?.endedAt != null) task.performanceHistory = [...(task.performanceHistory || []), task.performance].slice(-10);
  task.performance = { startedAt: now, endedAt: null, totalMs: 0, stageMs: {},
    stage: task.stage || 'prepare', lastAt: now, initialImageRequests: task.generationAttempts || 0, imageRequests: 0 };
}
export function advanceLayerTiming(task, now = Date.now()) {
  const p = task.performance;
  if (!p || p.endedAt !== null) return;
  p.stageMs[p.stage] = (p.stageMs[p.stage] || 0) + Math.max(0, now - p.lastAt);
  p.lastAt = now; p.stage = task.stage || 'prepare';
  p.totalMs = Math.max(0, now - p.startedAt);
  p.imageRequests = Math.max(0, (task.generationAttempts || 0) - p.initialImageRequests);
}
export function finishLayerTiming(task, now = Date.now()) {
  advanceLayerTiming(task, now);
  if (task.performance) task.performance.endedAt = now;
}
