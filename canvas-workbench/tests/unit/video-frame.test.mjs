import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import vm from 'node:vm';
import { register } from '../../src/host/routes/external.routes.js';
import { videoFrameHandler } from '../../src/host/services/video-frame.js';
import { TINY_PNG } from '../integration/api-requests.mjs';

const script = readFileSync(new URL('../../src/client/features/video-generation/01-GenerateFrame.js', import.meta.url), 'utf8');
const context = { cwd: '作品', project: '作品/项目', sessionId: 'current' };
const prompt = '向左转动陶瓷瓶';
const payload = { ...context, prompt, ratio: '16:9', images: [] };
const png = Buffer.from(TINY_PNG.split(',')[1], 'base64');
const reference = { id: 'ref', name: '参考图.png', url: TINY_PNG };

function harness({ generate, engine = 'dsh-codex' } = {}) {
  const calls = [], progress = [];
  const settings = async () => ({ engine, imageCount: 5, imageSize: 'auto' });
  const handler = videoFrameHandler({}, {
    settings,
    generate: async args => {
      calls.push(args);
      return generate ? generate(args) : { bytes: png };
    }
  });
  const request = async (body, { same = true, headers = {}, res = new EventEmitter() } = {}) => {
    const input = Buffer.from(JSON.stringify(body));
    const req = Readable.from([input.subarray(0, 4), input.subarray(4)]);
    req.headers = { 'content-type': 'application/json', ...headers };
    let status, result;
    res.writeHead = code => { status = code; };
    res.end = data => { result = JSON.parse(data); };
    await handler(req, res, { sameOriginRequest: () => same });
    return { status, result };
  };
  const fetch = async (path, init) => {
    assert.equal(path, '/dsh-canvas/video-frame');
    assert.equal(init.method, 'POST');
    const { status, result } = await request(JSON.parse(init.body));
    return { ok: status === 200, status, json: async () => result };
  };
  const run = vm.runInNewContext(script + '\ngenerateGraphFrame', { fetch, setInterval, clearInterval });
  return { calls, progress, request, run: data => run({ context, prompt, onProgress: s => progress.push(s), ...data }) };
}

test('图谱生图注册为 POST，文字与多张参考图各提交一次，保持设置数量不变', async () => {
  const routes = [];
  register({ add(spec) { routes.push(spec); } }, { ctx: {} });
  assert.equal(routes.find(r => r.path === '/dsh-canvas/video-frame').method, 'POST');
  const { run, calls, progress } = harness();
  const first = await run({ ratio: '9:16' });
  const second = await run({ ratio: '1:1', images: [reference, reference] });
  assert.equal(first.dataURL, TINY_PNG);
  assert.match(second.name, /^分镜-.*\.png$/);
  assert.notEqual(first.name, second.name);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].images, []);
  assert.equal(calls[0].settingsOverride.imageSize, '864x1536');
  assert.deepEqual(calls[1].images, [png, png]);
  assert.equal(calls[1].settingsOverride.dshCodexSize, '1024x1024');
  assert.ok(calls.every(c => c.engine === 'dsh-codex' && c.settingsOverride.imageCount === 1 && c.prompt === prompt));
  assert.match(progress[0], /提示词/);
  assert.match(progress[2], /2 张/);
  assert.match(progress.at(-1), /加入画布/);
});

test('引用缺失、跨站来源、不支持的画幅及过多参考图均不会调用模型', async () => {
  const { request, run, calls } = harness();
  await assert.rejects(run({ images: [{}] }), /参考图/);
  await assert.rejects(run({ prompt: '  ' }), /提示词/);
  await assert.rejects(run({ images: Array(6).fill(reference) }), /5 张/);
  for (const options of [{ same: false }, { headers: { 'sec-fetch-site': 'cross-site' } }])
    assert.equal((await request(payload, options)).status, 403);
  assert.equal((await request(payload, { headers: { 'content-type': 'text/plain' } })).status, 415);
  for (const patch of [
    { project: '' }, { ratio: '3:7' }, { prompt: '' }, { images: Array(6).fill(TINY_PNG) },
    { images: ['file:///tmp/image.png'] }, { images: [TINY_PNG.replace('png', 'jpeg')] },
    { images: ['data:image/png;base64,YWJj'] }
  ]) assert.equal((await request({ ...payload, ...patch })).status, 400);
  assert.equal(calls.length, 0);
});

test('只使用工作台选中的 Codex，不接受客户端覆盖引擎、批次数或端点', async () => {
  const { run, calls } = harness({ engine: 'api' });
  await assert.rejects(run({}), /仅使用 Codex/);
  assert.equal(calls.length, 0);
  const current = harness();
  const reply = await current.request({ ...payload, engine: 'api', imageCount: 5, apiBaseUrl: 'https://example.invalid' });
  assert.equal(reply.status, 200);
  assert.equal(current.calls[0].engine, 'dsh-codex');
  assert.equal(current.calls[0].settingsOverride.apiBaseUrl, undefined);
  assert.equal(current.calls[0].settingsOverride.imageCount, 1);
});

test('凭据与额度错误可读，不泄漏原始消息、不回退重试，坏图片不报告成功', async () => {
  for (const [message, pattern] of [['signed out', /登录/], ['HTTP 429', /额度/], ['unknown', /未自动重试/]]) {
    const { run, calls } = harness({ generate() { throw Error(message + ' sensitive-request-data'); } });
    await assert.rejects(run({}), error => pattern.test(error.message) && !error.message.includes('sensitive-request-data'));
    assert.equal(calls.length, 1);
  }
  await assert.rejects(harness({ generate: () => ({ bytes: Buffer.from('wrong') }) }).run({}), /图片无效/);
});

test('生成前取消不调用模型，断开连接会中止进行中的请求', async () => {
  const res = new EventEmitter();
  const { request, run, calls } = harness({ generate({ signal }) {
    res.emit('close');
    signal.throwIfAborted();
  } });
  await assert.rejects(run({ signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
  const result = await request(payload, { res });
  assert.equal(result.status, undefined);
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(res.listenerCount('close'), 0);
});
