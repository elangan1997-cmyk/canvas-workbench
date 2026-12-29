import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { videoRecycle, videoStoryboard } from '../../src/host/services/video-storyboard.js';
import { videoVersionIndex } from '../../src/shared/utils/video-versions.js';

const clip = (id, y = 0) => ({ id, type: 'video', x: 10, y, mediaId: randomUUID() + '.mp4' });
const output = () => 'branch-1-1700000000000-' + randomUUID() + '.mp4';
const subtitle = path => path.slice(0, -4) + '.srt';
const missing = path => assert.rejects(lstat(path), { code: 'ENOENT' });
const rejected = operation => assert.rejects(operation, error => error.status >= 400 && error.status < 500);

async function setup(t, nodes, edges = []) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'dsh-video-trash-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const project = join(cwd, '陶艺 · 回收测试');
  const file = node => node.mediaId ? join(project, '.dsh-video-media', node.mediaId) : join(project, 'outputs', node.output);
  await mkdir(join(project, '.dsh-video-media'), { recursive: true });
  await mkdir(join(project, 'outputs'));
  await writeFile(join(project, 'canvas.json'), JSON.stringify({ elements: [] }));
  for (const node of nodes) {
    if (node.mediaId || node.output) await writeFile(file(node), node.mediaId || node.output);
    if (node.sourceKey === 'montage') await writeFile(subtitle(file(node)), '字幕 ' + node.id);
  }
  const saved = await videoStoryboard({ project, cwd, action: 'save', revision: 0,
    board: { ratio: '16:9', shots: [], graph: { nodes, edges } } });
  const load = () => videoStoryboard({ project, cwd, action: 'load' });
  const trash = (node, patch = {}) => videoRecycle({ project, cwd, action: 'video_trash',
    revision: saved.revision, targetId: node.id, expectedFile: node.mediaId || node.output, ...patch });
  const restore = ({ trashId, revision }) => videoRecycle({ project, cwd, action: 'video_restore', trashId, revision });
  const bin = async () => {
    const result = await videoRecycle({ project, cwd, action: 'video_bin' });
    assert.equal(result.ok, true);
    return result.entries;
  };
  return { cwd, project, file, saved, load, trash, restore, bin };
}

function montage() {
  const sources = [clip('a'), clip('b', 300)];
  const cuts = [1, 2, 3].map(n => ({
    id: 'montage-' + n, type: 'video', x: 400, y: n * 300, sourceKey: 'montage',
    label: '剪辑 · 陶艺' + (n === 1 ? '' : ' · V' + n), output: output(),
    content: JSON.stringify({ title: '陶艺', ids: sources.map(s => s.id), media: sources.map(s => s.mediaId),
      subtitles: true, narration: ['拉坯', '上釉'] })
  }));
  const edges = cuts.flatMap(c => sources.map(s => ({ id: s.id + '-' + c.id, from: s.id, to: c.id })));
  return { sources, cuts, edges };
}

test('删除剪辑 V2 只移走该版 MP4、SRT 和入边，重开后可连同原版本和连线恢复', async t => {
  const { sources, cuts, edges } = montage();
  const [first, current, last] = cuts;
  const { file, saved, load, trash, restore, bin } = await setup(t, [...sources, ...cuts], edges);
  const removed = await trash(current);
  assert.equal(removed.ok, true);
  assert.ok(removed.revision > saved.revision && removed.trashId);
  assert.deepEqual(removed.board.graph, { nodes: [...sources, first, last], edges: edges.filter(e => e.to !== current.id) });
  const reopened = await load();
  assert.equal(reopened.revision, removed.revision);
  assert.deepEqual(reopened.board, removed.board);
  const { items } = videoVersionIndex(reopened.board.graph);
  assert.equal(items.get(last.id).number, 3);
  assert.equal(items.get(last.id).latest, true);
  await missing(file(current));
  await missing(subtitle(file(current)));
  for (const source of sources) assert.equal(await readFile(file(source), 'utf8'), source.mediaId);
  for (const cut of [first, last]) {
    assert.equal(await readFile(file(cut), 'utf8'), cut.output);
    assert.equal(await readFile(subtitle(file(cut)), 'utf8'), '字幕 ' + cut.id);
  }
  const entries = await bin();
  assert.deepEqual(entries.map(e => e.trashId), [removed.trashId]);
  assert.ok(entries[0].label);
  await rejected(restore({ ...removed, revision: saved.revision }));
  const restored = await restore(removed);
  assert.equal(restored.ok, true);
  assert.ok(restored.revision > removed.revision);
  const graph = (await load()).board.graph;
  assert.deepEqual(new Set(graph.nodes), new Set(saved.board.graph.nodes));
  assert.deepEqual(new Set(graph.edges), new Set(edges));
  assert.equal(videoVersionIndex(graph).items.get(current.id).number, 2);
  assert.equal(await readFile(file(current), 'utf8'), current.output);
  assert.equal(await readFile(subtitle(file(current)), 'utf8'), '字幕 ' + current.id);
  assert.deepEqual(await bin(), []);
});

test('恢复遇到同名视频或字幕均不覆盖，文件和画布不发生部分恢复', async t => {
  const { sources, cuts, edges } = montage();
  const { file, load, trash, restore, bin } = await setup(t, [...sources, ...cuts], edges);
  const removed = await trash(cuts[2]);
  const video = file(cuts[2]), srt = subtitle(video);
  for (const path of [video, srt]) {
    await writeFile(path, '另存的新文件', { flag: 'wx' });
    await rejected(restore(removed));
    assert.equal(await readFile(path, 'utf8'), '另存的新文件');
    await missing(path === video ? srt : video);
    assert.equal((await load()).revision, removed.revision);
    assert.deepEqual((await bin()).map(e => e.trashId), [removed.trashId]);
    await rm(path);
  }
  assert.equal((await restore(removed)).ok, true);
});

test('导入视频只清空项目副本，空节点保留原位置，恢复后可继续使用', async t => {
  const source = clip('input', 180);
  const { file, saved, load, trash, restore } = await setup(t, [source]);
  const removed = await trash(source);
  await missing(file(source));
  const { mediaId, ...empty } = source;
  assert.deepEqual((await load()).board.graph, { nodes: [empty], edges: [] });
  await restore(removed);
  assert.deepEqual((await load()).board, saved.board);
  assert.equal(await readFile(file(source), 'utf8'), mediaId);
});

test('删除主输出后重新打开不会自动回退到同批旧片，恢复时重新绑定原输出', async t => {
  const target = { id: 'main', type: 'output', x: 400, y: 0 };
  const { project, saved, load, trash, restore } = await setup(t,
    [{ id: 'board', type: 'storyboard', x: 0, y: 0 }, target], [{ id: 'link', from: 'board', to: 'main' }]);
  const name = stamp => 'storyboard-' + saved.revision + '-' + stamp + '-' + randomUUID() + '.mp4';
  const older = join(project, 'outputs', name(1700000000000));
  const current = name(1700000000001), path = join(project, 'outputs', current);
  await writeFile(older, '旧片');
  await writeFile(path, '当前成片');
  assert.equal((await load()).output, path);
  const removed = await trash(target, { expectedFile: current });
  await missing(path);
  assert.equal(await readFile(older, 'utf8'), '旧片');
  const reopened = await load();
  assert.equal(reopened.output, undefined);
  assert.deepEqual(reopened.board.graph, saved.board.graph);
  await restore(removed);
  assert.equal((await load()).output, path);
  assert.equal(await readFile(path, 'utf8'), '当前成片');
});

test('拒绝旧版本、文件不匹配、路径穿越和项目越界，回收站 ID 不能作为路径', async t => {
  const source = clip('input');
  const { cwd, file, saved, load, trash, restore, bin } = await setup(t, [source]);
  const sibling = join(cwd, 'other');
  await mkdir(sibling);
  for (const patch of [{ revision: saved.revision - 1 }, { expectedFile: randomUUID() + '.mp4' },
    { expectedFile: '../canvas.json' }, { expectedFile: file(source) }, { targetId: '../input' }, { cwd: sibling }]) {
    await rejected(trash(source, patch));
  }
  await rejected(restore({ revision: saved.revision, trashId: '../canvas.json' }));
  assert.deepEqual(await load(), saved);
  assert.deepEqual(await bin(), []);
  assert.equal(await readFile(file(source), 'utf8'), source.mediaId);
});

for (const [name, dependency] of [
  ['共享素材', s => [{ ...s, id: 'copy' }]],
  ['下游取帧', s => [{ id: 'frame', type: 'image', x: 300, y: 0 }, { id: 'edge', from: s.id, to: 'frame' }]],
  ['无显式连线的合片', s => [{ id: 'film-' + randomUUID(), type: 'video', x: 300, y: 0,
    output: output(), content: [randomUUID() + '.mp4', s.mediaId].join(',') }]]
]) {
  test(name + '仍在引用视频时拒绝移走文件', async t => {
    const source = clip('input');
    const [other, edge] = dependency(source);
    const { file, saved, load, trash, bin } = await setup(t, [source, other], edge ? [edge] : []);
    await rejected(trash(source));
    assert.deepEqual(await load(), saved);
    assert.equal(await readFile(file(source), 'utf8'), source.mediaId);
    assert.deepEqual(await bin(), []);
  });
}

test('拒绝通过视频或素材目录的符号链接移动项目外文件', async t => {
  const source = clip('input');
  const { cwd, project, file, saved, load, trash, bin } = await setup(t, [source]);
  const folder = join(project, '.dsh-video-media'), outside = join(cwd, 'external');
  await mkdir(outside);
  const original = join(outside, source.mediaId);
  await rename(file(source), original);
  try { await symlink(original, file(source), 'file'); }
  catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') return t.skip('需要创建符号链接的权限');
    throw error;
  }
  await rejected(trash(source));
  assert.ok((await lstat(file(source))).isSymbolicLink());
  await rename(folder, join(project, 'old-media'));
  await symlink(outside, folder, 'dir');
  await rejected(trash(source));
  assert.equal(await readFile(original, 'utf8'), source.mediaId);
  assert.deepEqual(await load(), saved);
  assert.deepEqual(await bin(), []);
});

test('空节点已换片后还原，原视频作为独立素材出现，保留新片', async t => {
  const source = clip('input'), replacement = clip('input');
  const { project, file, trash, restore, bin } = await setup(t, [source]);
  const removed = await trash(source);
  await writeFile(file(replacement), 'replacement');
  const saved = await videoStoryboard({project, action:'save', revision:removed.revision,
    board:{...removed.board, graph:{nodes:[replacement],edges:[]}}});
  const result = await restore({...removed, revision:saved.revision});
  assert.equal(result.detached, true);
  assert.deepEqual(result.board.graph.nodes[0], replacement);
  assert.equal(result.board.graph.nodes[1].mediaId,source.mediaId);
  assert.notEqual(result.restoredId,source.id);
  assert.equal(await readFile(file(replacement),'utf8'),'replacement');
  assert.deepEqual(await bin(), []);
});

test('移动中开始 Agent 任务，文件、字幕和画布一并回滚', async t => {
  const { sources, cuts, edges } = montage();
  const {project, saved, file, load, bin} = await setup(t,[...sources,...cuts],edges);
  const current = cuts[1];
  let checks = 0;
  await rejected(videoRecycle({project,action:'video_trash',revision:saved.revision,targetId:current.id,
    expectedFile:current.output,blocked:()=>++checks===3}));
  assert.equal(checks,3);
  assert.deepEqual(await load(),saved);
  assert.deepEqual(await bin(),[]);
  assert.equal(await readFile(file(current),'utf8'),current.output);
  assert.equal(await readFile(subtitle(file(current)),'utf8'),'字幕 '+current.id);
});
