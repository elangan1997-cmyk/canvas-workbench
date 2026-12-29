import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/automation.routes.js';
import { createCanvasAutomation } from '../../src/host/services/canvas-automation.js';

async function fixture(t, perform) {
  const cwd = await mkdtemp(join(tmpdir(), 'canvas-live-'));
  const project = join(cwd, '包装 & 标签'), sessionId = 'one', scope = { project, sessionId };
  const h = { stateWriteChains: new Map(), chatContexts: new Map([[sessionId, { ...scope, cwd }]]), ctx: {}, canvasAutomationContexts: new Map() };
  const files = [];
  for (const dir of ['a', 'b']) {
    await mkdir(join(cwd, dir));
    files.push(join(cwd, dir, 'same.png'));
    await writeFile(files.at(-1), dir);
  }
  const elements = ['first', 'copy', 'other'].map((id, i) => ({
    id, type: 'image', path: files[i === 2 ? 1 : 0], x: 0, y: 0, width: 200, height: 100
  }));
  h.canvasAutomationContexts.set(sessionId, { project, elements, selectedIds: ['first', 'copy', 'other'], revision: 1, at: Date.now() });
  const options = { root: join(cwd, 'jobs'), localConcurrency: 2, settings: async () => ({ engine: 'api' }),
    perform: perform || (async (job, item) => ['psd', 'svg'].map(kind => ({
      path: join(job.project, 'assets', item.id + '.' + kind), kind, mtime: 123, size: 20, layers: [{ raw: 'data:image/png;base64,secret' }]
    }))) };
  const service = h.automation = createCanvasAutomation(h, options);
  t.after(async () => { await service.dispose(); await rm(cwd, { recursive: true, force: true }); });
  const routes = new Map();
  register({ add: ({ method, path }, fn) => routes.set(method + ' ' + path, fn) }, h);
  const request = async (method, suffix, params, sameOrigin = true) => {
    let status, body;
    await routes.get(method + ' /dsh-canvas/automation/' + suffix)(Readable.from([Buffer.from(JSON.stringify(params))]), {
      writeHead(code) { status = code; }, end(bytes) { body = JSON.parse(bytes); }
    }, { sameOriginRequest: () => sameOrigin, CORS: {}, query: new URLSearchParams(params).toString() });
    return { status, ...body };
  };
  return { service, h, options, files, scope, elements, request, body: { ...scope, operation: 'flat_psd' } };
}

test('live maps duplicate file references to independent source IDs and limits output to the current canvas', async t => {
  const { service, request, body, files, scope, h } = await fixture(t);
  const job = await service.submit(body);
  await service.settled(job);
  await service.settled(await service.submit({ ...body, paths: files }));
  const { value: jobs } = await request('GET', 'live', scope);
  assert.equal(jobs.length, 1);
  const [entry] = jobs;
  assert.equal(entry.id, job.id);
  assert.deepEqual(entry.items.map(i => i.sourceId), ['first', 'copy', 'other']);
  assert.equal(new Set(entry.items.flatMap(i => i.outputs.map(o => o.id))).size, 6);
  assert.equal(entry.items[0].percent, 100);
  assert.equal(entry.items[1].outputs[0].size, 20);
  assert.doesNotMatch(JSON.stringify(jobs), /base64|secret|layers/);
  assert.deepEqual(await service.live({ ...scope, sessionId: 'two' }), []);
  assert.deepEqual(await service.live({ ...scope, project: files[0] }), []);
  assert.equal((await request('GET', 'live', scope, false)).status, 403);
  h.chatContexts.get(scope.sessionId).project = files[1];
  assert.deepEqual(await service.live(scope), []);
});

test('live-ack is exact, durable, idempotent and cannot swallow an explicit reprocess with the same output path', async t => {
  const { service, request, body, scope, h, options } = await fixture(t);
  const { id } = await service.submit({ ...body, elementIds: ['copy'] });
  await service.settled({ id });
  const [entry] = await service.live(scope);
  assert.equal(entry.items.length, 1);
  assert.equal(entry.items[0].sourceId, 'copy');
  const [a, b] = entry.items[0].outputs;
  const ack = { ...scope, id, outputIds: [a.id] };
  assert.equal((await request('POST', 'live-ack', ack, false)).status, 403);
  await assert.rejects(service.acknowledgeLive({ ...ack, outputIds: [a.id, 'unrelated'] }));
  await assert.rejects(service.acknowledgeLive({ ...ack, sessionId: 'wrong' }));
  assert.deepEqual((await service.live(scope))[0], entry);
  assert.deepEqual((await request('POST', 'live-ack', ack)).value.acknowledged, [a.id]);
  await service.acknowledgeLive(ack);
  const next = createCanvasAutomation(h, options); t.after(() => next.dispose());
  assert.deepEqual((await next.live(scope))[0].items[0].outputs, [b]);
  await next.acknowledgeLive({ ...ack, outputIds: [b.id] });
  assert.deepEqual(await next.live(scope), []);
  await next.resume({ id, reprocess: true });
  await next.settled({ id });
  const [second] = await next.live(scope);
  assert.equal(second.items[0].outputs[0].path, a.path);
  assert.notEqual(second.items[0].outputs[0].id, a.id);
  await assert.rejects(next.acknowledgeLive(ack));
});

test('late selection updates at the same revision cannot replace the agent’s new selection', async t => {
  const { request, scope, service, elements, body } = await fixture(t);
  const update = { ...scope, elements, revision: 1, selectionSeq: 11, selectedIds: ['other'] };
  assert.equal((await request('POST', 'context', update)).ok, true);
  assert.equal((await request('POST', 'context', { ...update, selectedIds: ['copy'], selectionSeq: 10 })).stale, true);
  assert.deepEqual((await service.plan(body)).files.map(f => f.elementId), ['other']);
});

test('local queue overlaps at most two files, exposes pending items and does not mix paid operations into parallel work', async t => {
  const release = Promise.withResolvers(), two = Promise.withResolvers();
  let busy = 0, peak = 0;
  const { service, scope, body } = await fixture(t, async (job, item) => {
    peak = Math.max(peak, ++busy);
    if (busy === 2) two.resolve();
    await release.promise;
    busy--;
    if (item.id === 'item-2') throw Error('bad data:image/png;base64,secret');
    return [{ path: join(job.project, 'assets', item.id + '.psd') }];
  });
  const job = await service.submit(body);
  try {
    await Promise.race([two.promise, new Promise((_, reject) => setTimeout(() => reject(Error('no overlap')), 3000).unref())]);
    const [live] = await service.live(scope);
    assert.deepEqual(live.items.map(i => i.status), ['running', 'running', 'queued']);
    assert.equal(peak, 2);
    const ctl = new AbortController();
    const waiting = service.waitForUpdate(job, 10000, ctl.signal);
    ctl.abort();
    await assert.rejects(waiting);
  } finally { release.resolve(); }
  assert.equal((await service.settled(job)).status, 'partial');
  const [partial] = await service.live(scope);
  assert.equal(partial.items[1].status, 'failed');
  assert.doesNotMatch(JSON.stringify(partial), /secret|base64/);
  peak = 0;
  await service.settled(await service.submit({ ...body, operation: 'edit_image', prompt: 'test', allowGeneration: true, maxImageRequests: 1 }));
  assert.equal(peak, 1);
});

test('the agent status tool returns immediately on a terminal job instead of sleeping wait_ms', {timeout: 2000}, async t => {
  const { service, scope, body } = await fixture(t);
  const source = await readFile(new URL('../../src/host/services/canvas-automation-tool.js', import.meta.url), 'utf8');
  const { automationToolSpec } = await import('data:text/javascript;base64,' + Buffer.from(source.replace("import { defineTool } from '@deepseek-ai/dsh-tools';", 'const defineTool = x => x;')).toString('base64'));
  const tool = automationToolSpec(service, () => scope);
  const { id } = await service.settled(await service.submit(body));
  const result = await tool.execute({ action: 'status', wait_ms: 10000, job_id: id },
    { agent: { session: { id: scope.sessionId } }, signal: new AbortController().signal });
  assert.equal(result.status, 'completed');
});
