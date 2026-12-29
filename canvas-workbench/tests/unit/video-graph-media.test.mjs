import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/project.routes.js';
import { videoStoryboard } from '../../src/host/services/video-storyboard.js';

const encoders = spawnSync('ffmpeg', ['-encoders'], { encoding: 'utf8' }).stdout || '';
const mediaId = '194ac986-4207-4029-bfdd-94dd0b274c38.mp4';
const output = 'storyboard-1679000000999-1679000001000-' + mediaId;
const shot = { id: 's', elementId: 'img', duration: 3, motion: 'push', prompt: '推近' };
const board = { ratio: '1:1', shots: [shot] };
const graph = {
  nodes: [
    { id: 'video', type: 'video', x: -10, y: 80.5, mediaId, time: 1.125, duration: 10, label: '素材' },
    { id: 'image', type: 'image', x: 0, y: 50, elementId: 'img', elementIds: ['img', 'img2'] },
    { id: 'idea', type: 'prompt', x: 0, y: 20, content: '保持陶釉的光泽' },
    { id: 'edit', type: 'edit', x: 100, y: 50, ratio: '9:16', content: '竖构图' },
    { id: 'board', type: 'storyboard', x: 250, y: 50, count: 1, drafts: ['第一镜'] },
    { id: 'shot', type: 'shot', x: 380, y: 30, motion: 'push', shotId: 's', sourceKey: 'img:0' },
    { id: 'final', type: 'output', x: 450, y: 50, output }
  ],
  edges: [
    { id: 'a', from: 'video', to: 'image' },
    { id: 'b', from: 'image', to: 'edit' },
    { id: 'c', from: 'idea', to: 'edit' },
    { id: 'd', from: 'edit', to: 'board' },
    { id: 'e', from: 'board', to: 'shot' },
    { id: 'f', from: 'shot', to: 'final' }
  ]
};

async function fixture(t) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'dsh-graph-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const project = join(cwd, '釉色 + 测试 & 影片');
  const dir = join(project, '.dsh-video-media');
  await mkdir(project);
  const canvas = join(project, 'canvas.json');
  await writeFile(canvas, JSON.stringify({ elements: ['img', 'img2'].map(id => ({ type: 'image', id })) }));
  const run = (action, opts = {}) => videoStoryboard({ cwd, project, action, ...opts });
  const save = (value, revision = 0) => run('save', { revision, board: value });
  let route;
  register({ add(spec, handler) { if (spec.path === '/dsh-canvas/video-media') route = handler; } }, {});
  const media = async (params, { method = 'GET', body = [], headers = {}, same = true } = {}) => {
    const query = new URLSearchParams({ cwd, project, ...params }).toString();
    const req = Object.assign(Readable.from(body), { method, headers });
    const chunks = [];
    const res = new Writable({ write: (chunk, _, callback) => { chunks.push(chunk); callback(); } });
    const reply = {};
    res.writeHead = (status, fields) => {
      assert.equal(reply.status, undefined);
      reply.status = status;
      reply.headers = fields;
      res.headersSent = true;
    };
    await route(req, res, { query, sameOriginRequest: () => same });
    reply.data = Buffer.concat(chunks);
    if (reply.headers?.['content-type'] === 'application/json') reply.json = JSON.parse(reply.data);
    return reply;
  };
  return { cwd, project, canvas, run, save, dir, media };
}

test('旧分镜、连线画布与 Agent 交替保存，用户拖动节点后仍可读取已有导出', async t => {
  const { project, canvas, run, save } = await fixture(t);
  const original = await readFile(canvas);
  const saved = await save(board);
  assert.deepEqual(saved.board, board);
  const path = join(project, 'outputs', 'storyboard-' + saved.revision + '-1679000001000-' + mediaId);
  await mkdir(join(project, 'outputs'));
  await writeFile(path, 'video');
  const first = await save({ ...board, graph }, saved.revision);
  assert.equal(first.output, path);
  assert.deepEqual(await run('load'), first);
  const moved = structuredClone(graph);
  moved.nodes[0].x = 390;
  const second = await save({ ...board, graph: moved }, first.revision);
  assert.equal(second.output, path);
  assert.deepEqual(await run('load'), second);
  await assert.rejects(save(board, first.revision), e => e.status === 409);
  const agent = await save({ ...board, shots: [{ ...shot, motion: 'pull' }] }, second.revision);
  assert.deepEqual(agent.board.graph, moved);
  assert.equal((await run('load')).output, undefined);
  assert.deepEqual(await readFile(canvas), original);
});

test('图片移除后图谱仍可回读，移除失效镜头后可保留或清空未绑定的节点', async t => {
  const { canvas, run, save } = await fixture(t);
  const saved = await save({ ...board, graph });
  await writeFile(canvas, '{"elements":[]}');
  assert.deepEqual(await run('load'), saved);
  await assert.rejects(run('render'), /原图/);
  const edits = structuredClone(graph);
  edits.nodes[1].elementIds = [];
  edits.nodes[4].drafts = [];
  const repaired = await save({ ratio: '1:1', shots: [], graph: edits }, saved.revision);
  assert.deepEqual((await run('load')).board.graph, edits);
  const cleared = { nodes: [], edges: [] };
  await save({ ratio: '1:1', shots: [], graph: cleared }, repaired.revision);
  assert.deepEqual((await run('load')).board.graph, cleared);
});

test('拒绝循环连线、失效端点、重复节点、非法视频路径、超长提示词和非有限位置', async t => {
  const { run, save } = await fixture(t);
  const original = await save({ ...board, graph });
  const { edges, nodes } = graph;
  const patch = (index, props) => ({ nodes: nodes.map((n, i) => i === index ? { ...n, ...props } : n) });
  for (const change of [
    { edges: edges.concat({ id: 'loop', from: 'final', to: 'edit' }) },
    { edges: edges.concat({ id: 'self', from: 'image', to: 'image' }) },
    { edges: edges.concat({ id: 'dangling', from: 'unknown', to: 'edit' }) },
    { edges: edges.concat({ id: 'a', from: 'image', to: 'final' }) },
    { edges: edges.concat({ ...edges[0], id: 'duplicate' }) },
    { nodes: nodes.concat(nodes[0]) }, { nodes: null }, { edges: Array(401).fill(edges[0]) },
    patch(0, { type: 'other' }), patch(0, { mediaId: '../' + mediaId }), patch(0, { duration: Infinity }),
    patch(1, { x: NaN }), patch(1, { elementIds: ['other'] }), patch(1, { elementIds: ['img', 'img'] }),
    patch(2, { content: 'a'.repeat(8001) }), patch(4, { drafts: [3] }), patch(4, { drafts: ['b'.repeat(2001)] }),
    patch(5, { sourceKey: '/etc/file' }), patch(6, { output: 'other.mp4' })
  ]) {
    await assert.rejects(save({ ...board, graph: { ...graph, ...change } }, original.revision), e => e.status === 400);
  }
  assert.deepEqual(await run('load'), original);
});

test('视频端点拦截跨站、路径越界、超限及中断上传，避免写入半成品', async t => {
  const { cwd, project, dir, media } = await fixture(t);
  const opts = { method: 'POST', body: [Buffer.from('not a video')] };
  assert.equal((await media({ ext: 'mp4' }, { ...opts, same: false })).status, 403);
  assert.equal((await media({ mediaId }, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await media({ mediaId }, { headers: { 'sec-fetch-site': 'same-site' } })).status, 403);
  assert.equal((await media({ mediaId }, { method: 'DELETE' })).status, 405);
  assert.equal((await media({ mediaId: '../canvas.json' })).status, 400);
  assert.equal((await media({ output: '../' + output })).status, 400);
  assert.equal((await media({ output, mediaId })).status, 400);
  assert.equal((await media({ output: 'personal.mp4' })).status, 400);
  assert.equal((await media({ project: cwd, mediaId })).status, 400);
  const other = join(cwd, 'other');
  await mkdir(other);
  assert.equal((await media({ cwd: other, ext: 'mp4' }, opts)).status, 403);
  assert.equal((await media({ ext: 'tmp' }, opts)).status, 415);
  const over = { ...opts, headers: { 'content-length': String(256 * 1024 * 1024 + 1) } };
  assert.equal((await media({ ext: 'mp4' }, over)).status, 413);
  assert.deepEqual(await readdir(project), ['canvas.json']);
  assert.equal((await media({ ext: 'mp4' }, opts)).status, 415);
  assert.equal((await media({ ext: 'mp4' }, { ...opts, headers: { 'content-length': '300' } })).status, 400);
  async function *broken() { yield Buffer.alloc(40); throw new Error('abort'); }
  assert.equal((await media({ ext: 'mp4' }, { ...opts, body: broken() })).status, 400);
  assert.deepEqual(await readdir(dir), []);
  assert.equal((await media({ mediaId })).status, 404);
});

test('拒绝符号链接的上传目录、输出目录和媒体文件', { skip: process.platform === 'win32' }, async t => {
  const { project, dir, cwd, media } = await fixture(t);
  await symlink(cwd, dir);
  assert.equal((await media({ ext: 'mp4' }, { method: 'POST', body: [Buffer.alloc(32)] })).status, 403);
  assert.equal((await media({ mediaId })).status, 403);
  await rm(dir);
  await mkdir(dir);
  await symlink(join(project, 'canvas.json'), join(dir, mediaId));
  assert.equal((await media({ mediaId })).status, 403);
  await symlink(cwd, join(project, 'outputs'));
  assert.equal((await media({ output })).status, 403);
});

for (const [ext, codec, type] of [
  ['mp4', 'libx264', 'video/mp4'], ['mov', 'libx264', 'video/quicktime'], ['webm', 'libvpx', 'video/webm']
]) test('真实 ' + ext + ' 视频分块上传、拖动定位、原始视频回读', { skip: !encoders.includes(codec + ' ') }, async t => {
  const { cwd, dir, project, media } = await fixture(t);
  const input = join(cwd, '视频.' + ext);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-nostdin', '-f', 'lavfi', '-i', 'testsrc2=s=96x64', '-frames:v', '3', '-c:v', codec, input]);
  const bytes = await readFile(input);
  const request = await media({ ext }, { method: 'POST', body: [bytes.subarray(0, 13), bytes.subarray(13)] });
  assert.equal(request.status, 200, request.data.toString());
  const { mediaId: id } = request.json;
  assert.equal(id.split('.').at(-1), ext);
  assert.deepEqual(await readdir(dir), [id]);
  const all = await media({ mediaId: id });
  assert.equal(all.headers['content-type'], type);
  assert.deepEqual(all.data, bytes);
  const head = await media({ mediaId: id }, { method: 'HEAD' });
  assert.equal(head.headers['content-length'], bytes.length);
  assert.equal(head.data.length, 0);
  for (const [range, start, end] of [['bytes=2-29', 2, 29], ['bytes=-16', bytes.length - 16, bytes.length - 1],
    ['bytes=20-', 20, bytes.length - 1], ['bytes=5-999999', 5, bytes.length - 1]]) {
    const part = await media({ mediaId: id }, { headers: { range } });
    assert.equal(part.status, 206);
    assert.equal(part.headers['content-range'], 'bytes ' + start + '-' + end + '/' + bytes.length);
    assert.deepEqual(part.data, bytes.subarray(start, end + 1));
  }
  for (const range of ['bytes=-0', 'bytes=4-2', 'bytes=1-8,12-16', 'bytes=' + bytes.length + '-']) {
    const bad = await media({ mediaId: id }, { headers: { range } });
    assert.equal(bad.status, 416);
    assert.equal(bad.headers['content-range'], 'bytes */' + bytes.length);
  }
  if (ext === 'mp4') {
    await mkdir(join(project, 'outputs'));
    await writeFile(join(project, 'outputs', output), bytes);
    const part = await media({ output }, { headers: { range: 'bytes=0-1' } });
    assert.equal(part.status, 206);
    assert.deepEqual(part.data, bytes.subarray(0, 2));
  }
});

test('图片直连视频仅渲染当前帧，不能覆盖主分镜或冒充主片', { skip: !encoders.includes('libx264') }, async t => {
  const { run, save, canvas, project, media } = await fixture(t);
  const image = join(project, 'a.png');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:c=blue', '-frames:v', '1', image]);
  await writeFile(canvas, JSON.stringify({ elements: [
    { id: 'img', type: 'image', fileId: 'a' }, { id: 'img2', type: 'image', fileId: 'missing' }
  ], files: { a: { dshPath: image } } }));
  const original = { ...board, graph: { nodes: [graph.nodes[1], { id: 'b', x: 10, y: 10, sourceKey:'branch', type: 'output', duration: .5 }],
    edges: [{id:'line',from:'image',to:'b'}] } };
  const {revision} = await save(original);
  await assert.rejects(run('branch', {revision:0,targetId:'b'}), /更新/);
  await assert.rejects(run('branch', {revision,targetId:'image'}), /输出/);
  const video = await run('branch', {revision,targetId:'b'});
  const file = video.output.split(/[\\/]/).at(-1);
  assert.match(file, /^branch-/);
  assert.equal((await media({output:file})).status, 200);
  const after = await run('load');
  assert.deepEqual(after.board, original);
  assert.equal(after.output, undefined);
});
