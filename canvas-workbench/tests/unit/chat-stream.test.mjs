import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { imageProviders } from '../../src/providers/image-engine.js';
import { readImageEngineSettings, writeImageEngineSettings } from '../../src/host/services/image-engine-settings.js';
import { chatGenerationStatus } from '../../src/host/services/chat-generation.js';

// 在装有 SDK 的工作区验证实际 defineTool。独立源码测试仅替换 DSH 的两个可选 peer。
const routerURL = new URL('../../lib/chat-image-router.js', import.meta.url);
async function router() {
  try { return await import(routerURL); }
  catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.includes('@deepseek-ai/')) throw error;
    const source = (await readFile(routerURL, 'utf8'))
      .replace("import { defineTool } from '@deepseek-ai/dsh-tools';", 'const defineTool = value => value;')
      .replace("import { createUserMessage } from '@deepseek-ai/dsh-llm';", 'const createUserMessage = value => value;')
      .replace(/from '(\.\.?\/[^']+)'/g, (_, path) => "from '" + new URL(path, routerURL).href + "'");
    return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  }
}

async function fixture(t, count, generate) {
  const { installChatImageRouter } = await router();
  const directory = await mkdtemp(join(tmpdir(), 'chat-stream-'));
  const previous = process.env.DSH_HOME;
  const providers = imageProviders.list();
  process.env.DSH_HOME = directory;
  t.after(async () => {
    providers.forEach(p => imageProviders.register(p));
    if (previous === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previous;
    await rm(directory, { recursive: true, force: true });
  });
  const scope = { sessionId: directory.split(/[\\/]/).pop(), project: directory };
  const status = () => chatGenerationStatus(scope);
  const messages = [], events = [], inputs = [], controller = new AbortController();
  const agent = { id: 'test-agent', session: { id: scope.sessionId }, ctx: { tools: { register(t) { tool = t; return () => {}; } } } };
  let tool;
  const ctx = { agents: { list: () => [agent], get: () => agent }, tools: { get() {} }, on() {}, effect() {},
    attachments: { async saveImage({ data }) {
      return { attachmentId: 'unit-' + messages.length, bytes: data.length, width: 1, height: 1 };
    } } };
  // 两个提供方均替换，保证测试绝不调用真实服务。
  for (const { id } of providers) imageProviders.register({ id, async generate(args) {
    inputs.push({ at: Date.now(), active: status().active, messages: messages.length, count: args.settings.imageCount });
    return generate(inputs.length);
  } });
  await writeImageEngineSettings({ engine: 'api', imageCount: count });
  installChatImageRouter(ctx, () => ({ designMode: true, ...scope }));
  const run = patch => tool.execute({ prompt: 'mock', output_path: 'test.png', ...patch }, {
    agent, signal: controller.signal,
    async deferContext(message) {
      messages.push(message);
      const snapshot = status();
      events.push({ remaining: snapshot.active, data: (await readFile(snapshot.completed.at(-1).path)).toString() });
    }
  });
  return { run, messages, inputs, events, status, controller, tool };
}

test('5 张逐张落盘和推送，前一张已读回才发下一次请求，1.2 秒串行限速', async t => {
  const f = await fixture(t, 1, n => Buffer.from('image-' + n));
  const result = await f.run({ image_count: 5 });
  assert.equal(result.imageCount, 5);
  assert.equal((await readImageEngineSettings()).imageCount, 1);
  assert.deepEqual(f.inputs.map(i => i.active), [5,4,3,2,1]);
  assert.deepEqual(f.inputs.map(i => i.messages), [0,1,2,3,4]);
  assert.ok(f.inputs.every((e, i) => e.count === 1 && (!i || e.at - f.inputs[i-1].at >= 1150)));
  assert.deepEqual(f.events.map(e => e.remaining), [4,3,2,1,0]);
  assert.deepEqual(f.events.map(e => e.data), ['image-1','image-2','image-3','image-4','image-5']);
  const rows = f.status().completed;
  assert.equal(new Set(rows.map(item => item.path)).size, 5);
  assert.equal(new Set(rows.map(item => item.batchId)).size, 1);
  assert.deepEqual(rows.map(item => item.index), [1,2,3,4,5]);
});

test('中途失败保留已有结果，清理剩余占位，不自动重发整批', async t => {
  const f = await fixture(t, 5, n => { if (n > 1) throw new Error('offline'); return Buffer.from('first'); });
  const result = await f.run();
  assert.equal(result.partial, true);
  assert.equal(result.imageCount, 1);
  assert.match(result.notice, /1\/5/);
  assert.equal(f.inputs.length, 2);
  assert.equal(f.status().active, 0);
  assert.equal(f.status().completed.length, 1);
  assert.equal(f.messages.length, 1);
});

test('单次覆盖为 1 不产生 5×5，网关额外返回时不重复计数，非法值拒绝', async t => {
  const f = await fixture(t, 5, () => [Buffer.from('one'), Buffer.from('extra')]);
  await assert.rejects(f.run({ image_count: 3 }), /单次出图数量|image_count/);
  await f.run({ image_count: 1 });
  assert.equal(f.messages.length, 1);
  assert.equal(f.inputs.length, 1);
  assert.equal((await readImageEngineSettings()).imageCount, 5);
  assert.equal(f.status().active, 0);
});

test('主动取消保留已经推送的图片，后续请求不再发出', async t => {
  const f = await fixture(t, 5, () => Buffer.from('saved'));
  const pending = f.run();
  for (let attempt = 0; attempt < 100 && !f.messages.length; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    if (f.inputs.length > 1) break;
  }
  f.controller.abort();
  await assert.rejects(pending);
  assert.equal(f.inputs.length, 1);
  assert.equal(f.status().active, 0);
  assert.equal(f.status().completed.length, 1);
});
