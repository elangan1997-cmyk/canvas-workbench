import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { createCanvasAutomation } from '../../src/host/services/canvas-automation.js';
import { automationToolSpec } from '../../src/host/services/canvas-automation-tool.js';

const shot = { id: 's1', elementId: 'first', duration: 0.5, motion: 'push', prompt: '慢慢推近包装细节' };
const board = { ratio: '9:16', shots: [shot] };
const save = { action: 'video_save', board, base_revision: 0 };
const load = { action: 'video_load' };
const render = { action: 'video_render' };
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=';

async function fixture(t, video) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canvas-agent-video-')));
  // video_load and video_prepare read the host catalog. Keep every test
  // independent of the desktop user's model choices and credentials.
  const home = join(root, 'home'), previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
  });
  const cwd = join(root, '聊天目录'), project = join(root, '当前项目'), other = join(root, '其他项目');
  const context = { sessionId: 'mine', cwd, project };
  const chatContexts = new Map([['mine', context], ['other', { sessionId: 'other', cwd, project: other }]]);
  const scene = {
    elements: [
      { type: 'image', id: 'first', fileId: 'a', x: 1, y: 2, width: 20, height: 30, customData: { dshFileName: '包装.png', dshSourcePath: '/private/source.png' } },
      { type: 'image', id: 'second', fileId: 'a' },
      { type: 'image', id: 'gone', isDeleted: true }, { type: 'text', id: 'text' }
    ],
    dshMeta: { revision: 1234 }, files: { a: { dataURL: pixel } }
  };
  await mkdir(cwd);
  for (const path of [project, other]) {
    await mkdir(path);
    await writeFile(join(path, 'canvas.json'), JSON.stringify(scene));
  }
  const canvasAutomationContexts = new Map([['mine', { project, selectedIds: ['text', 'first', 'gone'], at: Date.now() }]]);
  const service = createCanvasAutomation({ chatContexts, canvasAutomationContexts, stateWriteChains: new Map(),
    async writeManagedImage(root, name, data) {
      assert.equal(data, pixel);
      const path = join(root, 'assets', name);
      await writeFile(path, Buffer.from(data.split(',')[1], 'base64'));
      return { name, path };
    }
  }, { video, root: join(root, 'jobs') });
  t.after(async () => { await service.dispose(); await rm(root, { recursive: true, force: true }); });
  const controller = new AbortController();
  const exec = { agent: { session: { id: 'mine' } }, signal: controller.signal };
  const tool = defineTool(automationToolSpec(service, sid => chatContexts.get(sid)));
  return { run: args => tool.execute(args, exec), context, project, other, service, exec, controller, home };
}

test('video_load includes live image selection without paths and keeps the storyboard version separate', async t => {
  const { run, project } = await fixture(t);
  assert.deepEqual((await run({ action: 'capabilities' })).video.actions, ['video_montage', 'video_post', 'video_prepare', 'video_variant', 'video_frame', 'video_join', 'video_model', 'video_load', 'video_save', 'video_render']);
  assert.equal((await run({ action: 'inspect' })).revision, 1234);
  const result = await run(load);
  assert.equal(result.project, project);
  assert.equal(result.revision, 0);
  assert.equal(result.selectedCount, 1);
  assert.deepEqual(result.selectedImages, [{ elementId: 'first', name: '包装.png', x: 1, y: 2, width: 20, height: 30 }]);
  assert.deepEqual(result.board, { ratio: '16:9', shots: [] });
});

test('video_save preserves ordered shots, rejects stale writes and renders, and isolates sessions', async t => {
  const { run, exec, project } = await fixture(t);
  const edited = { ratio: '1:1', shots: [shot, { ...shot, id: 's2', elementId: 'second', duration: 15, motion: 'right', prompt: '' }] };
  const receipt = await run({ ...save, board: edited, source_project: project });
  assert.ok(receipt.revision > 0);
  assert.deepEqual(receipt.board, edited);
  for (const action of [save, { ...render, base_revision: 0 }]) {
    await assert.rejects(run(action), error => error.status === 409 && /video_load/.test(error.message));
  }
  assert.deepEqual((await run(load)).board, edited);
  exec.agent.session.id = 'other';
  assert.equal((await run(load)).revision, 0);
  await assert.rejects(run({ ...save, source_project: project }), /当前聊天/);
  exec.agent.session.id = 'mine';
  const saved = await run({ ...save, base_revision: receipt.revision });
  assert.ok(saved.revision > receipt.revision);
  assert.deepEqual((await run(load)).board, board);
});

test('video actions cannot bypass scope, version checks or the saved-board-only render flow', async t => {
  const { run, other, context, exec, controller } = await fixture(t);
  for (const action of [
    { ...load, source_project: other }, { ...save, paths: [other] }, { ...save, allow_generation: true },
    { ...render, base_revision: 0, output_parent: other }, { ...render, board, base_revision: 0 }
  ]) await assert.rejects(run(action), /当前/);
  for (const action of [{ action: 'video_save', board }, render]) await assert.rejects(run(action), /base_revision/);
  for (const base_revision of [-1, 0.1, Number.MAX_SAFE_INTEGER + 1]) {
    for (const action of [save, render]) await assert.rejects(run({ ...action, base_revision }), /base_revision/);
  }
  await assert.rejects(run({ action: 'video_save', base_revision: 0 }), /board/);
  assert.equal((await run(load)).revision, 0);
  exec.agent.session.id = '';
  await assert.rejects(run(load), /会话/);
  exec.agent.session.id = 'mine';
  context.sessionId = 'invalid';
  await assert.rejects(run(save), /当前聊天/);
  context.sessionId = 'mine';
  context.project = other + '/../当前项目';
  await assert.rejects(run(save), /本地画布项目/);
  context.project = '';
  await assert.rejects(run(load), /当前聊天/);
  controller.abort();
  await assert.rejects(run(save), { name: 'AbortError' });
});

test('SDK schema and local service reject invalid shot data with no partial saves', async t => {
  const { run } = await fixture(t);
  const changeShot = changes => run({ ...save, board: { ...board, shots: [{ ...shot, ...changes }] } });
  await assert.rejects(run({ ...save, board: { ...board, ratio: '2:1' } }), /ratio/);
  await assert.rejects(changeShot({ motion: 'shell' }), /motion/);
  await assert.rejects(changeShot({ sourcePath: '/other' }), /sourcePath/);
  for (const duration of [0.49, 15.01]) await assert.rejects(changeShot({ duration }), /时长/);
  await assert.rejects(changeShot({ elementId: 'gone' }), /原图/);
  await assert.rejects(changeShot({ elementId: 'text' }), /原图/);
  assert.equal((await run(load)).revision, 0);
});

test('video_save 保存完整节点和连线，旧 Agent 省略 graph 保留原图，不自动运行节点', async t => {
  const { run, project, service } = await fixture(t);
  const caps = (await run({ action: 'capabilities' })).video.graph;
  assert.equal(caps.executeOnSave, false);
  assert.equal(caps.preserveWhenOmitted, true);
  assert.deepEqual(caps.targets.video, ['image']);
  service.submit = service.open = () => assert.fail('视频草稿不能触发后台任务或打开文件');
  const graph = {
    nodes: [
      { id: 'i', type: 'image', x: 0, y: 0, elementId: 'first', elementIds: ['first', 'second'] },
      { id: 'p', type: 'prompt', x: 0, y: 300, content: '只保存为提示词，不运行' },
      { id: 's', type: 'storyboard', x: 300, y: 0, drafts: ['产品特写'], count: 1 },
      { id: 'o', type: 'output', x: 700, y: 0, ratio: '9:16' }
    ],
    edges: [{ id: 'e', from: 'i', to: 's' }, { id: 'f', from: 'p', to: 's' }, { id: 'g', from: 's', to: 'o' }]
  };
  const saved = await run({ ...save, board: { ...board, graph } });
  assert.deepEqual(saved.board.graph, graph);
  const legacy = await run({ ...save, base_revision: saved.revision, board: { ...board, shots: [{ ...shot, duration: 2 }] } });
  assert.deepEqual(legacy.board.graph, graph);
  assert.deepEqual((await run(load)).board, legacy.board);
  assert.deepEqual((await readdir(project)).sort(), ['.dsh-storyboard.json', 'canvas.json']);
});

test('Agent 拒绝执行字段、跨项目路径、循环连线、错误方向和多来源图片', async t => {
  const { run } = await fixture(t);
  const image = { id: 'i', type: 'image', x: 0, y: 0 };
  const edit = { id: 'e', type: 'edit', x: 300, y: 0 };
  const link = { id: 'a', from: 'i', to: 'e' };
  const attempt = (nodes, edges = []) => run({ ...save, board: { ...board, graph: { nodes, edges } } });
  await assert.rejects(attempt([{ ...image, run: true }]), /run/);
  await assert.rejects(attempt([{ ...image, mediaId: '../private.mp4' }]), /mediaId/);
  await assert.rejects(attempt([image, edit], [{ ...link, url: 'https://example.invalid' }]), /url/);
  await assert.rejects(attempt([image, edit], [link, { id: 'b', from: 'e', to: 'i' }]), /循环/);
  await assert.rejects(attempt([image, { ...edit, type: 'video' }], [link]), /方向/);
  await assert.rejects(attempt([image, edit, { ...edit, id: 'x' }],
    [{ id: 'a', from: 'e', to: 'i' }, { id: 'b', from: 'x', to: 'i' }]), /上游/);
  await assert.rejects(attempt([{ ...image, type: 'output' }, { ...edit, type: 'output' }]), /输出/);
  assert.equal((await run(load)).revision, 0);
});

test('video_load discards an out-of-date selection after a project switch', async t => {
  const { run, context, service, other, project } = await fixture(t);
  service.inspect = async () => ({ project: other, elements: [] });
  await assert.rejects(run(load), /项目不一致/);
  service.inspect = async () => { context.project = other; return { project, elements: [] }; };
  await assert.rejects(run(load), /项目已切换/);
});

test('video_render exports the saved revision into the active project with local FFmpeg', async t => {
  const { run, project } = await fixture(t);
  const { revision } = await run(save);
  let result;
  try { result = await run({ ...render, base_revision: revision }); }
  catch (error) {
    if (error.status === 503 && /FFmpeg/.test(error.message)) return t.skip(error.message);
    throw error;
  }
  assert.equal(result.revision, revision);
  assert.deepEqual(result.board, board);
  assert.equal(dirname(result.output), join(project, 'outputs'));
  assert.equal((await readFile(result.output)).toString('ascii', 4, 8), 'ftyp');
});

const setup = { ...save, action: 'video_prepare', prompt: '测试陶艺分镜', motion_prompts: ['Camera tracks the glaze.'] };
const frameArgs = { action: 'video_frame', node_id: 'edit-1', allow_generation: true, max_image_requests: 1 };
const modelArgs = { action: 'video_model', node_id: 'out-1', allow_generation: true };
test('自动连线、授权生图、首帧回写、模型回传、重复执行和活动状态', async t => {
  let frames = 0, clips = 0;
  const { run, project, service } = await fixture(t, {
    frame: async (_, body) => {
      assert.equal(service.videoActivity(project).nodeId, 'edit-1');
      assert.ok(Number.isSafeInteger(service.videoActivity(project).startedAt));
      assert.deepEqual(body.images, [pixel]);
      assert.ok(body.prompt.includes(shot.prompt));
      frames++;
      return { dataURL: pixel };
    },
    model: async input => {
      if (input.probe) return { available: true, label: 'LTX' };
      assert.equal(input.body.prompt, setup.motion_prompts[0]);
      assert.equal(input.body.imageData, pixel);
      assert.equal(input.root, project);
      clips++;
      return { mediaId: '326dfece-4d7e-4000-b11b-3daf48f7d392.mp4' };
    }
  });
  const saved = await run(setup), base_revision = saved.revision;
  assert.equal(saved.nodes, 9); assert.equal(saved.edges, 8);
  await assert.rejects(run(setup), /已有/);
  for (const args of [{ ...frameArgs, allow_generation: false }, { ...frameArgs, max_image_requests: 2 }, modelArgs])
    await assert.rejects(run({ ...args, base_revision }), /授权|首帧/);
  assert.equal(frames + clips, 0);
  const frame = await run({ ...frameArgs, base_revision });
  assert.ok(frame.elementId);
  assert.equal((await run(load)).board.shots[0].elementId, frame.elementId);
  assert.equal((await run({ action: 'inspect' })).elements.filter(e => e.type === 'image').length, 3);
  await assert.rejects(run({ ...frameArgs, base_revision }), /版本/);
  await assert.rejects(run({ ...frameArgs, base_revision: frame.revision }), /已有/);
  const output = await run({ ...modelArgs, base_revision: frame.revision });
  assert.equal((await run(load)).board.graph.nodes.find(n => n.id === 'out-1').mediaId, output.mediaId);
  await assert.rejects(run({ ...modelArgs, base_revision: output.revision }), /已有/);
  assert.equal(frames, 1); assert.equal(clips, 1);
  assert.equal(service.videoActivity(project), undefined);
});
test('Agent 生成中途发生分镜冲突，保留后来编辑与已生成图片', async t => {
  const { run, project, service } = await fixture(t, {
    frame: async () => {
      const { revision } = await run(load);
      await run({ ...save, board: { ...board, ratio: '1:1' }, base_revision: revision });
      return { dataURL: pixel };
    }
  });
  const { revision } = await run(setup);
  await assert.rejects(run({ ...frameArgs, base_revision: revision }), /结果 ID/);
  assert.equal((await run(load)).board.ratio, '1:1');
  assert.equal((await readdir(join(project, 'assets'))).length, 1);
  assert.equal(service.videoActivity(project), undefined);
});

test('合片只接受有效本项目镜头，生成可播放结果并复用相同顺序的成片', async t => {
  const { run, project } = await fixture(t);
  const { revision } = await run(save);
  let source;
  try { source = await run({ ...render, base_revision: revision }); }
  catch (e) { if (e.status === 503) return t.skip(e.message); throw e; }
  const clips = ['1','2'].map(d => ({ id: 'o' + d, type: 'output', sourceKey: 'branch', x: 0, y: Number(d) * 360,
    mediaId: '326dfece-4d7e-4000-b11b-3daf48f7d39' + d + '.mp4' }));
  const dir = join(project, '.dsh-video-media');
  await mkdir(dir);
  for (const clip of clips) await writeFile(join(dir, clip.mediaId), await readFile(source.output));
  const saved = await run({ ...save, base_revision: revision, board: { ...board, graph: { nodes: clips, edges: [] } } });
  const args = { action: 'video_join', base_revision: saved.revision, node_ids: ['o1','o2'] };
  await assert.rejects(run({ ...args, node_ids: ['o1','bad'] }), /视频|MP4/);
  await assert.rejects(run({ ...args, node_ids: ['o1','o1'] }), /不同/);
  const film = await run(args);
  assert.equal(dirname(film.output), join(project, 'outputs'));
  assert.equal((await readFile(film.output)).toString('ascii', 4, 8), 'ftyp');
  assert.equal((await run({ ...args, base_revision: film.revision })).reused, true);
  assert.equal((await run(load)).board.graph.nodes.length, 3);
  await run({ ...args, base_revision: film.revision, node_ids: ['o2','o1'] });
  const films = (await run(load)).board.graph.nodes.filter(n => n.type === 'video');
  assert.equal(films.length, 2);
  assert.match(films[1].label, /V2/);
  assert.ok(films[1].y >= films[0].y + 296 || films[1].x >= films[0].x + 270);
});

test('video_variant 复用单首帧，仅存新分支，保留原片、成片和原提示词，显式授权后只生成新镜', async t => {
  let calls = 0;
  const prompt = 'Only the water ripples slowly.';
  const { run, project, other } = await fixture(t, {
    frame: () => assert.fail('不可重做首帧'),
    model: async input => {
      calls++;
      if (input.probe) return { available: true, label: 'LTX' };
      assert.equal(input.body.prompt, prompt);
      assert.equal(input.body.imageData, pixel);
      assert.equal(input.body.duration, 2);
      return { mediaId: '326dfece-4d7e-4000-b11b-3daf48f7d392.mp4' };
    }
  });
  const mediaId = '326dfece-4d7e-4000-b11b-3daf48f7d391.mp4';
  const graph = { nodes: [
    { id: 'f', type: 'image', x: 0, y: 0, elementId: 'first' },
    { id: 'm', type: 'prompt', x: 0, y: 300, content: 'Old motion' },
    { id: 'o', type: 'output', x: 330, y: 60, mediaId, duration: 2 },
    { id: 'variant-1', type: 'video', x: 660, y: 0, output: 'branch-1679000000999-1679000001000-' + mediaId }
  ], edges: [{ id: 'a', from: 'f', to: 'o' }, { id: 'b', from: 'm', to: 'o' }] };
  const saved = await run({ ...save, board: { ...board, graph } });
  const args = { action: 'video_variant', base_revision: saved.revision, node_id: 'o', prompt };
  for (const patch of [{ source_project: other }, { node_id: 'm' }, { prompt: ' ' }, { allow_generation: true }, { prompt: 'a'.repeat(4001) }])
    await assert.rejects(run({ ...args, ...patch }));
  const variant = await run({ ...args, source_project: project });
  assert.equal(variant.nodeId, 'variant-2');
  assert.ok(variant.revision > saved.revision);
  assert.equal(calls, 0);
  await assert.rejects(run(args), /版本/);
  const next = (await run(load)).board;
  assert.deepEqual(next.shots, board.shots);
  assert.deepEqual(next.graph.nodes.slice(0, 4), graph.nodes);
  assert.deepEqual(next.graph.edges.slice(0, 2), graph.edges);
  assert.ok(next.graph.nodes.slice(4).every(n => n.y >= 300 + 155 + 40), '新分支应留在原提示词卡片下方并预留间距');
  assert.equal(next.graph.nodes.at(-1).mediaId, undefined);
  await assert.rejects(run({ ...args, node_id: variant.nodeId, base_revision: variant.revision }), /已完成/);
  await run({ ...modelArgs, base_revision: variant.revision, node_id: variant.nodeId });
  assert.equal(calls, 2);
  assert.equal((await run(load)).board.graph.nodes.find(n => n.id === 'o').mediaId, mediaId);
});

const remote = {
  id: 'a4364c65-939e-425b-8dd0-530e3c84a510', version: '72bedf18-8189-4b68-a3a7-3779b3962eda',
  name: '陶艺视频', protocol: 'ark', model: 'demo-i2v', resolutions: ['720p', '1080p'], durations: [4, 8],
  defaultResolution: '720p', defaultDuration: 4
};
const catalog = { defaultModelId: remote.id, models: [remote] };
const selection = { model_id: remote.id, model_version: remote.version, resolution: '1080p' };
const remoteSetup = { ...setup, board: { ...board, shots: [{ ...shot, duration: 8 }] } };
const outputOf = (result, id = 'out-1') => result.board.graph.nodes.find(n => n.id === id);

async function installCatalog(home) {
  const dir = join(home, 'canvas-workbench');
  await mkdir(dir, { recursive: true });
  const profile = { ...remote, apiKey: 'mock-video-key', baseUrl: 'https://gateway.example.com/api/v3' };
  await writeFile(join(dir, 'video-settings.json'), JSON.stringify({ ...catalog, models: [profile] }), { mode: 0o600 });
}

test('video_load 只给 Agent 模型与可选档位，video_prepare 选择默认 API 时只保存节点', async t => {
  const { run, home, project } = await fixture(t, {
    choices: async () => catalog, model: () => assert.fail('读取及准备阶段不得调用视频服务')
  });
  await installCatalog(home);
  const initial = await run(load);
  assert.deepEqual(initial.videoModels, catalog);
  assert.doesNotMatch(JSON.stringify(initial), /apiKey|hasKey|baseUrl|gateway\.example|mock-video-key/);
  await assert.rejects(run(setup), /时长/);
  await assert.rejects(run({ ...remoteSetup, ...selection, resolution: '480p' }), /分辨率/);
  await assert.rejects(run({ ...remoteSetup, ...selection, model_version: 'old' }), /版本/);
  assert.equal((await run(load)).revision, 0);
  await run(remoteSetup);
  const node = outputOf(await run(load));
  assert.equal(node.modelId, remote.id);
  assert.equal(node.modelVersion, remote.version);
  assert.equal(node.resolution, remote.defaultResolution);
  assert.equal(node.duration, 8);
  assert.doesNotMatch(await readFile(join(project, '.dsh-storyboard.json'), 'utf8'), /apiKey|baseUrl|gateway\.example|mock-video-key/);
});

test('Agent 只在 allow_generation 和 allow_remote 均授权后提交节点参数，完成后分支继承选择', async t => {
  const calls = [];
  const { run, home, project, service } = await fixture(t, {
    choices: async () => catalog,
    frame: async () => ({ dataURL: pixel }),
    model: async input => {
      calls.push(input);
      assert.equal(input.root, project);
      assert.deepEqual(input.body, { modelId: remote.id, modelVersion: remote.version, resolution: '1080p',
        duration: 8, ratio: '9:16', prompt: setup.motion_prompts[0], imageData: pixel, allowRemote: true });
      input.onProgress('已加入队列');
      assert.match(service.videoActivity(project).message, /陶艺视频.*已加入队列/);
      return { mediaId: '326dfece-4d7e-4000-b11b-3daf48f7d392.mp4' };
    }
  });
  await installCatalog(home);
  const saved = await run({ ...remoteSetup, ...selection });
  const frame = await run({ ...frameArgs, base_revision: saved.revision });
  const request = { ...modelArgs, base_revision: frame.revision };
  await assert.rejects(run(request), /allow_remote/);
  await assert.rejects(run({ ...request, allow_remote: false }), /allow_remote/);
  await assert.rejects(run({ ...request, allow_remote: true, allow_generation: false }), /allow_generation/);
  assert.equal(calls.length, 0);
  assert.equal((await run(load)).revision, frame.revision);
  const result = await run({ ...request, allow_remote: true });
  assert.equal(result.provider, remote.name);
  assert.equal(outputOf(await run(load)).mediaId, result.mediaId);
  const variant = await run({ action:'video_variant', node_id: 'out-1', prompt: 'Slow pan', base_revision: result.revision });
  const next = outputOf(await run(load), variant.nodeId);
  assert.equal(next.modelId, remote.id);
  assert.equal(next.modelVersion, remote.version);
  assert.equal(next.resolution, '1080p');
  assert.equal(next.duration, 8);
  await assert.rejects(run({ ...request, node_id: variant.nodeId, base_revision: variant.revision }), /allow_remote/);
  assert.equal(calls.length, 1);
  assert.equal(service.videoActivity(project), undefined);
});

test('已保存的 API 节点遇到模型删除、变更或档位失效时不发请求，显式重新选择后可继续', async t => {
  const updated = { ...remote, version: '9674dc09-dac0-4b15-9fe8-5d8b75f46245' };
  let models = [], calls = 0;
  const { run, home } = await fixture(t, {
    choices: async () => ({ defaultModelId: 'local', models }),
    frame: async () => ({ dataURL: pixel }),
    model: async ({ body }) => {
      calls++;
      assert.equal(body.modelVersion, updated.version);
      assert.equal(body.resolution, '720p');
      return { mediaId: '326dfece-4d7e-4000-b11b-3daf48f7d393.mp4' };
    }
  });
  await installCatalog(home);
  const saved = await run({ ...remoteSetup, ...selection });
  const frame = await run({ ...frameArgs, base_revision: saved.revision });
  const request = { ...modelArgs, base_revision: frame.revision, allow_remote: true };
  await assert.rejects(run(request), /已删除/);
  models = [updated];
  await assert.rejects(run(request), /版本/);
  const revised = { ...request, model_id: updated.id, model_version: updated.version, resolution:'720p' };
  await assert.rejects(run({ ...revised, resolution: '480p' }), /分辨率/);
  assert.equal(calls, 0);
  await run(revised);
  const node = outputOf(await run(load));
  assert.equal(node.modelVersion, updated.version);
  assert.equal(node.resolution, '720p');
  assert.equal(calls, 1);
});

test('Remotion 后期只接受当前项目的有效视频，拒绝无选区、过期版本、指令脚本与其他路径', async t => {
  const {run} = await fixture(t);
  const args = {action:'video_post',base_revision:0,post:{title:'釉光入水'}};
  await assert.rejects(run(args), /选择|视频画布/);
  await assert.rejects(run({...args,node_id:'ghost'}), /未找到/);
  await assert.rejects(run({...args,node_id:'ghost',base_revision:47}), /版本/);
  await assert.rejects(run({...args,paths:['/outside.mp4']}), /视频操作/);
  const {validatePost} = await import('../../src/host/services/video-post.js');
  const cue={type:'danmaku',text:'釉色',start:0,end:2};
  for(const post of [{script:'1'}, {}, {trim_start:-1}, {trim_start:1,trim_end:1}, {mute:'yes'}, {style:'malformed'},
    {overlays:[{...cue,color:'url(a)'}]},{overlays:[{...cue,lane:5}]},{overlays:[{...cue,start:2,end:10}]},
    {overlays:[{...cue,type:'iframe'}]},{overlays:[{...cue,script:'hello'}]}]) assert.throws(()=>validatePost(post,4));
  const spec=validatePost({title:' 釉光 ',trim_start:1,trim_end:3,overlays:[cue]},4);
  assert.equal(spec.title,'釉光');
  assert.equal(spec.overlays[0].lane,0);
  assert.equal(spec.mute,false);
});

test('后期视频连线可随分镜被 Agent 再次编辑保存',async t=>{
  const {run}=await fixture(t);
  const output='branch-123-1798448504833-a2005807-9794-4360-a2af-ecc05bb10123.mp4';
  const graph={nodes:[{id:'film',type:'video',x:0,y:0,output},{id:'child',type:'video',sourceKey:'post',x:355,y:0,output}],
    edges:[{id:'from',from:'film',to:'child'}]};
  const saved=await run({...save,board:{...board,graph}});
  assert.equal(saved.board.graph.edges[0].to,'child');
  assert.equal((await run(load)).selectedVideo,null);
});

test('多选剪片按当前会话和版本的有序选区执行，拒绝过期和误排',async t=>{
  const {run,context,service}=await fixture(t);
  const {videoSelectionHandler}=await import('../../src/host/services/video-selection.js');
  const {Readable}=await import('node:stream');
  const output='branch-123-1798448504833-a2005807-9794-4360-a2af-ecc05bb10123.mp4';
  const graph={nodes:['a','b'].map((id,i)=>({id,type:'video',x:0,y:i*360,output})),edges:[]};
  const {revision}=await run({...save,board:{...board,graph}});
  const args={action:'video_montage',base_revision:revision,montage:{transition:'fade'}};
  await assert.rejects(run(args),/勾选/);
  const handler=videoSelectionHandler({chatContexts:new Map([['mine',context]])},()=>({project:context.project}));
  const speech={id:'local',version:'local',voice:'Reed (中文（中国大陆）)',speed:.9};
  const req=Readable.from([Buffer.from(JSON.stringify({...context,revision,nodeIds:['b','a'],speech}))]);
  req.headers={'content-type':'application/json'};
  let responseCode;
  await handler(req,{writeHead(code){responseCode=code},end(){}},{sameOriginRequest:()=>true});
  assert.equal(responseCode,200);
  const status=await run(load);
  assert.deepEqual(status.selectedVideos.map(v=>v.nodeId),['b','a']);
  assert.deepEqual(status.selectedSpeech,speech);
  assert.equal(status.speechSource,'canvas');
  assert.deepEqual(status.voiceEdit.montage.speech,speech);
  assert.doesNotMatch(JSON.stringify(status.voiceModels),/apiKey|baseUrl/);
  assert.equal(status.selectedVideo,null);
  await assert.rejects(run({...args,node_ids:['a','b']}),/顺序/);
  await assert.rejects(run({...args,base_revision:revision+10}),/勾选/);
  await assert.rejects(run({...args,paths:['other.mp4']}),/视频操作/);
  service.videoNode=async ({args})=>({ids:args.node_ids,montage:args.montage});
  assert.deepEqual(await run(args),{ok:true,action:'video_montage',ids:['b','a'],montage:{transition:'fade',voice:true,speech}});
  assert.equal((await run({...args,montage:{voice:false}})).montage.speech,undefined);
  const result={id:'result',type:'video',sourceKey:'montage',output,x:355,y:0};
  graph.nodes.push(result);
  graph.edges=['b','a'].map(from=>({from,id:'link-'+from,to:result.id}));
  assert.equal((await run({...save,base_revision:revision,board:{...board,graph}})).board.graph.edges.length,2);
  assert.deepEqual((await run(load)).selectedVideos,[]);
  assert.equal((await run(load)).selectedSpeech,undefined);
});

test('Agent 读取已选旧版时保留实际节点，同时标注同组最新版',async t=>{
  const {run,context}=await fixture(t);
  const {videoSelectionHandler}=await import('../../src/host/services/video-selection.js');
  const {Readable}=await import('node:stream');
  const output='branch-123-1798448504833-a2005807-9794-4360-a2af-ecc05bb10123.mp4';
  const nodes=[2,3].map(v=>({id:'version-'+v,type:'video',sourceKey:'montage',output,x:0,y:v*350,
    label:'剪辑 · 釉光入水 · V'+v,content:JSON.stringify({ids:['a','b'],title:'釉光入水'})}));
  const {revision}=await run({...save,board:{...board,graph:{nodes,edges:[]}}});
  const handler=videoSelectionHandler({chatContexts:new Map([['mine',context]])},()=>({project:context.project}));
  const req=Readable.from([Buffer.from(JSON.stringify({...context,revision,nodeIds:['version-2']}))]);
  req.headers={'content-type':'application/json'};
  await handler(req,{writeHead(code){assert.equal(code,200)},end(){}},{sameOriginRequest:()=>true});
  const {selectedVideo}=await run(load);
  assert.equal(selectedVideo.nodeId,'version-2');
  assert.equal(selectedVideo.version.name,'剪辑 · 釉光入水 · V2');
  assert.equal(selectedVideo.version.latest,false);
  assert.equal(selectedVideo.version.latestNodeId,'version-3');
});
