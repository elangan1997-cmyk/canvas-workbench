import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestedChatImageSize } from '../../src/providers/image-engine.js';
import {
  beginChatGeneration, endChatGeneration, noteChatGenerationCompleted, chatGenerationStatus
} from '../../src/host/services/chat-generation.js';

test('chat-generation: active 计数随 begin/end 增减,并发的快照互不干扰', async () => {
  assert.equal(chatGenerationStatus().active >= 0, true);
  beginChatGeneration();
  beginChatGeneration();
  const snap = chatGenerationStatus();
  assert.ok(snap.active >= 2, `active 应至少为 2,实际 ${snap.active}`);
  // 快照返回的是浅拷贝,调用方改不动内部状态
  snap.active = 0;
  assert.ok(chatGenerationStatus().active >= 2);
  endChatGeneration();
  endChatGeneration();
  assert.equal(chatGenerationStatus().active, 0);
});

test('chat-generation: end 下限为 0,重复结束不会出现负数', () => {
  endChatGeneration();
  endChatGeneration();
  assert.equal(chatGenerationStatus().active, 0);
});

test('聊天占位尺寸优先使用已选画幅，自动模式依次读取提示词和用户原话', () => {
  const messages = [{ role: 'user', content: '用这只瓶子做 2：3 的海报' }];
  const auto = { imageSize: 'auto' };
  assert.equal(requestedChatImageSize({ imageSize: '960x1280' }, '生成 16:9 海报', messages), '960x1280');
  assert.equal(requestedChatImageSize(auto, '生成 1080×1920 海报', messages), '1080x1920');
  assert.equal(requestedChatImageSize(auto, '换成银色背景', messages), '200x300');
  assert.equal(requestedChatImageSize(auto, '换成银色背景', [...messages, { role: 'user', content: '比例自动' }]), '');
  assert.equal(requestedChatImageSize(auto, '生成海报'), '');
});

test('串行批次只有当前一张计时，交接后沿用原序号并重置起点', t => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const scope = { sessionId: 'serial', project: '/海报', imageSize: '1024x1536' };
  const batchId = beginChatGeneration(scope, 3);
  t.after(() => endChatGeneration(batchId));
  const status = () => chatGenerationStatus(scope);
  const slot = (index, startedAt) => ({
    batchId, index, total: 3, imageSize: scope.imageSize, queued: startedAt === 0, startedAt
  });
  const snapshot = status();
  assert.deepEqual(snapshot.slots, [slot(1, 1000), slot(2, 0), slot(3, 0)]);
  now = 8000;
  noteChatGenerationCompleted('/one.png', batchId);
  assert.equal(status().active, 2);
  assert.deepEqual(status().slots, [slot(2, 8000), slot(3, 0)]);
  assert.equal(snapshot.slots[1].queued, true);
  assert.equal(status().completed[0].startedAt, 1000);
  now = 12000;
  noteChatGenerationCompleted('', batchId);
  assert.deepEqual(status().slots, [slot(3, 12000)]);
  noteChatGenerationCompleted('/three.png', batchId);
  assert.equal(status().active, 0);
  assert.deepEqual(status().slots, []);
  assert.deepEqual(status().completed.map(item => item.index), [1, 3]);
});

test('同一画布的并行批次各有一个进行中占位，取消、迟到回调不影响另一批', t => {
  const scope = { sessionId: 'parallel', project: '/海报' };
  const portrait = beginChatGeneration({ ...scope, imageSize: '1024x1536' }, 2);
  const wide = beginChatGeneration({ ...scope, imageSize: '1920x1080' }, 2);
  t.after(() => { endChatGeneration(portrait); endChatGeneration(wide); });
  const before = chatGenerationStatus(scope).slots;
  assert.equal(before.length, 4);
  for (const [id, size] of [[portrait, '1024x1536'], [wide, '1920x1080']]) {
    const slots = before.filter(s => s.batchId === id);
    assert.deepEqual(slots.map(s => [s.imageSize, s.queued]), [[size, false], [size, true]]);
  }
  endChatGeneration(portrait);
  noteChatGenerationCompleted('/late.png', portrait);
  assert.deepEqual(chatGenerationStatus(scope), {
    active: 2, slots: before.filter(s => s.batchId === wide), completed: []
  });
  endChatGeneration(wide);
  assert.deepEqual(chatGenerationStatus(scope).slots, []);
});

test('chat-generation: 完成路径登记为环形列表,上限 50 条', () => {
  // 先读当前长度,再灌 60 条,验证裁剪
  for (let i = 0; i < 60; i += 1) noteChatGenerationCompleted(`/tmp/gen-${i}.png`);
  const { completed } = chatGenerationStatus();
  assert.equal(completed.length, 50);
  assert.equal(completed[completed.length - 1].path, '/tmp/gen-59.png');
  assert.equal(typeof completed[0].at, 'number');
  assert.equal(completed[0].path.startsWith('/tmp/gen-'), true);
  // 完成列表同样防篡改
  completed.length = 0;
  assert.equal(chatGenerationStatus().completed.length, 50);
});

test('按会话和画布隔离批次，未绑定结果仅补给同一会话，重复结束不扣其他批次', () => {
  const first = { sessionId: 'a', project: 'C:\\Work\\画布' };
  const second = { sessionId: 'b', project: first.project };
  const another = { sessionId: 'a', project: '/other' };
  const loose = { sessionId: 'a', project: '' };
  const active = beginChatGeneration(first, 5);
  const other = beginChatGeneration(second, 2);
  const free = beginChatGeneration(loose, 1);
  assert.equal(chatGenerationStatus({ sessionId: 'a', project: 'c:/work/画布/' }).active, 6);
  assert.equal(chatGenerationStatus(another).active, 1);
  assert.equal(chatGenerationStatus(second).active, 2);
  noteChatGenerationCompleted('/first.png', active);
  noteChatGenerationCompleted('/unbound.png', free);
  noteChatGenerationCompleted('/duplicate.png', free);
  const snapshot = chatGenerationStatus(first);
  assert.equal(snapshot.active, 4);
  assert.deepEqual(snapshot.completed.map(i => i.path), ['/first.png', '/unbound.png']);
  snapshot.completed[0].path = 'tampered';
  assert.equal(chatGenerationStatus(first).completed[0].path, '/first.png');
  assert.deepEqual(chatGenerationStatus(another).completed.map(i => i.path), ['/unbound.png']);
  assert.equal(chatGenerationStatus(second).completed.length, 0);
  endChatGeneration(active); endChatGeneration(active);
  assert.equal(chatGenerationStatus(second).active, 2);
  noteChatGenerationCompleted('', other);
  assert.equal(chatGenerationStatus(second).active, 1);
  assert.equal(chatGenerationStatus(second).completed.length, 0);
  endChatGeneration(other);
  assert.equal(chatGenerationStatus().active, 0);
});

test('状态接口支持空项目、含空格项目与旧版无查询调用', async () => {
  const { register } = await import('../../src/host/routes/health.routes.js');
  let route;
  register({ add(spec, handler) { if (spec.path.endsWith('/generation-status')) route = handler; } }, {});
  const get = async query => {
    let payload;
    await route({}, { writeHead() {}, end(body) { payload = JSON.parse(body); } }, { query, CORS: {} });
    return payload;
  };
  const scope = { sessionId: 'query-1', project: '/画布 demo' };
  const id = beginChatGeneration(scope, 2);
  noteChatGenerationCompleted('/q.png', id);
  assert.equal((await get(new URLSearchParams(scope).toString())).active, 1);
  assert.equal((await get('sessionId=query-1&project=')).active, 0);
  assert.equal((await get('sessionId=query-2&project=')).completed.length, 0);
  assert.equal((await get('')).active, 1);
  endChatGeneration(id);
});
