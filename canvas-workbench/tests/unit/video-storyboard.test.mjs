import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/project.routes.js';
import { videoStoryboard, videoToolPaths } from '../../src/host/services/video-storyboard.js';

test('Windows 媒体工具路径支持引号、中文、空格和本机目录，忽略网络及相对路径', () => {
  const dirs = String.raw`.;工具;"C:\Program Files\视频";\\host\share;D:\工具;C:temp;\root;D:\工具`;
  const home = 'E:/本机 配置';
  assert.deepEqual(videoToolPaths('ffmpeg','win32',dirs,home), [
    String.raw`C:\Program Files\视频\ffmpeg.exe`,String.raw`D:\工具\ffmpeg.exe`,
    String.raw`E:\本机 配置\canvas-workbench\bin\ffmpeg.exe`
  ]);
  assert.equal(videoToolPaths('ffprobe','win32',dirs,home,'D:/工具')[0],String.raw`D:\工具\ffprobe.exe`);
});

const available = spawnSync('ffmpeg', ['-encoders'], { encoding: 'utf8' }).stdout?.includes('libx264') &&
  spawnSync('ffprobe', ['-version']).status === 0;
const needsFFmpeg = { skip: available ? false : 'This optional render check needs FFmpeg with libx264 and FFprobe' };
const shot = { id: 'a', elementId: 'img', duration: 0.5, motion: 'still', prompt: '蓝色封面' };
const board = { ratio: '16:9', shots: [shot] };

async function setup(t) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'dsh-video-test-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const project = join(cwd, "镜头 'A' & 100%");
  await mkdir(project);
  const canvas = join(project, 'canvas.json');
  const scene = { elements: [
    { id: 'img', type: 'image', fileId: 'f' },
    { id: 'psd', type: 'image', fileId: 'thumbnail', customData: { dshSourcePath: join(project, '未打开的源文件.psd') } },
    { id: 'deleted', type: 'image', isDeleted: true }, { id: 'text', type: 'text' }
  ], files: { f: { dshPath: join(project, '100% [1].jpg') } } };
  const writeScene = () => writeFile(canvas, JSON.stringify(scene));
  await writeScene();
  const routes = new Map(), opened = [];
  register({ add(route, handler) { routes.set(route.path, { ...route, handler }); } }, {
    ctx: { subprocess: { resolveExecutable: async () => 'stub-opener' } },
    runProcess: async (...args) => { opened.push(args); return { exitCode: 0 }; }
  });
  const route = routes.get('/dsh-canvas/video-board');
  assert.equal(route.method, 'POST');
  const request = async (body, sameOrigin = true) => {
    const bytes = Buffer.from(JSON.stringify({ project, cwd, ...body }));
    const req = Readable.from([bytes.subarray(0, 3), bytes.subarray(3)]);
    let status, result;
    await route.handler(req, {
      writeHead(code) { status = code; }, end(data) { result = JSON.parse(data); }
    }, { CORS: {}, sameOriginRequest: () => sameOrigin });
    return { status, ...result };
  };
  const run = (action, options = {}) => videoStoryboard({ project, action, ...options });
  return { cwd, project, canvas, scene, writeScene, request, run, opened };
}

test('video board requires same origin, an existing explicit project and bounded JSON', async t => {
  const { project, request, cwd, opened } = await setup(t);
  assert.equal((await request({ action: 'load' }, false)).status, 403);
  assert.equal((await request({ action: 'load', project: '' })).status, 400);
  assert.equal((await request({ action: 'save', project: cwd, board })).status, 400);
  assert.equal((await request({ action: 'load', project: './image' })).status, 400);
  assert.equal((await request({ action: 'save', board, extra: 'x'.repeat(512 * 1024) })).status, 413);
  assert.equal((await request({ action: 'load', cwd: join(cwd, 'missing') })).ok, false);
  const other = join(cwd, 'elsewhere');
  await mkdir(other);
  assert.equal((await request({ action: 'save', board, cwd: other })).status, 403);
  assert.equal((await request({ action: 'reveal', revision: 0, output: join(project, 'canvas.json') })).status, 404);
  assert.deepEqual(opened, []);
  assert.deepEqual(await readdir(project), ['canvas.json']);
});

test('only one concurrent revision commits and malformed state cannot be overwritten', async t => {
  const { project, request, canvas, run } = await setup(t);
  const initial = await readFile(canvas);
  assert.deepEqual(await request({ action: 'load' }), { status: 200, ok: true, board: { ratio: '16:9', shots: [] }, revision: 0 });
  assert.equal((await request({ action: 'load', graphVersion: 1 })).graphVersion, 1);
  const writes = await Promise.all([board, { ...board, ratio: '1:1' }].map(draft => request({ action: 'save', revision: 0, board: draft })));
  assert.deepEqual(writes.map(x => x.status).sort(), [200, 409]);
  const saved = writes.find(x => x.ok);
  const result = await run('load');
  assert.deepEqual(result.board, saved.board);
  assert.equal(result.revision, saved.revision);
  assert.equal((await request({ action: 'save', board })).status, 409);
  assert.equal((await request({ action: 'render', revision: 0 })).status, 409);
  assert.equal((await request({ action: 'render', revision: saved.revision, board: { ...board, shots: [] } })).status, 409);
  const path = join(project, '.dsh-storyboard.json');
  await writeFile(path, '{');
  await assert.rejects(run('save', { board, revision: saved.revision }), /损坏/);
  assert.equal(await readFile(path, 'utf8'), '{');
  assert.deepEqual(await readFile(canvas), initial);
  assert.deepEqual((await readdir(project)).sort(), ['.dsh-storyboard.json', 'canvas.json']);
});

test('invalid shot ranges, duplicate IDs, deleted sources and filter injection are rejected', async t => {
  const { run } = await setup(t);
  for (const patch of [{ id: '' }, { elementId: 'deleted' }, { elementId: 'text' }, { elementId: '../img' },
    { duration: 0.49 }, { duration: 16 }, { duration: NaN }, { motion: 'left,scale=100:90' }, { prompt: 'x'.repeat(2001) }]) {
    await assert.rejects(run('save', { board: { ...board, shots: [{ ...shot, ...patch }] } }));
  }
  for (const patch of [{ ratio: '2:1' }, { shots: [shot, shot] }, { shots: Array(31).fill(shot) }]) {
    await assert.rejects(run('save', { board: { ...board, ...patch } }));
  }
  await assert.rejects(run('render'), /添加分镜/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(run('save', { board, signal: controller.signal }), { name: 'AbortError' });
  const saved = await run('save', { board: { ...board, shots: [{ ...shot, path: '../file.png', prompt: '; -i movie=bad' }] } });
  assert.equal(saved.board.shots[0].path, undefined);
  assert.equal(saved.board.shots[0].prompt, '; -i movie=bad');
});

test('renders refuse URL, outside, oversized or invalid media; temporary files never remain', needsFFmpeg, async t => {
  const { project, cwd, scene, run, writeScene } = await setup(t);
  const outside = join(cwd, 'private.jpg');
  await writeFile(outside, 'unrelated');
  await run('save', { board });
  for (const file of [{ dshPath: outside }, { dshPath: 'https://example.invalid/img.jpg' },
    { dataURL: 'data:image/png;base64,SGVsbG8=' }, { dataURL: 'data:image/svg+xml;base64,AAAA' },
    { dataURL: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUv//////////' }]) {
    scene.files.f = file;
    await writeScene();
    await assert.rejects(run('render'), /第 1 镜/);
  }
  assert.deepEqual(await readdir(join(project, 'outputs')), []);
  assert.equal(await readFile(outside, 'utf8'), 'unrelated');
});

test('symlinked files and output directories cannot escape the project', { skip: process.platform === 'win32' }, async t => {
  const { project, cwd, run, scene, writeScene } = await setup(t);
  const target = join(cwd, 'private.jpg');
  await writeFile(target, 'unrelated');
  const boardPath = join(project, '.dsh-storyboard.json');
  await symlink(target, boardPath);
  await assert.rejects(run('save', { board }), /分镜存档/);
  assert.equal(await readFile(target, 'utf8'), 'unrelated');
  if (!available) return;
  await rm(boardPath);
  await run('save', { board });
  await symlink(cwd, join(project, 'outputs'));
  await assert.rejects(run('render'), /符号链接/);
  await rm(join(project, 'outputs'));
  scene.files.f.dshPath = join(project, 'input.jpg');
  await symlink(target, scene.files.f.dshPath);
  await writeScene();
  await assert.rejects(run('render'), /项目外/);
  assert.equal(await readFile(target, 'utf8'), 'unrelated');
});

function ffmpeg(...args) {
  return execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { maxBuffer: 8 * 1024 * 1024 });
}

function probe(path) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', path])).streams;
}

test('real H.264 has ordered JPEG and transparent PSD preview shots, accurate motion and safe reveal', needsFFmpeg, async t => {
  const { request, scene, writeScene, project, opened } = await setup(t);
  await writeFile(scene.files.f.dshPath, ffmpeg('-f', 'lavfi', '-i', 'color=c=red:s=120x120',
    '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1'));
  const png = ffmpeg('-f', 'lavfi', '-i', 'color=c=blue@0:s=120x120,format=rgba,drawbox=x=30:y=30:w=60:h=60:c=lime:t=fill:replace=1',
    '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1');
  scene.files.thumbnail = { dataURL: 'data:image/png;base64,' + png.toString('base64') };
  await writeScene();
  const shots = ['still', 'push', 'pull', 'left', 'right', 'still'].map((motion, i) =>
    ({ ...shot, id: String(i), motion, elementId: i === 5 ? 'psd' : 'img' }));
  const { revision } = await request({ action: 'save', board: { ...board, shots }, revision: 0 });
  const result = await request({ action: 'render', revision, output: '../ignored.mp4' });
  assert.equal(result.ok, true, result.error);
  const { output } = result;
  assert.equal(dirname(output), join(project, 'outputs'));
  const [stream, ...rest] = probe(output);
  assert.deepEqual(rest, []);
  assert.deepEqual([stream.codec_name, stream.width, stream.height, stream.pix_fmt, stream.avg_frame_rate, stream.nb_frames],
    ['h264', 1280, 720, 'yuv420p', '24/1', '72']);
  const data = ffmpeg('-i', output, '-vf', 'scale=160:90:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1');
  const pixel = (n, x, y = 45) => [...data.subarray(((n * 90 + y) * 160 + x) * 3, ((n * 90 + y) * 160 + x) * 3 + 3)];
  const bounds = n => {
    const xs = Array.from({ length: 160 }, (_, i) => i).filter(x => pixel(n, x)[0] > 125);
    return { width: xs.length, center: (xs[0] + xs.at(-1)) / 2 };
  };
  assert.ok(Math.abs(bounds(0).width - 90) <= 1);
  assert.ok(bounds(23).width > bounds(12).width + 5);
  assert.ok(bounds(24).width > bounds(35).width + 5);
  assert.ok(bounds(36).center > bounds(47).center + 10);
  assert.ok(bounds(48).center < bounds(59).center - 10);
  assert.ok(pixel(60, 80)[1] > 200);
  assert.ok(pixel(71, 42).every((v, i) => Math.abs(v - [17, 19, 24][i]) < 6));
  assert.equal((await request({ action: 'load' })).output, output);
  assert.equal((await request({ action: 'reveal', revision: 0 })).status, 409);
  assert.equal((await request({ action: 'reveal', revision, path: '../ignored' })).output, output);
  assert.equal(opened.length, 1);
  const newer = await request({ action: 'save', revision, board });
  assert.equal((await request({ action: 'load' })).output, undefined);
  assert.equal((await request({ action: 'reveal', revision: newer.revision })).status, 404);
  assert.equal(opened.length, 1);
});

test('portrait and square renders round cumulative timestamps and never overwrite outputs', needsFFmpeg, async t => {
  const { run, scene, project, writeScene } = await setup(t);
  const png = ffmpeg('-f', 'lavfi', '-i', 'color=c=orange:s=80x120', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1');
  await writeFile(join(project, 'shot.png'), png);
  scene.files.f = { dshPath: 'shot.png' };
  await writeScene();
  const shots = ['a', 'b'].map(id => ({ ...shot, id, duration: 0.52 }));
  let revision = 0;
  for (const [ratio, w, h] of [['9:16', 720, 1280], ['1:1', 960, 960]]) {
    revision = (await run('save', { revision, board: { ratio, shots } })).revision;
    const { output } = await run('render', { revision });
    const [stream] = probe(output);
    assert.deepEqual([stream.width, stream.height, stream.nb_frames], [w, h, '25']);
  }
  const { output } = await run('render', { revision });
  assert.equal((await run('load')).output, output);
  assert.equal((await readdir(join(project, 'outputs'))).length, 3);
  await rm(output);
  assert.ok((await run('load')).output);
});

test('a new canvas snapshot invalidates cached IDs; the stored board remains recoverable', async t => {
  const { run, scene, writeScene } = await setup(t);
  const original = await run('save', { board });
  scene.elements[0].isDeleted = true;
  await writeScene();
  await assert.rejects(run('save', { board, revision: original.revision }), /原图/);
  await assert.rejects(run('render', { revision: original.revision }), /原图/);
  assert.deepEqual(await run('load'), original);
  const cleared = await run('save', { board: { ratio: '1:1', shots: [] }, revision: original.revision });
  assert.ok(cleared.revision > original.revision);
});

test('cancelling an in-flight render releases its slot and leaves no partial MP4', needsFFmpeg, async t => {
  const { project, run, scene, writeScene } = await setup(t);
  const png = ffmpeg('-f', 'lavfi', '-i', 'testsrc2=s=480x320', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1');
  scene.files.f = { dataURL: 'data:image/png;base64,' + png.toString('base64') };
  await writeScene();
  const { revision } = await run('save', { board: { ...board, shots: [{ ...shot, duration: 15, motion: 'push' }] } });
  const controller = new AbortController();
  const outputs = join(project, 'outputs');
  const cancelled = assert.rejects(run('render', { revision, signal: controller.signal }), { name: 'AbortError' });
  for (let i = 0; i < 200; i++) {
    const files = await readdir(outputs).catch(() => []);
    if (files.some(name => name.startsWith('.dsh-video-'))) break;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  try {
    await assert.rejects(run('render', { revision }), /正在导出/);
  } finally {
    controller.abort();
    await cancelled;
  }
  assert.deepEqual(await readdir(outputs), []);
  const next = await run('save', { revision, board });
  assert.ok((await run('render', { revision: next.revision })).output);
});
