import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/automation.routes.js';
import { createCanvasAutomation } from '../../src/host/services/canvas-automation.js';
import { automationToolSpec, installCanvasAutomationTool } from '../../src/host/services/canvas-automation-tool.js';
import { canvasControl } from '../../src/host/services/canvas-control.js';

const sessionId = 'chat-a';
const context = { sessionId, project: join(tmpdir(), 'control-fixture'), designMode: true };
const state = { op: 'state' };
const request = { action: 'control', steps: [state] };
const execution = signal => ({ agent: { session: { id: sessionId } }, signal });

test('the registered DSH tool advertises the same actions it accepts and binds them to the conversation', async () => {
  const calls = [];
  const service = { control: async (body, signal) => { calls.push({ body, signal }); return { results: [] }; } };
  let tool;
  const host = { effect: fn => fn(), tools: { register: t => { tool = t; }, get: name => tool?.name === name && tool } };
  assert.equal(installCanvasAutomationTool(host, service, () => context), true);
  assert.equal(installCanvasAutomationTool(host, service, () => context), false);
  assert.equal(tool.name, 'canvas_workbench');
  const schema = tool.parameters.properties;
  assert.ok(schema.action.enum.includes('control'));
  const exec = execution(new AbortController().signal);
  const { control } = await tool.execute({ action: 'capabilities' }, exec);
  assert.deepEqual(Object.keys(control.steps).sort(), [...schema.steps.items.properties.op.enum].sort());
  const steps = [{ op: 'to_image', label: '釉光入水', version: 2, times: [0, 1.8] }, { op: 'compare' }];
  assert.equal(tool.presentCall({ action: 'control', steps }).kind, 'edit');
  await tool.execute({ action: 'control', steps }, exec);
  assert.deepEqual(calls, [{ body: { sessionId, project: context.project, steps }, signal: exec.signal }]);
});

test('invalid scopes, operations and targets never reach the canvas', async () => {
  let calls = 0;
  const service = { control() { calls++; } };
  const exec = execution(new AbortController().signal);
  for (const binding of [null, { ...context, designMode: false }, { ...context, sessionId: 'chat-b' }, { ...context, project: 'relative' }]) {
    const tool = automationToolSpec(service, () => binding);
    await assert.rejects(tool.execute(request, exec), /工作台项目/);
  }
  const tool = automationToolSpec(service, () => context);
  for (const bad of [{ source_project: context.project }, { paths: ['file'] }, { steps: [] }, { steps: Array(13).fill(state) }]) {
    await assert.rejects(tool.execute({ ...request, ...bad }, exec), /steps/);
  }
  for (const step of [
    {op:'tag_images',color:'cyan'},{op:'sort_images',order:'delete'},{op:'vectorize',vector_mode:'external'},
    {op:'image_preset',ratio:'invalid'},{op:'image_preset',count:70},{op:'image_preset'},{op:'image_preset',api_key:'bad'},
    null, { op: 'constructor' }, { op: 'state', script: 'run' }, { op: 'save', element_ids: ['x'] },
    { op: 'select_images', element_ids: ['x', 'x'] }, { op: 'return_video', element_ids: ['a', 'b'] },
    { op: 'select_video', node_ids: ['clip'], label: 'clip' }, { op: 'select_video', version: 0 },
    { op: 'select_video', seconds: -1 }, { op: 'select_video', seconds: Infinity },
    { op: 'to_image', times: [1, 1] }, { op: 'to_image', seconds: 0, times: [1] },
    { op: 'to_image', node_ids: ['a', 'b'], times: [0] }, { op: 'to_image', times: [0,1,2,3,4,5,6,7,8] }
  ]) await assert.rejects(tool.execute({ ...request, steps: [state, step] }, exec), /第 2 步/);
  assert.equal(calls, 0);
});

test('only one same-origin renderer can claim a command and acknowledge it with the private lease', async t => {
  const root = await mkdtemp(join(tmpdir(), 'canvas-control-host-'));
  const chatContexts = new Map([[sessionId, context]]);
  const service = createCanvasAutomation({ chatContexts }, { root });
  t.after(async () => { await service.dispose(); await rm(root, { recursive: true, force: true }); });
  const routes = new Map();
  register({ add: ({ method, path }, fn) => routes.set(method + ' ' + path, fn) }, { automation: service });
  async function post(route, body, sameOrigin = true) {
    const response = {};
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    const res = { writeHead(status) { response.status = status; }, end(data) { response.data = JSON.parse(data); } };
    await routes.get('POST /dsh-canvas/automation/' + route)(req, res, { sameOriginRequest: () => sameOrigin });
    return response;
  }
  const tool = automationToolSpec(service, id => chatContexts.get(id));
  const pending = tool.execute(request, execution(new AbortController().signal));
  const [event] = await service.events({ sessionId });
  assert.deepEqual(await service.events({ sessionId: 'chat-b' }), []);
  assert.equal(event.kind, 'control');
  assert.ok(!('steps' in event));
  const claim = { id: event.id, sessionId, project: context.project };
  assert.equal((await post('control-claim', claim, false)).status, 403);
  assert.equal((await post('canvas-result', claim)).status, 400);
  for (const bad of [{ sessionId: 'chat-b' }, { project: join(context.project, 'other') }]) {
    assert.equal((await post('control-claim', { ...claim, ...bad })).status, 400);
  }
  const { data: { value: { lease, steps } } } = await post('control-claim', claim);
  assert.ok(lease);
  assert.deepEqual(steps, request.steps);
  assert.deepEqual(await service.events({ sessionId }), [event]);
  assert.equal((await post('control-claim', claim)).status, 400);
  assert.deepEqual((await post('control-claim', { ...claim, lease })).data.value, { active: true });
  const results = [{ op: 'state', mode: 'video', nodeCount: 4 }];
  const receipt = { ...claim, lease, results };
  assert.equal((await post('canvas-result', receipt, false)).status, 403);
  for (const bad of [{ sessionId: 'chat-b' }, { lease: 'wrong' }, { project: join(context.project, 'other') }]) {
    assert.equal((await post('canvas-result', { ...receipt, ...bad })).status, 400);
  }
  assert.equal((await post('canvas-result', receipt)).status, 200);
  assert.deepEqual(await pending, { ok: true, action: 'control', results });
  assert.equal((await post('canvas-result', receipt)).status, 400);
  assert.deepEqual(await service.events({ sessionId }), []);
  assert.deepEqual(await readdir(root), []);
});

function fixture() {
  const controller = new AbortController(), commands = new Map(), contexts = new Map([[sessionId, context]]);
  const control = canvasControl(contexts, commands);
  const body = { sessionId, project: context.project, steps: [state] };
  const start = () => control.start(body, controller.signal);
  const pending = start();
  const claim = { id: commands.keys().next().value, project: body.project, sessionId };
  const accept = () => ({ ...claim, lease: control.claim(claim).lease });
  return { pending, accept, start, contexts, commands, control, controller };
}

test('cancellation and project changes invalidate even a claimed command', async () => {
  for (const reason of ['abort', 'switch']) {
    const f = fixture();
    assert.throws(f.start, /还有画布操作/);
    const ticket = f.accept();
    const rejected = assert.rejects(f.pending, reason === 'abort' ? /已停止/ : /切换/);
    if (reason === 'abort') f.controller.abort();
    else f.contexts.set(sessionId, { ...context, project: join(context.project, 'other') });
    assert.throws(() => f.control.complete({ ...ticket, results: [{ ...state, mode: 'images' }] }));
    await rejected;
    assert.equal(f.commands.size, 0);
  }
});

test('unclaimed and claimed commands time out without being replayed', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  for (const claimed of [false, true]) {
    const f = fixture();
    if (claimed) f.accept();
    const rejected = assert.rejects(f.pending, claimed ? /回执超时/ : /未响应/);
    t.mock.timers.tick(70000);
    await rejected;
    assert.equal(f.commands.size, 0);
    assert.throws(f.accept, /失效/);
  }
});

test('incomplete or mismatched results reject the tool invocation', async () => {
  for (const results of [[], [{ op: 'save', mode: 'images' }], [{ op: 'state', mode: 'unknown' }]]) {
    const f = fixture();
    f.control.complete({ ...f.accept(), results });
    await assert.rejects(f.pending, /不完整|未确认/);
    assert.equal(f.commands.size, 0);
  }
});

test('receipts return bounded summaries without extra fields, invalid ids or nonfinite counters', async () => {
  const f = fixture();
  const clip = { nodeId: 'n'.repeat(240), name: '图'.repeat(200), seconds: 1.8, path: 'private' };
  const ids = Array.from({ length: 42 }, (_, i) => String(i));
  const result = { ...state, mode: 'video', path: 'private', revision: Infinity, nodeCount: 42,
    ids: [null, 'x'.repeat(201), ...ids], clips: Array(20).fill(clip), frames: Array(20).fill(clip) };
  f.control.complete({ ...f.accept(), results: [result] });
  const clips = Array(12).fill({ nodeId: 'n'.repeat(200), name: '图'.repeat(160), seconds: 1.8 });
  assert.deepEqual(await f.pending, { results: [{ ...state, mode: 'video', nodeCount: 42, ids: ids.slice(0, 30), clips, frames: clips }] });
});
