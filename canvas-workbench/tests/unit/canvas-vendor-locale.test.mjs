import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildClient } from '../../scripts/build-client.mjs';

test('the built iframe queues the matching zh-CN module before Excalidraw starts', async () => {
  const { output } = await buildClient();
  const start = output.indexOf('const EXCALIDRAW_VENDOR_SCRIPTS = ');
  const end = output.indexOf('const EXCALIDRAW_VENDOR_BOOTSTRAP = ', start);
  assert.ok(start >= 0 && end > start);
  const scripts = vm.runInNewContext(output.slice(start, end) + '\nEXCALIDRAW_VENDOR_SCRIPTS');
  const decode = encoded => Buffer.from(encoded, 'base64').toString('utf8');
  const self = {};
  vm.runInNewContext(decode(scripts[0]), { self });
  const [[chunkId], modules] = self.webpackChunkExcalidrawLib[0];
  const moduleIds = Object.keys(modules);
  assert.equal(moduleIds.length, 1);
  assert.ok(decode(scripts.at(-1)).includes(`"./zh-CN.json":[${moduleIds[0]},${chunkId}]`));
  const locale = {};
  modules[moduleIds[0]](locale);
  assert.equal(locale.exports.buttons.load, '打开');
  assert.equal(locale.exports.toolBar.extraTools, '更多工具');
});
