import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const sourceUrl = new URL('../../src/client/app/025-ToolchainCard.js', import.meta.url);

test('BiRefNet 在工具链中明确标为去背景模型', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  assert.match(source, /rembgModel:\s*'去背景模型\(BiRefNet 约214MB\)'/);
  assert.doesNotMatch(source, /rembgModel:\s*'识别模型/);
});

test('a failed Codex update is distinct from the local signed-in image client status', async () => {
  const { liveToolchainStatus } = await import('../../src/host/routes/settings.routes.js');
  const recorded = { items: { ocr: { state: 'ready' }, dshCodex: { state: 'error', error: 'no compatible update' } } };
  const provider = {
    health: async () => ({ installed: true, authenticated: true, ready: true }),
    loadCodexModule: async () => ({ OpenAICodexImageClient: class {} })
  };
  const shown = await liveToolchainStatus(recorded, {}, provider);
  assert.equal(shown.items.dshCodex.state, 'ready');
  assert.equal(shown.items.dshCodex.updateWarning, recorded.items.dshCodex.error);
  assert.equal(shown.items.ocr, recorded.items.ocr);
  assert.equal(recorded.items.dshCodex.state, 'error');
  for (const override of [
    { health: async () => ({ installed: true, authenticated: false, ready: false }) },
    { loadCodexModule: async () => ({}) },
    { health: async () => { throw Error('unavailable'); } },
  ]) assert.equal(await liveToolchainStatus(recorded, {}, { ...provider, ...override }), recorded);
});
