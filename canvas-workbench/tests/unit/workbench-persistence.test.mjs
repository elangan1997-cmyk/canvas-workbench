import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { register } from '../../src/host/routes/project.routes.js';

const clientSource = (await Promise.all(['shared/utils/01-url.js', 'core/document/01-state.js']
  .map(path => readFile(new URL('../../src/client/' + path, import.meta.url), 'utf8')))).join('\n');
function client(fetch) {
  return runInNewContext(clientSource + '\n({ loadState, saveState, markCanvasChanged, canvasSaveCursor, mergeCanvasFiles })', { fetch });
}

// Exercise the registered handlers and the actual browser helpers without a running DSH server.
async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'workbench-state-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const name = '封面 & 包装';
  const project = join(cwd, name);
  const file = join(project, 'canvas.json');
  const routes = new Map();
  register({ add(route, handler) { routes.set(route.path, { ...route, handler }); } }, {
    stateWriteChains: new Map(),
    projectStatePath(query) {
      assert.equal(new URLSearchParams(query).get('project'), project);
      return file;
    }
  });
  async function request(url, { method, body }, sameOrigin = true) {
    const [path, query] = url.split('?');
    const route = routes.get(path);
    if (route.method) assert.equal(route.method, method);
    const req = Readable.from(body ? [Buffer.from(body)] : []);
    req.method = method;
    let response;
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(data) { response = new Response(data, { status: this.status, headers: this.headers }); }
    };
    await route.handler(req, res, { query, CORS: {}, sameOriginRequest: () => sameOrigin });
    return response;
  }
  const create = (title = name, sameOrigin = true) => request('/dsh-canvas/create-project', {
    method: 'POST', body: JSON.stringify({ cwd, name: title })
  }, sameOrigin);
  const { loadState, saveState } = client(request);
  return { cwd, project, file, create, request, load: () => loadState(cwd, project),
    save: snapshot => saveState(snapshot, cwd, project) };
}

test('create-project rejects cross-origin requests and invalid names before touching the workspace', async t => {
  const { cwd, create } = await fixture(t);
  assert.equal((await create('禁止', false)).status, 403);
  for (const name of ['', '  ', '.hidden', 'draft.', 'a/b', 'a\\b', 'a'.repeat(81)]) {
    assert.equal((await create(name)).status, 400, name);
  }
  assert.deepEqual(await readdir(cwd), []);
});

test('create-project initializes a readable blank project once and leaves a namesake untouched', async t => {
  const { create, project, file, load } = await fixture(t);
  const result = await create();
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true, project });
  assert.deepEqual((await readdir(project)).sort(), ['assets', 'canvas.json', 'outputs', 'project.json']);
  const initial = await load();
  assert.deepEqual(initial.elements, []);
  assert.ok(initial.dshMeta.revision > 0);
  const content = JSON.stringify({ ...initial, elements: [{ id: 'original' }] });
  await writeFile(file, content);
  const duplicate = await create();
  assert.equal(duplicate.ok, false);
  assert.equal((await duplicate.json()).ok, false);
  assert.equal(await readFile(file, 'utf8'), content);
});

test('only one concurrent edit can commit against the same base, even with a newer timestamp', async t => {
  const { create, load, save } = await fixture(t);
  await create();
  const base = (await load()).dshMeta.revision;
  const scene = (revision, baseRevision) => ({ elements: [{ id: String(revision) }], dshMeta: { revision, baseRevision } });
  const writes = await Promise.allSettled([save(scene(base + 1, base)), save(scene(base + 2, base))]);
  assert.equal(writes.filter(w => w.status === 'fulfilled').length, 1);
  assert.match(writes.find(w => w.status === 'rejected').reason.message, /更新|冲突|过期/);
  const committed = writes.find(w => w.status === 'fulfilled').value.savedAt;
  for (const wrongBase of [0, base, committed + 1]) {
    await assert.rejects(save(scene(committed + 2, wrongBase)), /更新|冲突|过期/);
  }
  assert.deepEqual((await load()).elements, [{ id: String(committed) }]);
  await save(scene(committed + 3, committed));
  assert.equal((await load()).dshMeta.revision, committed + 3);
});

test('missing canvas is distinct from unreadable JSON and a save cannot overwrite a damaged file', async t => {
  const { file, create, load, save } = await fixture(t);
  assert.equal(await load(), null);
  await create();
  const broken = '{"elements":[';
  await writeFile(file, broken);
  await assert.rejects(load());
  await assert.rejects(save({ elements: [] }));
  assert.equal(await readFile(file, 'utf8'), broken);
});

test('state helpers surface network, HTTP, malformed payload, and negative receipt errors', async () => {
  for (const fetch of [
    async () => { throw new Error('offline'); },
    async () => new Response('unavailable', { status: 500 }),
    async () => new Response('not json'),
    async () => Response.json({ ok: false, error: 'failed' })
  ]) {
    const { loadState, saveState } = client(fetch);
    await assert.rejects(loadState('cwd', 'project'));
    await assert.rejects(saveState({ elements: [] }, 'cwd', 'project'));
  }
});

test('an edit made after clock rollback advances the loaded revision', () => {
  const { markCanvasChanged } = client();
  const revision = Date.now() + 100000;
  const next = markCanvasChanged({ elements: [] }, { dshMeta: { revision } });
  assert.equal(next.dshMeta.baseRevision, revision);
  assert.ok(next.dshMeta.revision > revision);
});

test('unchanged PSDs stay on disk through moves, replacement, stale saves and reopen', async t => {
  const { cwd, project, file, create, request, load } = await fixture(t);
  await create();
  let body;
  const app = client((url, opts) => { body = opts.body; return request(url, opts); });
  const preview = c => 'data:image/png;base64,' + c.repeat(100000);
  const img = (id, x = 0) => ({ id, type:'image', fileId:id, x, customData:{ dshSourcePath:join(project,id+'.psd') } });
  const initial = { elements:[img('a'),img('b')], files:{ a:{ dataURL:preview('A') }, b:{ dataURL:preview('B') } },
    dshMeta:{ revision:12 } };
  await writeFile(file, JSON.stringify(initial));
  const scene = await app.loadState(cwd, project);
  const cursor = app.canvasSaveCursor(scene, 'board');
  const edit = (base, files) => ({ ...scene, files, elements:[img('a', 150), img('b')],
    dshMeta:{ revision:base + 1, baseRevision:base } });
  const moved = edit(12, scene.files);
  const receipt = await app.saveState(moved, cwd, project, cursor);
  assert.ok(body.length < 1500);
  assert.deepEqual(JSON.parse(body).reuse, ['a', 'b']);
  assert.equal((await load()).elements[0].x, 150);
  assert.deepEqual((await load()).files, initial.files);
  await assert.rejects(app.saveState(moved, cwd, project, cursor), /其他窗口/);
  cursor.revision = receipt.savedAt;
  const replacement = { ...scene.files, b:{ dataURL:preview('C') } };
  await app.saveState(edit(13, replacement), cwd, project, cursor);
  assert.deepEqual(JSON.parse(body).reuse, ['a']);
  assert.equal(JSON.parse(body).scene.files.b.dataURL, preview('C'));
  assert.deepEqual((await load()).files, replacement);
  assert.deepEqual(scene.files, initial.files);
  const original = await readFile(file, 'utf8');
  const invalid = { canvasDelta:1, reuse:['missing'], scene:edit(14, { missing:{} }) };
  const rejected = await request('/dsh-canvas/state?project='+encodeURIComponent(project),
    { method:'POST', body:JSON.stringify(invalid) });
  assert.equal(rejected.ok, false);
  assert.equal(await readFile(file,'utf8'), original);
});

test('legacy hosts receive full inline previews and file deltas retain only current membership', async () => {
  const old = { files:{ a:{dataURL:'A'.repeat(80000)}, b:{dataURL:'removed'} }, elements:[], dshMeta:{ revision:1 } };
  let body;
  const app = client(async (_, opts) => {
    body = opts.body;
    return Response.json(body ? { ok:true } : old);
  });
  const scene = await app.loadState('cwd','board');
  const cursor = app.canvasSaveCursor(scene,'test');
  const merged = app.mergeCanvasFiles({ elements:[], usedFileIds:['a','c'], files:{c:{dataURL:'new'}} },scene);
  assert.equal(merged.files.b, undefined);
  assert.equal(merged.files.a, scene.files.a);
  assert.equal(merged.files.c.dataURL,'new');
  await app.saveState({ ...merged, dshMeta:{baseRevision:1,revision:2} },'cwd','board',cursor);
  assert.equal(JSON.parse(body).files.a.dataURL, old.files.a.dataURL);
});

test('view changes do not claim an edit revision and never hide file, label or element updates', () => {
  const viewOnly = runInNewContext(clientSource + '\nisCanvasViewChange');
  const item = { id: 'a', fileId: 'img', version: 1, customData: { dshFileName: 'img.png' } };
  const prev = { elements: [item], files: { img: {} } };
  const next = { elements: [item], usedFileIds: ['img'], files: {}, appState: { scrollX: 20 } };
  assert.equal(viewOnly(next, prev), true);
  for (const diff of [{ files: { img: {} } }, { usedFileIds: [] }, { elements: [] },
    { elements: [{ ...item, version: 2 }] }, { elements: [{ ...item, customData: {} }] }]) {
    assert.equal(viewOnly({ ...next, ...diff }, prev), false);
  }
});
