import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../src/client/features/automation/00-AutomationPanel.js', import.meta.url), 'utf8');
const build = vm.runInNewContext(source + '\nautomationInput');
const input = patch => build({
  operation: 'remove_background', folder: '', project: '/board', formats: ['psd'],
  recursive: true, prompt: '', allowGeneration: false, maximum: 10, ...patch
});

test('切换到本地处理后不沿用拆层格式、旧编辑要求或生图额度', () => {
  for (const operation of ['remove_background','flat_psd']) {
    const { body } = input({ operation, allowGeneration: true, formats: [], prompt: 'old' });
    assert.equal(body.prompt, '');
    assert.equal(body.allowGeneration, false);
    assert.equal(body.maxImageRequests, 0);
    assert.equal(body.formats.join(), 'psd');
    assert.equal(body.sourceProject, '/board');
    assert.equal(body.selectedOnly, true);
    assert.equal(body.recursive, undefined);
  }
});

test('批量改图需要指令、授权与整批请求上限，拒绝空值和越界数', () => {
  const operation = 'edit_image';
  assert.match(input({ operation, prompt: '  ' }).error, /修改/);
  assert.match(input({ operation, prompt: '修改背景' }).error, /图像引擎/);
  const edit = { operation, prompt: ' 修改背景 ', allowGeneration: true };
  for (const maximum of ['', '0', -1, 1.5, 10001]) assert.match(input({ ...edit, maximum }).error, /上限/);
  const { body } = input({ ...edit, maximum: '10' });
  assert.equal(body.prompt, '修改背景');
  assert.equal(body.allowGeneration, true);
  assert.equal(body.maxImageRequests, 10);
});

test('文件夹输入与画布选区互斥，拆层仅提交勾选的格式', () => {
  assert.match(input({ project: '' }).error, /选择文件夹/);
  const options = { project: '', folder: ' /input ', operation: 'layered_export' };
  assert.match(input({ ...options, formats: [] }).error, /格式/);
  const { body } = input({ ...options, formats: ['svg', 'ai'] });
  assert.equal(body.folder, '/input');
  assert.equal(body.recursive, true);
  assert.equal(body.selectedOnly, undefined);
  assert.equal(body.formats.join(), 'svg,ai');
  assert.equal(body.allowGeneration, false);
});

test('选区任务锁定已选对象，空选区或尚未同步的 ID 均不能抢跑', () => {
  assert.match(input({ selectedCount: 0 }).error, /选中图片/);
  assert.match(input({ selectedCount: 2, selectedIds: ['frame'] }).error, /同步/);
  assert.match(input({ selectedCount: 2, selectedIds: ['a', 'a'] }).error, /同步/);
  const selectedIds = ['b', 'a'];
  const { body } = input({ selectedCount: 2, selectedIds, operation: 'flat_psd' });
  selectedIds[0] = 'different';
  assert.equal(body.elementIds.join(), 'b,a');
  assert.equal(body.selectedOnly, true);
  assert.equal(body.openCanvas, false);
  assert.equal(body.allowGeneration, false);
});

test('本地文件夹模式路径为空时不回退到选区，提交后不自动切换项目', () => {
  assert.match(input({ folderMode: true, selectedCount: 1 }).error, /文件夹/);
  const { body } = input({ folderMode: true, folder: '/inputs', selectedCount: 0, selectedIds: [] });
  assert.equal(body.folder, '/inputs');
  assert.equal(body.openCanvas, false);
  assert.equal(body.selectedOnly, undefined);
  assert.equal(body.elementIds, undefined);
});

test('运行中和需核对的文件靠前，失败筛选不会改变宿主文件顺序', () => {
  const sort = vm.runInNewContext(source + '\nautomationFiles');
  const items = ['completed','failed','queued','running','needs_review','interrupted'].map((status, i) =>
    ({ id: i, status, requestState: i === 5 ? 'unknown' : '' }));
  assert.equal(sort(items, false).map(i => i.id).join(), '3,1,4,5,2,0');
  assert.equal(sort(items, true).map(i => i.id).join(), '1,4,5');
  assert.equal(items.map(i => i.id).join(), '0,1,2,3,4,5');
});

// 隔离运行实际面板事件，不连接桌面服务或模型。
function panelHarness(overrides = {}) {
  const state = [], posts = [], callbacks = [], effects = [];
  let idx, nodes, cleanup;
  const React = {
    useState(value) {
      const n = idx++;
      if (!(n in state)) state[n] = value;
      return [state[n], next => { state[n] = typeof next === 'function' ? next(state[n]) : next; }];
    },
    useRef(value) { const n = idx++; return state[n] ??= { current: value }; },
    useEffect(setup) { effects.push(setup); },
    createElement(type, props, ...children) {
      const element = { type, props: props || {}, children: children.flat() };
      nodes.push(element);
      return element;
    }
  };
  const params = { project: { sessionId: 'A', project: '/design' }, selectedIds: ['1','2'], selectedCount: 2,
    onSubmitted: job => callbacks.push(job.id), ...overrides };
  const context = vm.createContext({
    React, benchIcon: () => null, URLSearchParams, AbortController, setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: callback => callback(),
    fetch: async (url, options) => {
      if (options.method === 'POST') posts.push(JSON.parse(options.body));
      return { ok: true, json: async () => ({ ok: true, value: options.method === 'POST' ? { id: 'sample', total: 2 } : [] }) };
    }
  });
  const renderSession = vm.runInContext(source + '\nAutomationSession', context);
  const render = () => { idx = 0; nodes = []; effects.length = 0; renderSession(params); };
  render();
  return {
    render, posts, callbacks,
    submit: () => nodes.find(n => n.props.className === 'ap-submit').props,
    operation: id => nodes.find(n => n.props['data-operation'] === id).props,
    mount: () => { cleanup = effects.map(fn => fn()); },
    close: () => cleanup.forEach(fn => fn?.())
  };
}

test('普通 PSD 默认一键处理，连点及提交途中关闭面板均只回传一次', async () => {
  const h = panelHarness();
  h.mount();
  assert.equal(h.operation('flat_psd')['aria-pressed'], true);
  assert.equal(h.submit().disabled, false);
  const first = h.submit().onClick();
  const second = h.submit().onClick();
  h.close();
  await Promise.all([first, second]);
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].sessionId, 'A');
  assert.equal(h.posts[0].operation, 'flat_psd');
  assert.deepEqual(h.callbacks, ['sample']);
});

test('快捷入口可预选拆层且不默认允许生图，切至改图后阻止无指令提交', async () => {
  const h = panelHarness({ initialOperation: 'layered_export' });
  assert.equal(h.operation('layered_export')['aria-pressed'], true);
  await h.submit().onClick();
  assert.equal(h.posts[0].editableText, true);
  assert.equal(h.posts[0].allowGeneration, false);
  assert.equal(h.posts[0].maxImageRequests, 0);
  h.operation('edit_image').onClick();
  h.render();
  assert.equal(h.submit().disabled, true);
});
