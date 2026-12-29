import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/project.routes.js';
import { getSelectedVideo, getSelectedVideos } from '../../src/host/services/video-selection.js';
import { videoStoryboard } from '../../src/host/services/video-storyboard.js';

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'dsh-selection-')));
  t.after(() => rm(root, { recursive:true, force:true }));
  const cwd = join(root, '会话'), project = join(root, '陶艺'), sid = randomUUID();
  await mkdir(cwd);
  await mkdir(project);
  await writeFile(join(project, 'canvas.json'), '{"elements":[]}');
  const output = 'branch-123-1798448504833-' + randomUUID() + '.mp4';
  const mediaId = randomUUID() + '.mp4';
  const nodes = [
    { id:'clip', type:'output', sourceKey:'branch', mediaId },
    { id:'film', type:'video', output },
    { id:'main', type:'output' },
    { id:'waiting', type:'output', sourceKey:'branch' },
    { id:'empty', type:'video' },
    { id:'picture', type:'image', mediaId }
  ].map((n, i) => ({ ...n, x:i*300, y:0 }));
  const board = { ratio:'16:9', shots:[], graph:{ nodes, edges:[] } };
  const { revision } = await videoStoryboard({ action:'save', board, revision:0, project });
  const active = { project, cwd, sessionId:sid };
  const chatContexts = new Map([[sid, active]]);
  let route;
  register({ add(spec, handler) {
    if (spec.path === '/dsh-canvas/video-selection') {
      assert.equal(spec.method, 'POST');
      route = handler;
    }
  } }, { chatContexts });
  async function post(body, { same = true, headers = {} } = {}) {
    const bytes = Buffer.from(JSON.stringify({ cwd, project, sessionId:sid, revision, ...body }));
    const req = Readable.from([bytes.subarray(0, 2), bytes.subarray(2)]);
    req.headers = { 'content-type': 'application/json', ...headers };
    req.method = 'POST';
    let status, data;
    await route(req, {
      writeHead(code, head) { status = code; assert.equal(head['cache-control'], 'no-store'); },
      end(result) { data = JSON.parse(result); }
    }, { sameOriginRequest: () => same });
    return { status, ...data };
  }
  const current = () => getSelectedVideo(sid, project, revision);
  return { post, sid, active, project, cwd, revision, current, board };
}

test('已保存镜头和成片可在内存中切换及清空，不改项目文件，不跨越会话、项目、版本', async t => {
  const { post, sid, active, project, cwd, revision, current } = await fixture(t);
  const boardPath = join(project, '.dsh-storyboard.json');
  const before = await readFile(boardPath);
  assert.equal(current(), '');
  for (const nodeId of ['clip', 'film']) {
    assert.deepEqual(await post({ nodeId }), { status:200, ok:true, nodeId });
    assert.equal(current(), nodeId);
    assert.equal(getSelectedVideo('other', project, revision), '');
    assert.equal(getSelectedVideo(sid, cwd, revision), '');
    assert.equal(getSelectedVideo(sid, project, revision + 1), '');
  }
  assert.equal((await post({ nodeId:'', revision:undefined })).ok, true);
  assert.equal(current(), '');
  await post({ nodeId:'film' });
  active.project = cwd;
  assert.equal(current(), '');
  active.project = project;
  assert.equal(current(), '');
  assert.deepEqual(await readFile(boardPath), before);
  assert.deepEqual((await readdir(project)).sort(), ['.dsh-storyboard.json', 'canvas.json']);
});

test('视频选区拒绝跨站请求、其他会话目录、超长或未保存的节点数据', async t => {
  const { post, current, active, project, cwd } = await fixture(t);
  const clip = { nodeId:'clip' };
  assert.equal((await post(clip, { same:false })).status, 403);
  assert.equal((await post(clip, { headers:{ 'sec-fetch-site':'same-site' } })).status, 403);
  assert.equal((await post(clip, { headers:{ 'content-type':'text/plain' } })).status, 415);
  assert.equal((await post({ nodeId:'X'.repeat(17000) })).status, 413);
  for (const patch of [{ sessionId:'other' }, { project:cwd }, { cwd:project }])
    assert.equal((await post({ ...clip, ...patch })).status, 403);
  for (const nodeId of ['empty', 'waiting', 'picture', 'main', 'unknown', 2])
    assert.equal((await post({ nodeId })).status, 400);
  for (const revision of [undefined, '10', 0, -1])
    assert.equal((await post({ ...clip, revision })).status, 400);
  active.sessionId = 'other';
  assert.equal((await post(clip)).status, 403);
  assert.equal(current(), '');
});

test('主分镜需有当前有效成片，未完成分支不能借用主片。旧版或过期选区不可用', async t => {
  const { post, current, board, project, revision, sid } = await fixture(t);
  await mkdir(join(project, 'outputs'));
  const file = 'storyboard-' + revision + '-1798448504833-' + randomUUID() + '.mp4';
  await writeFile(join(project, 'outputs', file), 'fixture');
  assert.equal((await post({ nodeId:'waiting' })).status, 400);
  assert.equal((await post({ nodeId:'main' })).status, 200);
  assert.equal(current(), 'main');
  const later = Date.now() + 11 * 60 * 1000;
  const clock = t.mock.method(Date, 'now', () => later);
  assert.equal(current(), '');
  clock.mock.restore();
  await post({ nodeId:'clip' });
  const next = await videoStoryboard({ action:'save', project, revision, board });
  assert.equal(getSelectedVideo(sid, project, next.revision), '');
  assert.equal((await post({ nodeId:'clip' })).status, 409);
  assert.equal(current(), '');
});

test('多选保留点击顺序，返回独立副本，旧单选接口不会误取首项', async t => {
  const { post, current, sid, project, cwd, revision, active } = await fixture(t);
  const read = () => getSelectedVideos(sid, project, revision);
  const nodeIds = ['film', 'clip'];
  assert.deepEqual(await post({ nodeIds }), { status:200, ok:true, nodeIds });
  assert.equal(current(), '');
  assert.deepEqual(read(), nodeIds);
  read().reverse().pop();
  assert.deepEqual(read(), nodeIds);
  assert.deepEqual(getSelectedVideos('other', project, revision), []);
  assert.deepEqual(getSelectedVideos(sid, cwd, revision), []);
  assert.deepEqual(getSelectedVideos(sid, project, revision + 1), []);
  assert.equal((await post({ nodeIds:[], sessionId:'other' })).status, 403);
  assert.equal((await post({ nodeIds:[], cwd:project })).status, 403);
  assert.equal((await post({ nodeIds:[] }, { same:false })).status, 403);
  assert.deepEqual(read(), nodeIds);
  assert.deepEqual(await post({ nodeIds:[], revision:undefined }), { status:200, ok:true, nodeIds:[] });
  assert.deepEqual(read(), []);
  await post({ nodeIds:['film'] });
  assert.equal(current(), 'film');
  await post({ nodeId:'clip' });
  assert.deepEqual(read(), ['clip']);
  await post({ nodeIds });
  await post({ nodeId:'' });
  assert.deepEqual(read(), []);
  await post({ nodeIds });
  active.project = cwd;
  assert.deepEqual(read(), []);
  active.project = project;
  assert.deepEqual(read(), []);
});

test('多选拒绝混用、重复和无效节点，不产生部分选区，超时或旧版本失效', async t => {
  const { post, sid, project, revision, board } = await fixture(t);
  const read = () => getSelectedVideos(sid, project, revision);
  const nodeIds = ['film', 'clip'];
  for (const body of [{}, { nodeId:'', nodeIds }, { nodeId:'film', nodeIds:[] }, { nodeIds:null }, { nodeIds:'film' },
    { nodeIds:['clip','clip'] }, { nodeIds, revision:undefined }])
    assert.equal((await post(body)).status, 400);
  for (const id of ['', ' ', 1, null, 'empty', 'waiting', 'picture', 'main', 'unknown']) {
    assert.equal((await post({ nodeIds:['clip', id] })).status, 400);
    assert.deepEqual(read(), []);
  }
  await post({ nodeIds });
  const later = Date.now() + 10 * 60 * 1000;
  const clock = t.mock.method(Date, 'now', () => later);
  assert.deepEqual(read(), []);
  clock.mock.restore();
  assert.deepEqual(read(), []);
  await post({ nodeIds });
  const next = await videoStoryboard({ action:'save', project, revision, board });
  assert.deepEqual(getSelectedVideos(sid, project, next.revision), []);
  assert.equal((await post({ nodeIds })).status, 409);
  assert.deepEqual(read(), []);
});

test('可一次选择 12 个视频，超出限制时明确拒绝', async t => {
  const { post, sid, project, revision, board } = await fixture(t);
  board.graph.nodes = Array.from({ length:13 }, (_, i) => ({
    ...board.graph.nodes[0], id:'clip-' + i, mediaId:randomUUID() + '.mp4'
  }));
  const next = await videoStoryboard({ action:'save', project, revision, board });
  const nodeIds = board.graph.nodes.map(n => n.id).reverse();
  assert.equal((await post({ revision:next.revision, nodeIds })).status, 400);
  nodeIds.pop();
  assert.equal((await post({ revision:next.revision, nodeIds })).status, 200);
  assert.deepEqual(getSelectedVideos(sid, project, next.revision), nodeIds);
});
