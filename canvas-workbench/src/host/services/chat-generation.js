// 只记录聊天图像工具实际写盘的结果。一个批次持有独立的剩余张数，
// 网络错误、用户取消或重复清理都只释放自己的占位。
import { randomUUID } from 'node:crypto';

const batches = new Map();
const completed = [];
const CHAT_GENERATION_COMPLETED_MAX = 50;
let legacyActive = 0;
const projectKey = path => {
  const normalized = String(path || '').replace(/\\/g, '/').replace(/\/+$/, '');
  return /^[a-z]:/i.test(normalized) || normalized.startsWith('//') ? normalized.toLowerCase() : normalized;
};

export function beginChatGeneration(context, count = 1) {
  if (!context) { legacyActive++; return; }
  const batchId = randomUUID();
  const total = Number.isSafeInteger(count) && count > 0 ? count : 1;
  batches.set(batchId, { batchId, sessionId: String(context.sessionId || ''), project: String(context.project || ''), total, index: 0, imageSize: context.imageSize || '', startedAt: Date.now() });
  return batchId;
}

export function endChatGeneration(batchId) {
  if (batchId === undefined) legacyActive = Math.max(0, legacyActive - 1);
  else batches.delete(batchId);
}

// 同一步完成进度更新与产出登记。仅附件可用时也要释放占位，但不能伪造文件路径。
export function noteChatGenerationCompleted(path, batchId) {
  const batch = batches.get(batchId);
  if (batchId !== undefined && !batch) return;
  if (batch) {
    batch.index++;
    if (batch.index >= batch.total) batches.delete(batchId);
  }
  const at = Date.now();
  if (path) completed.push({ path, at, ...batch });
  if (batch) batch.startedAt = at;
  if (completed.length > CHAT_GENERATION_COMPLETED_MAX) completed.shift();
}

export function chatGenerationStatus(filter = {}) {
  const global = filter.sessionId === undefined && filter.project === undefined;
  const sessionId = String(filter.sessionId || '');
  const project = projectKey(filter.project);
  const matches = item => global || (item.sessionId === sessionId && (!item.project || projectKey(item.project) === project));
  let active = global ? legacyActive : 0;
  const slots = [];
  for (const batch of batches.values()) if (matches(batch)) {
    active += batch.total - batch.index;
    // Only the first outstanding item of a serial request has started.
    for (let i = batch.index; i < batch.total; ++i) slots.push({
      batchId: batch.batchId, index: i + 1, total: batch.total, imageSize: batch.imageSize,
      queued: i !== batch.index, startedAt: i === batch.index ? batch.startedAt : 0
    });
  }
  return { active, slots, completed: completed.filter(matches).map(item => ({ ...item })) };
}
