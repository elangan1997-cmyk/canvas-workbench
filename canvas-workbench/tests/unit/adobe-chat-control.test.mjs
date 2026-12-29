import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { ADOBE_BRIDGE_APPS, ADOBE_BRIDGE_APP_LABELS } from '../../src/shared/utils/adobe-bridge.js';
import { createAdobeBridge } from '../../src/host/services/adobe-bridge.js';

const source = await readFile(new URL('../../src/client/features/adobe-bridge/00-bridge.js', import.meta.url), 'utf8');
function setup(data, elements = []) {
  const calls = [], messages = [];
  const scene = { elements, files: { paste: { dataURL: 'data:image/png;base64,aA==' } } };
  const env = {
    project: { cwd: '/work', project: '/work/art', sessionId: 's' }, scene: () => scene, check() {},
    collect() {}, flush: async () => ({ ok: true }), feedback: text => messages.push(text)
  };
  const fetch = async (url, options) => {
    calls.push({ url, ...JSON.parse(options.body) });
    return { ok: true, json: async () => data };
  };
  const control = runInNewContext(source + '\ncontrolAdobe', { fetch, ADOBE_BRIDGE_APPS, ADOBE_BRIDGE_APP_LABELS, setTimeout });
  return { control, env, calls, messages };
}

const image = (id, jobId = 'old') => ({ id, type: 'image', fileId: 'paste', customData: { dshBridge: { jobId, app: 'illustrator' } } });
test('Adobe chat pull waits for the right manifest, verifies both images and saves before returning', async () => {
  const wrong = image('wrong', 'new');
  wrong.customData.dshBridge.app = 'photoshop';
  const { env, calls, control } = setup({ ok: true, count: 2, jobId: 'new' }, [image('old'), wrong, { ...image('deleted', 'new'), isDeleted: true }]);
  const derivative = image('svg', 'new');
  derivative.customData.dshBridge.derived = true;
  env.scene().elements.push(derivative);
  let saved = false;
  env.collect = () => {
    env.scene().elements.push(image('one', 'new'));
    setTimeout(() => env.scene().elements.push(image('two', 'new')), 5);
  };
  env.flush = async () => { assert.equal(env.scene().elements.at(-1).id, 'two'); saved = true; };
  const result = await control('illustrator', 'pull', [], env);
  assert.deepEqual([...result.ids], ['one', 'two']);
  assert.equal(saved, true);
  assert.equal(calls[0].dpi, 150);
  assert.equal(calls[0].singleJob, true);
});

test('Adobe chat rejects a stale save, switched project and missing job rather than claiming success', async () => {
  const { env, control } = setup({ ok: true, count: 1, jobId: 'new' }, [image('one', 'new')]);
  env.flush = async () => ({ stale: true });
  await assert.rejects(control('illustrator', 'pull', [], env), /未确认保存/);
  env.collect = () => { env.check = () => { throw new Error('切换项目'); }; };
  await assert.rejects(control('illustrator', 'pull', [], env), /切换项目/);
  const missing = setup({ ok: true, count: 1 });
  await assert.rejects(missing.control('photoshop', 'pull', [], missing.env), /接收清单/);
});

test('Adobe chat send accepts only existing image IDs and preserves source-path, inline and origin semantics', async () => {
  const item = image('psd');
  item.customData.dshSourcePath = '/work/art/design.psd';
  const { env, calls, control } = setup({ ok: true, remote: { placed: 2 } }, [item, image('paste'), { ...image('gone'), isDeleted: true }]);
  for (const ids of [['gone'], ['psd', '/other/file'], ['psd', 'psd'], [{ sourcePath: '/other/file' }]]) {
    await assert.rejects(control('photoshop', 'send', ids, env));
  }
  assert.equal(calls.length, 0);
  const result = await control('photoshop', 'send', ['paste', 'psd'], env);
  assert.equal(result.placed, 2);
  assert.equal(result.queued, false);
  assert.equal(calls[0].singleJob, true);
  assert.equal(calls[0].items[0].dataURL, env.scene().files.paste.dataURL);
  assert.equal(calls[0].items[1].dataURL, '');
  assert.equal(calls[0].items[1].sourcePath, item.customData.dshSourcePath);
  assert.equal(calls[0].items[1].bridge.jobId, 'old');
});

test('Adobe chat distinguishes a pending placement from a rejected request', async () => {
  const pending = setup({ ok: true, remote: { placed: 0, running: false } }, [image('a')]);
  assert.equal((await pending.control('illustrator', 'send', ['a'], pending.env)).queued, true);
  assert.match(pending.messages.at(-1), /尚未置入/);
  const failed = setup({ ok: false, error: '失败' }, [image('a')]);
  await assert.rejects(failed.control('illustrator', 'send', ['a'], failed.env), /失败/);
});

test('generated Adobe driver captures the exact job and skips unrelated outbox entries', async t => {
  const home = await mkdtemp(join(tmpdir(), 'dsh-chat-bridge-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const pending = () => ['old', 'new'].map(jobId => ({ manifest: { jobId } }));
  const write = () => {};
  const B = {
    writeInboundManifest: write, pendingOutbox: pending,
    ps: { sendSelection() { B.writeInboundManifest({}, { jobId: 'ps-this' }); return 3; } },
    ai: { importPending() { return B.pendingOutbox().map(it => it.manifest.jobId).join() === 'new' ? 1 : 0; } }
  };
  const bridge = createAdobeBridge({
    home, pluginRoot: fileURLToPath(new URL('../../', import.meta.url)), pluginVersion: 'test', isWindows: true,
    resolveExecutable: async name => name,
    runProcess: async (_, args) => {
      const script = Buffer.from(args[2], 'base64').toString('utf16le');
      if (script.includes('Get-Process')) return { stdout: '1' };
      const path = script.match(/DoJavaScriptFile\('(.+)'\)/)[1];
      const driver = await readFile(path, 'utf8');
      const stdout = runInNewContext(driver, { DSH_BRIDGE: B, $: { global: {}, evalFile() {} }, File: function() {} });
      return { stdout };
    }
  });
  assert.deepEqual(await bridge.pullSelection('photoshop', home, { singleJob: true }), { count: 3, jobId: 'ps-this' });
  assert.equal(B.writeInboundManifest, write);
  assert.deepEqual(await bridge.placePending('illustrator', 'place', 'new'), { running: true, placed: 1 });
  assert.equal(B.pendingOutbox, pending);
  assert.deepEqual(await bridge.pullSelection('photoshop', home), { count: 3 });
});
