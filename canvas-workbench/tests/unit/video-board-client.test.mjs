import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../../src/client/' + path, import.meta.url), 'utf8');
const overlay = source('app/02-CanvasOverlay.js');
const readingOrder = overlay.match(/function imagesInReadingOrder\(elements\) \{[\s\S]*?\n    \}/)[0];
const storyboard = source('features/video-generation/00-Storyboard.js');
const helpers = storyboard.slice(0, storyboard.indexOf('function VideoWorkspace('));

function createClient() {
  const timers = new Set();
  const api = vm.runInNewContext(readingOrder + '\n' + helpers +
    '\n({ locateShot, shotTransform, videoSources, makeShots, storyboardStore })', {
    Date: class extends Date { static now() { return 123456; } },
    crypto: globalThis.crypto,
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });
  return { ...api, timers };
}

function fixture(handler) {
  const { storyboardStore, timers } = createClient();
  const states = [], calls = [];
  const store = storyboardStore(async (action, detail) => {
    calls.push({ action, ...detail });
    const result = await handler(action, detail);
    return action === 'load' ? { graphVersion: 1, ...result } : result;
  }, state => states.push(state));
  return { store, states, timers, calls, latest: () => states.at(-1) };
}
const board = (ratio = '16:9') => ({ ratio, shots: [] });
const original = { board: board(), revision: 7, output: 'first.mp4' };

test('桌面仅热更新前端时，旧服务不支持连线，阻止以默认节点覆盖项目', async () => {
  let ready = false;
  const { store, calls, latest } = fixture(() => ({ ...original, graphVersion: ready ? 1 : undefined }));
  await store.load();
  assert.match(latest().error, /重新打开 DSH/);
  assert.equal(latest().board, null);
  store.edit(board('1:1'));
  await store.flush();
  assert.deepEqual(calls, [{ action: 'load', graphVersion: 1 }]);
  ready = true;
  await store.load(true);
  assert.equal(latest().board, original.board);
  assert.equal(latest().error, '');
  store.stop();
});

test('播放定位按每镜秒数累计，切点归入下一镜，首尾和空轨道不越界', () => {
  const { locateShot, shotTransform } = createClient();
  const shots = [0.5, 1.5, 15].map(duration => ({ duration }));
  const locate = (time, list = shots) => {
    const { index, start, t } = locateShot(list, time);
    return [index, start, t];
  };
  assert.deepEqual(locate(0, []), [-1, 0, 0]);
  assert.deepEqual(locate(-1), [0, 0, 0]);
  assert.deepEqual(locate(0.5), [1, 0.5, 0]);
  assert.deepEqual(locate(1.25), [1, 0.5, 0.5]);
  assert.deepEqual(locate(2), [2, 2, 0]);
  assert.deepEqual(locate(17), [2, 2, 1]);
  assert.deepEqual(locate(99), [2, 2, 1]);
  assert.equal(shotTransform('still', 0.2), 'none');
  assert.equal(shotTransform('push', 1), shotTransform('pull', 0));
  assert.equal(shotTransform('left', 0), shotTransform('right', 1));
  assert.notEqual(shotTransform('left', 0), shotTransform('left', 1));
});

test('素材按画布行列排序，仅接纳有 PNG 或 JPEG 预览的实际图片', () => {
  const { videoSources } = createClient();
  const image = (id, props = {}) => ({ type: 'image', id, fileId: 'png', x: 0, y: 0, height: 100, ...props });
  const files = {
    png: { dataURL: 'data:image/png;base64,x' }, jpg: { dataURL: 'data:image/JPEG;base64,x' },
    gif: { dataURL: 'data:image/gif;base64,x' }, remote: { dataURL: 'https://example.invalid/photo.jpg' }
  };
  const elements = [
    image('right', { x: 200 }), image('bottom', { y: 160 }),
    image('left', { y: 8, fileId: 'jpg', customData: { dshFileName: '面板.psd', dshSourceKind: 'psd' } }),
    image('deleted', { isDeleted: true }), image('text', { type: 'text' }),
    image('busy', { customData: { dshChatGenState: 'processing' } }),
    image('placeholder', { customData: { dshPlaceholder: true } }),
    ...['remote', 'gif', 'missing'].map(fileId => image(fileId, { fileId }))
  ];
  const sources = videoSources({ files, elements });
  assert.deepEqual(Array.from(sources, s => s.id), ['left', 'right', 'bottom']);
  assert.equal(sources[0].name, '面板.psd');
  assert.equal(sources[0].kind, 'psd');
  assert.equal(sources[1].name, '画布图片');
  assert.equal(videoSources(undefined).length, 0);
});

test('同毫秒反复添加同一素材也有唯一镜头 ID，顺序与默认时长稳定', () => {
  const { makeShots } = createClient();
  const shots = [...makeShots([{ id: 'a' }, { id: 'b' }]), ...makeShots([{ id: 'a' }])];
  assert.deepEqual(shots.map(s => s.elementId), ['a', 'b', 'a']);
  assert.equal(new Set(shots.map(s => s.id)).size, 3);
  assert.ok(shots.every(s => s.duration === 3 && s.prompt === ''));
});

test('首读失败不能改写未知版本，重试后轮询只发布有效变化', async () => {
  let remote;
  const { store, states, latest, timers } = fixture(() => {
    if (!remote) throw new Error('读取失败');
    return remote;
  });
  await store.load();
  store.edit(board());
  assert.equal(latest().error, '读取失败');
  assert.equal(latest().pending, false);
  assert.equal(timers.size, 0);
  remote = original;
  await store.load(true);
  const published = states.length;
  await store.load();
  assert.equal(states.length, published);
  remote = { revision: 11, board: board('9:16') };
  await store.load();
  assert.equal(latest().revision, 11);
  assert.equal(latest().error, '');
  assert.equal(latest().output, '');
});

test('并发轮询合并，迟到的旧响应不能回滚已保存的编辑', async () => {
  const poll = Promise.withResolvers();
  let loads = 0;
  const { store, latest, calls } = fixture((action, detail) => action === 'save'
    ? { board: detail.board, revision: 8 } : ++loads === 1 ? original : poll.promise);
  await store.load();
  const pending = [store.load(), store.load()];
  const edit = board('1:1');
  store.edit(edit);
  assert.equal(latest().output, '');
  await store.flush();
  poll.resolve(original);
  await Promise.all(pending);
  assert.deepEqual(calls.map(c => c.action), ['load', 'load', 'save']);
  assert.equal(latest().revision, 8);
  assert.deepEqual(latest().board, edit);
  assert.equal(latest().pending, false);
});

test('连续编辑只保留最后一版，旧保存未完成时重复 flush 不重复提交', async () => {
  const first = Promise.withResolvers();
  const { store, calls, latest, timers } = fixture((action, detail) => {
    if (action === 'load') return original;
    if (detail.revision === 7) return first.promise;
    return { board: detail.board, revision: detail.revision + 1 };
  });
  await store.load();
  const a = board('9:16'), b = board('1:1');
  store.edit(board());
  store.edit(a);
  assert.equal(timers.size, 1);
  const firstSave = store.flush();
  store.edit(b);
  const secondSave = store.flush();
  await store.load();
  assert.equal(latest().pending, true);
  assert.equal(calls.length, 2);
  first.resolve({ revision: 8, board: a });
  await Promise.all([firstSave, secondSave]);
  assert.deepEqual(calls.slice(1), [
    { action: 'save', revision: 7, board: a }, { action: 'save', revision: 8, board: b }
  ]);
  assert.equal(latest().revision, 9);
  assert.deepEqual(latest().board, b);
  assert.equal(latest().pending, false);
});

test('409 冲突冻结本地草稿，轮询及后续编辑不能覆盖，显式重新加载后解锁', async () => {
  const remote = { revision: 11, board: board('9:16') };
  let loads = 0;
  const { store, calls, latest } = fixture(action => {
    if (action === 'save') throw Object.assign(new Error('版本冲突'), { status: 409 });
    if (++loads === 1) return original;
    if (loads === 2) throw new Error('加载失败');
    return remote;
  });
  await store.load();
  const draft = board('1:1');
  store.edit(draft);
  await store.flush();
  store.edit(board());
  await store.load();
  await store.flush();
  assert.equal(latest().conflict, true);
  assert.equal(latest().pending, true);
  assert.deepEqual(latest().board, draft);
  assert.equal(calls.length, 2);
  await store.load(true);
  assert.equal(latest().conflict, true);
  assert.equal(latest().pending, true);
  assert.deepEqual(latest().board, draft);
  await store.load(true);
  assert.deepEqual(latest().board, remote.board);
  assert.equal(latest().revision, 11);
  assert.equal(latest().pending || latest().conflict, false);
  assert.equal(latest().error, '');
});

test('两个项目各自保存，退出旧项目时在途提交结束后继续写入最后一版', async () => {
  const first = Promise.withResolvers();
  const old = fixture((action, detail) => {
    if (action === 'load') return original;
    if (detail.revision === 7) return first.promise;
    return { board: detail.board, revision: 9 };
  });
  const current = fixture(action => action === 'load' ? { board: board(), revision: 0 } : { board: board(), revision: 1 });
  await Promise.all([old.store.load(), current.store.load()]);
  const a = board('9:16'), b = board('1:1');
  old.store.edit(a);
  const saving = old.store.flush();
  old.store.edit(b);
  old.store.stop();
  const published = old.states.length;
  current.store.edit(board());
  await current.store.flush();
  first.resolve({ board: a, revision: 8 });
  await saving;
  assert.equal(old.states.length, published);
  assert.deepEqual(old.calls.at(-1), { action: 'save', revision: 8, board: b });
  assert.equal(current.calls.at(-1).revision, 0);
  assert.equal(current.latest().revision, 1);
});

test('保存失败保留草稿和原版本号，重试成功后同版本轮询可发现新导出', async () => {
  let failing = true;
  const edit = board('9:16');
  const { store, calls, latest } = fixture(action => {
    if (action === 'load') return failing ? original : { revision: 8, board: edit, output: 'new.mp4' };
    if (failing) throw new Error('磁盘已满');
    return { revision: 8, board: edit };
  });
  await store.load();
  store.edit(edit);
  await store.flush();
  assert.equal(latest().error, '磁盘已满');
  assert.equal(latest().pending, true);
  assert.equal(latest().conflict, false);
  assert.equal(latest().output, '');
  failing = false;
  await store.load();
  await store.flush();
  assert.deepEqual(calls[1], calls[2]);
  assert.equal(latest().pending, false);
  assert.equal(latest().error, '');
  await store.load();
  assert.equal(latest().output, 'new.mp4');
});

test('离开项目即提交防抖中的未完成保存，回执不会通知已卸载的页面', async () => {
  const { store, calls, states, timers } = fixture(action => action === 'load' ? original : { revision: 8, board: board() });
  await store.load();
  store.edit(board());
  const count = states.length;
  store.stop();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);
  assert.equal(calls.filter(c => c.action === 'save').length, 1);
  assert.equal(states.length, count);
});

test('回收期间屏蔽本地编辑和旧轮询结果，后续保存从已还原的画布继续',async()=>{
  let receive, finish;
  const after = {board:board('1:1'), revision:9};
  const {store,calls,latest}=fixture((action,{board,revision})=>{
    if (action==='load') return receive===undefined ? original : new Promise(resolve=>{receive=resolve;});
    if (action==='video_trash') return new Promise(resolve=>{finish=resolve;});
    return {board,revision:revision+1};
  });
  await store.load();
  receive=true;
  const poll=store.load();
  const move=store.recycle('video_trash',{targetId:'A',expectedFile:'video.mp4'});
  store.edit(board('9:16'));
  await assert.rejects(store.recycle('video_restore',{trashId:'B'}));
  finish(after); await move;
  receive(original); await poll;
  assert.equal(latest().revision,9);
  assert.equal(latest().board,after.board);
  assert.equal(latest().output,'');
  assert.equal(calls[2].revision,7);
  store.edit(board()); await store.flush();
  assert.equal(calls.at(-1).revision,9);
  store.stop();
});
