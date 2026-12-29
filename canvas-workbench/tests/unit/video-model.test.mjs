import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/external.routes.js';
import { createVideoModelRunner, videoModelHandler } from '../../src/host/services/video-model.js';
import { TINY_PNG } from '../integration/api-requests.mjs';

// API export fixture and loopback transport double. No real service, weights,
// user configuration, credentials or outbound connections are involved.
const workflow = {
  1: { class_type: 'LoadImage', inputs: { image: 'original.png' } },
  2: { class_type: 'CLIPTextEncode', inputs: { text: 'original' } },
  3: { class_type: 'CLIPTextEncode', inputs: { text: 'avoid camera shake' } },
  4: { class_type: 'WanImageToVideo', inputs: { width: 832, height: 480, length: 81, start_image: ['1', 0], positive: ['2', 0], negative: ['3', 0] } },
  5: { class_type: 'KSampler', inputs: { positive: ['4', 0], negative: ['4', 1], latent_image: ['4', 2] } },
  6: { class_type: 'VAEDecode', inputs: { samples: ['5', 0] } },
  7: { class_type: 'CreateVideo', inputs: { images: ['6', 0], fps: 16 } },
  8: { class_type: 'SaveVideo', inputs: { video: ['7', 0], format: 'mp4', filename_prefix: 'demo' } }
};
const ltx = {
  ...workflow,
  4: { class_type: 'LTXVImgToVideo', inputs: { width: 512, height: 288, length: 49, image: ['1', 0], positive: ['2', 0], negative: ['3', 0] } },
  5: { class_type: 'SamplerCustom', inputs: { positive: ['9', 0], negative: ['9', 1], latent_image: ['4', 2], sigmas: ['10', 0], sampler: ['11', 0] } },
  9: { class_type: 'LTXVConditioning', inputs: { positive: ['4', 0], negative: ['4', 1], frame_rate: 25 } },
  10: { class_type: 'ManualSigmas', inputs: { sigmas: '1, 0.8, 0' } },
  11: { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } }
};
const parameters = { imageData: TINY_PNG, prompt: '陶瓷花瓶旋转半圈，缓慢推进', ratio: '9:16', duration: 3 };
const stream = (data, statusCode = 200) => Object.assign(Readable.from([
  Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data))
]), { statusCode });

async function fixture(t, options = {}) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'dsh-comfy-test-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const project = join(cwd, '测试项目');
  const path = join(cwd, 'workflow.json');
  await mkdir(project);
  await writeFile(join(project, 'canvas.json'), '{"elements":[]}');
  if (!options.missing) await writeFile(path, JSON.stringify(options.flow ?? workflow));
  const calls = [];
  let historyCalls = 0;
  const transport = async (url, request) => {
    calls.push({ url, ...request });
    if (options.transport) return options.transport(url, request);
    if (url === '/system_stats') return stream({ system: {}, devices: [] });
    if (url === '/upload/image') {
      const filename = request.body.toString('latin1').match(/filename="([^"]+)"/)[1];
      return stream({ name: filename, type: 'input', subfolder: '' });
    }
    if (url === '/prompt') return stream({ prompt_id: 'task-id' });
    if (url === '/history/task-id') {
      if (!historyCalls++) return stream({});
      const graph = JSON.parse(calls.find(c => c.url === '/prompt').body).prompt;
      const filename = graph[8].inputs.filename_prefix + '_00001_.mp4';
      const video = { type: 'output', subfolder: '', filename, ...options.output };
      return stream({ 'task-id': {
        status: { completed: !options.jobError },
        outputs: { 8: { [options.videoKey || 'images']: [video] } }
      } });
    }
    if (url.startsWith('/view?')) return stream(options.video || Buffer.from('not-a-video'));
    throw Error('unrecognised endpoint');
  };
  const config = { workflow: () => path, transport, pollMs: 1 };
  const handler = videoModelHandler({ chatContexts: new Map() }, config);
  const runner = createVideoModelRunner(config);
  const run = async (body, { method = body ? 'POST' : 'GET', same = true, headers = {}, res = new EventEmitter() } = {}) => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ cwd, project, ...body }))]),
      { method, headers: { 'content-type': 'application/json', ...headers } });
    const receipt = {};
    res.writeHead = code => { receipt.status = code; };
    res.end = data => { receipt.body = JSON.parse(data); };
    await handler(req, res, { sameOriginRequest: () => same });
    return receipt;
  };
  return { cwd, project, path, run, calls, runner };
}

test('无配置、未接入首帧、非原生或云工作流时不探测也不发送', async t => {
  const routes = [];
  register({ add(spec) { routes.push(spec); } }, {});
  assert.ok(routes.some(r => r.path === '/dsh-canvas/video-model'));
  for (const setup of [
    { missing: true },
    { flow: { ...workflow, 1: { class_type: 'UnknownNode', inputs: {} } } },
    { flow: { ...workflow, 9: { class_type: 'CloudVideo', inputs: {} } } },
    { flow: { ...workflow, 4: { ...workflow[4], inputs: { ...workflow[4].inputs, start_image: null } } } }
  ]) {
    const { run, calls } = await fixture(t, setup);
    assert.deepEqual((await run()).body, { ok: true, available: false });
    assert.equal((await run(parameters)).body.ok, false);
    assert.equal(calls.length, 0);
  }
});

test('兼容 PowerShell 导出的带 BOM 工作流', async t => {
  const {run,path} = await fixture(t);
  await writeFile(path,'\ufeff'+JSON.stringify(workflow));
  assert.equal((await run()).body.available,true);
});

test('配置就绪只探测本地服务，非同源、无效项目或错误首帧不提交', async t => {
  const { run, calls, cwd } = await fixture(t);
  assert.deepEqual((await run()).body, { ok: true, available: true, label: 'ComfyUI · Wan' });
  assert.equal((await run(parameters, { same: false })).status, 403);
  assert.equal((await run(parameters, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await run(parameters, { headers: { 'content-type': 'text/plain' } })).status, 415);
  for (const changes of [{ duration: 16 }, { ratio: '3:2' }, { project: cwd }, { imageData: 'file:///input.png' }, { prompt: '' }])
    assert.equal((await run({ ...parameters, ...changes })).body.ok, false);
  assert.deepEqual(calls.map(c => c.url), ['/system_stats']);
  const down = await fixture(t, { transport: () => stream({}, 302) });
  assert.equal((await down.run()).body.available, false);
  assert.equal((await down.run(parameters)).status, 502);
  assert.equal(down.calls.length, 2);
});

test('仅接受当前任务的输出，拒绝其他路径、失败任务与无视频轨道的文件', async t => {
  for (const options of [{ output: { subfolder: '../outside' } }, { output: { filename: 'previous.mp4' } }, { jobError: true }, {}]) {
    const { run, calls, project } = await fixture(t, options);
    const response = await run(parameters);
    assert.equal(response.body.ok, false);
    if (options.jobError || options.output) assert.ok(!calls.some(c => c.url.startsWith('/view')));
    else {
      assert.equal(response.status, 415);
      assert.deepEqual(await readdir(join(project, '.dsh-video-media')), []);
    }
  }
});

function makeVideo(t) {
  const mp4 = spawnSync('ffmpeg', ['-loglevel', 'error', '-nostdin', '-f', 'lavfi', '-i', 'color=c=blue:s=32x32:d=0.5',
    '-c:v', 'libx264', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1']);
  if (mp4.error?.code === 'ENOENT' || /Unknown encoder/.test(mp4.stderr)) return t.skip('需要 FFmpeg 和 libx264');
  assert.equal(mp4.status, 0);
  return mp4.stdout;
}

test('本机模拟队列执行，取回真实 MP4 且只写入项目媒体库', async t => {
  const video = makeVideo(t);
  if (!video) return;
  const { run, calls, project, path } = await fixture(t, { video });
  const reply = await run({ ...parameters, url: 'https://example.invalid', workflow: {} });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  assert.match(reply.body.mediaId, /^[a-f0-9-]+\.mp4$/);
  assert.deepEqual(await readFile(join(project, '.dsh-video-media', reply.body.mediaId)), video);
  assert.deepEqual(await readdir(project), ['.dsh-video-media', 'canvas.json']);
  assert.deepEqual(JSON.parse(await readFile(path)), workflow);
  assert.deepEqual(calls.slice(0, 4).map(c => c.url), ['/upload/image', '/prompt', '/history/task-id', '/history/task-id']);
  const { prompt: graph } = JSON.parse(calls[1].body);
  assert.equal(graph[2].inputs.text, parameters.prompt);
  assert.equal(graph[3].inputs.text, workflow[3].inputs.text);
  assert.ok(calls[0].body.includes(Buffer.from(graph[1].inputs.image)));
  assert.equal(graph[4].inputs.width / graph[4].inputs.height, 9 / 16);
  assert.equal(graph[4].inputs.length % 4, 1);
  assert.equal(graph[4].inputs.length / graph[7].inputs.fps, 3);
  assert.match(calls[4].url, /^\/view\?type=output&filename=DSH-/);
});

test('LTX-Video 通过已保存连线传入首帧，时长、帧率、条件同步且保留模板', async t => {
  const video = makeVideo(t);
  if (!video) return;
  for (const [ratio, width, height, duration, frames] of [
    ['9:16', 288, 512, 3, 49], ['16:9', 512, 288, 0.5, 9], ['1:1', 384, 384, 2.2, 33]
  ]) {
    const { calls, project, path, run, runner } = await fixture(t, { flow: ltx, video, videoKey: 'videos' });
    const probe = { ok: true, available: true, label: 'ComfyUI · LTX-Video', shortLabel: 'LTX' };
    assert.deepEqual((await run()).body, probe);
    assert.deepEqual(await runner({ probe: true }), probe);
    const result = await runner({ body: { ...parameters, ratio, duration }, root: project });
    assert.equal(result.ok, true);
    assert.deepEqual(await readFile(join(project, '.dsh-video-media', result.mediaId)), video);
    assert.deepEqual(JSON.parse(await readFile(path)), ltx);
    const graph = JSON.parse(calls.find(c => c.url === '/prompt').body).prompt;
    assert.equal(graph[2].inputs.text, parameters.prompt);
    assert.deepEqual(graph[3], ltx[3]);
    assert.deepEqual(graph[4].inputs, { ...ltx[4].inputs, width, height, length: frames, batch_size: 1 });
    assert.equal(graph[7].inputs.fps, frames / duration);
    assert.equal(graph[9].inputs.frame_rate, graph[7].inputs.fps);
    assert.deepEqual(graph[10], ltx[10]);
    assert.ok(calls.find(c => c.url === '/upload/image').body.includes(Buffer.from(graph[1].inputs.image)));
  }
});

test('LTX-Video 拒绝断开的首帧、正向条件和潜变量', async t => {
  for (const [id, patch] of [[4, { image: null }], [9, { positive: ['4', 1] }], [5, { latent_image: ['4', 0] }]]) {
    const flow = structuredClone(ltx);
    Object.assign(flow[id].inputs, patch);
    const { runner, project, calls } = await fixture(t, { flow });
    assert.deepEqual(await runner({ probe: true }), { ok: true, available: false });
    await assert.rejects(runner({ body: parameters, root: project }), { status: 400 });
    assert.equal(calls.length, 0);
  }
});

test('桌面和 Agent 共享本机推理锁，取消等待后释放', async t => {
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const controller = new AbortController();
  const { runner, project } = await fixture(t, {
    flow: ltx, transport: (_, { signal }) => new Promise((_, reject) => {
      started();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })
  });
  const other = await fixture(t, { jobError: true });
  const job = runner({ body: parameters, root: project, signal: controller.signal });
  try {
    await ready;
    assert.equal((await other.run(parameters)).status, 409);
    assert.equal(other.calls.length, 0);
    assert.equal((await other.run()).body.available, true);
    await assert.rejects(other.runner({ body: parameters, root: other.project }), { status: 409 });
  } finally {
    controller.abort();
    await assert.rejects(job, { name: 'AbortError' });
  }
  assert.equal((await other.run(parameters)).status, 502);
  assert.equal(other.calls.filter(c => c.url === '/prompt').length, 1);
});

test('低内存工作流只接受内置四节点，探测排队状态，提前阻止过长镜头', async t => {
  const flow = JSON.parse(await readFile(new URL('../../../docs/ltx-staged-api.json', import.meta.url)));
  const instance = await fixture(t, { flow, transport: url => {
    if (url === '/system_stats') return stream({ system: {}, devices: [] });
    if (url === '/object_info/DSHLTXStaged') return stream({ DSHLTXStaged: {} });
    if (url === '/prompt') return stream({ exec_info: { queue_remaining: 1 } });
    throw Error('unexpected');
  } });
  const info = await instance.runner({ probe: true });
  assert.equal(info.available, true);
  assert.equal(info.busy, true);
  assert.equal(info.maxSeconds, 5);
  await assert.rejects(instance.runner({ body: { ...parameters, duration: 6 }, root: instance.project }), /5 秒/);
  assert.equal(instance.calls.length, 3);
  const unsafe = await fixture(t, { flow: { ...flow, 5: workflow[2] } });
  assert.equal((await unsafe.runner({ probe: true })).available, false);
  assert.equal(unsafe.calls.length, 0);
});

test('远程生成必须确认、匹配配置版本和参数，未授权不调用 API，也不回落本机', async () => {
  const profile = { id:'a', version:'rev1', resolutions:['720p'], durations:[4] };
  const body = { ...parameters, modelId:'a', modelVersion:'rev1', duration:4, resolution:'720p', allowRemote:true };
  let calls = 0;
  const run = createVideoModelRunner({ settings:async () => ({ models:[profile] }),
    transport:assert.fail, remote:async input => { calls++; assert.equal(input.profile, profile); return input.body.duration; } });
  const send = patch => run({root:tmpdir(), body:{ ...body, ...patch }});
  for (const [patch, status] of [[{allowRemote:false},403],[{modelId:'removed'},404],[{modelVersion:'old'},409],
    [{resolution:'480p'},400],[{duration:8},400],[{modelId:'local'},400]]) {
    await assert.rejects(send(patch), { status });
  }
  assert.equal(calls, 0);
  assert.equal(await send({}), 4);
  assert.equal(calls, 1);
});
