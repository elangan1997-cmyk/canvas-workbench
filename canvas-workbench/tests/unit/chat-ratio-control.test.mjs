import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../src/client/app/00-DesignModeToggle.js', import.meta.url), 'utf8');
const controls = (fetch) => vm.runInNewContext(source + '\n({ chatRatioSettings, ratioPopoverStyle })', { fetch });
const response = (fields = {}, ok = true) => ({ ok, json: async () => ({ ok: true, ...fields }) });

test('比例弹窗自动选择可用空间较大的一侧，避开画布和窗口边缘', () => {
  const { ratioPopoverStyle } = controls();
  const top = ratioPopoverStyle({ left: 180, top: 50, bottom: 80 }, 280, 320);
  assert.equal(top.left, 8);
  assert.equal(top.left + top.width, 272);
  assert.equal(top.top + top.maxHeight, 312);
  assert.equal(top.overflowY, 'auto');
  const bottom = ratioPopoverStyle({ left: 290, top: 400, bottom: 430 }, 480, 460);
  assert.equal(bottom.width, 328);
  assert.equal(bottom.left + bottom.width, 472);
  assert.equal(bottom.bottom + bottom.maxHeight, 452);
});

test('首屏设置尚未返回时手选默认比例，旧读请求不能覆盖选择', async () => {
  const writes = [];
  const { chatRatioSettings: settings } = controls(async (_, options) => {
    if (!options.body) return response({ imageSize: '1536x1024', imageCount: 4 });
    writes.push(JSON.parse(options.body));
    return response();
  });
  const unsubscribe = settings.subscribe(() => {});
  await settings.select('imageSize', 'auto');
  assert.deepEqual(writes, [{ imageSize: 'auto' }]);
  assert.equal(settings.snapshot().imageSize, 'auto');
  assert.equal(settings.snapshot().imageCount, 4);
  unsubscribe();
});

test('连续点击串行提交，末次失败仅回退相应字段到最近一次成功值', async () => {
  const writes = [];
  let release;
  const hold = new Promise((resolve) => { release = resolve; });
  const { chatRatioSettings: settings } = controls(async (_, options) => {
    const patch = JSON.parse(options.body);
    writes.push(patch);
    if (patch.imageCount === 2) await hold;
    return response({}, patch.imageCount !== 8);
  });
  settings.select('imageCount', 2);
  await Promise.resolve();
  settings.select('imageCount', 4);
  settings.select('imageSize', '1080x1920');
  const last = settings.select('imageCount', 8);
  assert.deepEqual(writes, [{ imageCount: 2 }]);
  assert.equal(settings.snapshot().saving, true);
  release();
  await last;
  assert.deepEqual(writes, [{ imageCount: 2 }, { imageSize: '1080x1920' }, { imageCount: 8 }]);
  assert.equal(settings.snapshot().imageCount, 2);
  assert.equal(settings.snapshot().imageSize, '1080x1920');
  assert.equal(settings.snapshot().saving, false);
  assert.match(settings.snapshot().error, /数量保存失败/);
  await settings.select('imageCount', 4);
  assert.equal(settings.snapshot().error, '');
});

test('HTTP 200 业务失败或网络中断不能伪装为已保存', async () => {
  let attempt = 0;
  const { chatRatioSettings: settings } = controls(async () => {
    if (++attempt === 1) return response();
    if (attempt === 2) return response({ ok: false });
    throw new Error('offline');
  });
  await settings.select('imageSize', '1280x960');
  await settings.select('imageSize', '960x1280');
  assert.equal(settings.snapshot().imageSize, '1280x960');
  await settings.select('imageCount', 8);
  assert.equal(settings.snapshot().imageCount, 1);
  assert.match(settings.snapshot().error, /比例保存失败.*数量保存失败/);
});

test('聊天数量选择器与宿主白名单一致，5 张可单独保存', async () => {
  const { IMAGE_COUNT_VALUES } = await import('../../src/host/services/image-engine-settings.js');
  const counts = vm.runInNewContext(source + '\nIMAGE_COUNT_OPTIONS');
  assert.deepEqual(Array.from(counts), [1, 2, 4, 5, 8]);
  assert.deepEqual(Array.from(IMAGE_COUNT_VALUES), Array.from(counts));
  const { chatRatioSettings: settings } = controls(async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), { imageCount: 5 });
    return response({ imageCount: 5 });
  });
  await settings.select('imageCount', 5);
  assert.equal(settings.snapshot().imageCount, 5);
});
