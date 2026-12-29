import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import { register } from '../../src/host/routes/text.routes.js';
import { videoPlan } from '../../src/host/services/video-plan.js';
import { TINY_PNG } from '../integration/api-requests.mjs';

const cwd = '/project', project = '/project/一段短片';
const modelSelection = { provider: 'test-only', model: 'vision', reasoningEffort: 'medium' };
const flower = { name: '花器.png', elementId: 'vase', dataURL: TINY_PNG, tone: [254, 220, 180] };
const tea = { name: '/tmp/tea/茶杯.png', elementId: 'tea', dataURL: TINY_PNG };
const input = { cwd, project, sessionId: 's1', images: [flower, tea], prompt: '陶艺，15秒，第二镜2秒慢推', count: 4, ratio: '1:1' };

function mock({ model = modelSelection, canRead = true, prepare, finish = 'stop', response } = {}) {
  const calls = [], saved = [];
  const chatContexts = new Map([['s1', { cwd, project, sessionId: 's1', modelSelection: model }]]);
  const ctx = {
    llm: {
      async resolveModelInfo(provider, model) {
        calls.push(['resolve', provider, model]);
        return { capabilities: { imageInput: canRead } };
      },
      async prepareCall(options, signal) {
        calls.push(['prepare', options, signal]);
        await prepare?.(chatContexts);
        return { config: {}, stream: async function* (request) {
          calls.push(['stream', request]);
          yield { type: 'text-delta', index: 0, text: response || JSON.stringify({ prompt: '暖色光下的陶艺', shots: Array.from({ length: 4 }, (_, i) =>
            ({ elementId: 'external', prompt: '陶器细节 ' + i, duration: 3, motion: 'pull' })) }) };
          yield { type: 'finish', reason: { kind: finish } };
        } };
      }
    },
    attachments: {
      async saveImage(value) { saved.push(value); return { id: 'id-' + saved.length }; }
    }
  };
  return { ctx, chatContexts, calls, saved };
}

test('没有模型时用本地构图、色调和连线顺序生成多图多镜草稿', async () => {
  const plan = await videoPlan({}, input);
  assert.equal(plan.mode, 'local');
  assert.match(plan.reason, /本地/);
  assert.match(plan.prompt, /陶艺.*方形/);
  assert.deepEqual(plan.shots.map(s => s.elementId), ['vase', 'vase', 'tea', 'tea']);
  assert.deepEqual(plan.shots.map(s => s.duration), [4.33, 2, 4.34, 4.33]);
  assert.match(plan.shots[0].prompt, /花器.*高光/);
  assert.match(plan.shots[1].prompt, /推进/);
  assert.match(plan.shots[2].prompt, /茶杯/);
  assert.equal(JSON.stringify(plan).includes('/tmp/'), false);
  assert.equal(new Set(plan.shots.map(s => s.prompt)).size, 4);
});

test('单图拆镜与纯文字计划，识别中文秒数、单镜时长和总时长', async () => {
  const make = (prompt, images = []) => videoPlan({}, { cwd, project, prompt, images });
  const single = await make('陶艺展示，分五镜，每一镜两秒', [flower]);
  assert.equal(single.shots.length, 5);
  assert.ok(single.shots.every(s => s.elementId === 'vase' && s.duration === 2));
  const text = await make('薄雾中的橘子园，20秒，每个镜头4秒');
  assert.equal(text.shots.length, 5);
  assert.ok(text.shots.every(s => !s.elementId && s.duration === 4 && s.prompt.includes('橘子园')));
  const ordered = await make('三镜，第一镜3秒向左移，第二镜4秒推近，第三镜2秒拉远');
  assert.deepEqual(ordered.shots.map(s => [s.duration, s.motion]), [[3, 'left'], [4, 'push'], [2, 'pull']]);
  assert.equal((await make('冬日山谷，90秒')).shots.length, 6);
  assert.equal((await make('夏日海边，五镜，十秒')).shots.reduce((sum, s) => sum + s.duration, 0), 10);
});

test('陶艺五镜按动作开头，暖粉转深蓝，结尾定格且不复述时长指令', async () => {
  const prompt = '做一支 15 秒陶艺广告，从暖粉陶土到深蓝釉面，第二镜 2 秒缓慢推进，最后定格。';
  const { shots } = await videoPlan({}, { ...input, prompt, count: 5 });
  assert.deepEqual(shots.map(s => s.duration), [3.25, 2, 3.25, 3.25, 3.25]);
  assert.equal(shots[1].motion, 'push');
  assert.equal(shots.at(-1).motion, 'still');
  assert.equal(new Set(shots.map(s => s.prompt.split('。')[0])).size, 5);
  assert.match(shots[0].prompt, /暖粉陶土/);
  assert.doesNotMatch(shots[0].prompt, /深蓝釉面/);
  assert.match(shots.at(-1).prompt, /^定格.*深蓝釉面/);
  assert.doesNotMatch(shots.at(-1).prompt, /拉远|暖粉陶土/);
  for (const shot of shots) {
    assert.match(shot.prompt, /陶艺/);
    assert.doesNotMatch(shot.prompt, /做一支|第二镜|15\s*秒|[，。]{2}/);
  }
});

test('首镜、末镜和最后一镜接受独立秒数和运镜约束', async () => {
  for (const ending of ['末镜', '最后一镜', '最后一个镜头', '尾镜', '收尾']) {
    const prompt = '茶具，12秒，首镜左移两秒，' + ending + '定格三秒。';
    const { shots } = await videoPlan({}, { cwd, project, prompt, images: [flower] });
    assert.deepEqual(shots.map(s => [s.duration, s.motion]), [[2, 'left'], [7, 'right'], [3, 'still']]);
  }
});

test('没有绑定匹配的会话、项目和当前模型时不上传、不发模型请求', async () => {
  const h = mock();
  for (const override of [
    { localOnly: true }, { sessionId: '' }, { sessionId: 's2' }, { cwd: '/another' },
    { project: '/another' }, { modelSelection: null }, { modelSelection: { ...modelSelection, model: 'other' } }
  ]) assert.equal((await videoPlan(h, { ...input, ...override })).mode, 'local');
  assert.deepEqual(h.saved, []);
  assert.deepEqual(h.calls, []);
  const noPick = mock({ model: null });
  assert.equal((await videoPlan(noPick, { ...input, modelSelection })).mode, 'local');
  assert.deepEqual(noPick.calls, []);
});

test('调用当前 DSH 会话，按参考图去向约束结果，保留用户指定的时长和运动', async () => {
  const h = mock();
  const result = await videoPlan(h, { ...input, provider: 'bogus', model: 'bogus', modelSelection });
  assert.equal(result.mode, 'model');
  assert.deepEqual(h.calls[0], ['resolve', modelSelection.provider, modelSelection.model]);
  assert.deepEqual(h.calls[1][1], { ...modelSelection, maxTokens: 3120 });
  assert.equal(h.saved.length, 2);
  const request = h.calls[2][1];
  assert.equal(request.purpose, 'canvas-video-plan');
  assert.deepEqual(request.messages[0].content.map(b => b.type), ['text', 'image', 'image']);
  assert.equal(request.messages[0].content[0].text.includes('茶杯.png'), false);
  assert.deepEqual(result.shots.map(s => s.elementId), ['vase', 'vase', 'tea', 'tea']);
  assert.deepEqual(result.shots[1], { duration: 2, motion: 'push', elementId: 'vase', prompt: '陶器细节 1' });
  assert.equal(result.shots.reduce((sum, s) => sum + s.duration, 0), 15);
});

test('明确不支持读图的模型仅处理文字，无附件，切换会话后不继续调用旧模型', async () => {
  const h = mock({ canRead: false });
  assert.equal((await videoPlan(h, input)).mode, 'local');
  assert.equal(h.calls.length, 1);
  const result = await videoPlan(h, { ...input, images: [] });
  assert.equal(result.mode, 'model');
  assert.deepEqual(h.saved, []);
  assert.equal(h.calls.at(-1)[1].messages[0].content.length, 1);
  const changed = mock({ prepare: contexts => contexts.clear() });
  assert.equal((await videoPlan(changed, input)).mode, 'local');
  assert.equal(changed.calls.some(([action]) => action === 'stream'), false);
});

test('模型异常或不完整时返回标明来源的草稿，取消时不生成伪结果', async () => {
  for (const setup of [
    { response: 'bad json' }, { response: '{"prompt":"片名","shots":[]}' }, { finish: 'max-tokens' },
    { prepare: () => { throw new Error('sensitive provider error'); } }
  ]) {
    const plan = await videoPlan(mock(setup), input);
    assert.equal(plan.mode, 'local');
    assert.equal(plan.shots.length, 4);
    assert.equal(JSON.stringify(plan).includes('sensitive'), false);
  }
  const controller = new AbortController();
  const h = mock({ prepare: () => controller.abort() });
  await assert.rejects(videoPlan(h, input, controller.signal), { name: 'AbortError' });
  assert.equal(h.calls.some(([action]) => action === 'stream'), false);
});

test('非法格式、超出镜头时长、无素材无文字在调用前拒绝', async () => {
  const h = mock();
  for (const override of [
    { count: 31 }, { count: .5 }, { ratio: '2:3' }, { prompt: '100秒' }, { prompt: '每镜0.2秒' },
    { images: [], prompt: ' ' }, { images: Array(7).fill(flower) }, { images: [{ ...tea, dataURL: 'https://example.invalid/' }] },
    { images: [{ ...tea, elementId: '../foreign' }] }, { images: [{ ...tea, dataURL: 'data:image/png;base64,abc' }] }
  ]) await assert.rejects(videoPlan(h, { ...input, ...override }), { code: 'INVALID_VIDEO_PLAN' });
  assert.deepEqual(h.calls, []);
});

test('分镜接口拒绝跨站访问、损坏的 JSON 和过大输入', async () => {
  let route;
  register({ add(spec, handler) { if (spec.path === '/dsh-canvas/video-plan') route = { ...spec, handler }; } }, {});
  assert.equal(route.method, 'POST');
  const request = async (bytes, origin = true, site = 'same-origin') => {
    const req = Readable.from([bytes.subarray(0, 4), bytes.subarray(4)]);
    req.headers = { 'sec-fetch-site': site };
    let status, body;
    await route.handler(req, { writeHead(s) { status = s; }, end(payload) { body = JSON.parse(payload); } },
      { CORS: {}, sameOriginRequest: () => origin });
    return { status, body };
  };
  const data = Buffer.from(JSON.stringify(input));
  assert.equal((await request(data, false)).status, 403);
  assert.equal((await request(data, true, 'cross-site')).status, 403);
  assert.equal((await request(Buffer.from('{'))).status, 400);
  assert.equal((await request(Buffer.alloc(12 * 1024 * 1024 + 1))).status, 413);
  const ok = await request(data);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.mode, 'local');
});
