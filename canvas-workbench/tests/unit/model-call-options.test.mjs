import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { modelCallOptions, finishFailureText } from '../../src/host/services/model-call-options.js';

test('reasoning effort follows the chat model setting and an empty value is omitted', () => {
  assert.deepEqual(
    modelCallOptions({ provider: 'p', model: 'm', reasoningEffort: '' }, { reasoningEffort: '' }),
    { provider: 'p', model: 'm' }
  );
  assert.deepEqual(
    modelCallOptions({ provider: 'p', model: 'm' }, { reasoningEffort: 'medium' }),
    { provider: 'p', model: 'm', reasoningEffort: 'medium' }
  );
  assert.deepEqual(
    modelCallOptions({ provider: 'p', model: 'm', reasoningEffort: 'high' }),
    { provider: 'p', model: 'm', reasoningEffort: 'high' }
  );
});

test('vision services no longer hardcode an unsupported low effort', async () => {
  const files = [
    'layered-composites.js', 'layered-source-hd.js', 'layered-image-readback.js',
    'layered-image-enhancement.js', 'text-analysis.js', 'layered-complete-text.js',
    'layered-image-regions.js', 'layered-paintability.js', 'layered-image-model.js'
  ];
  for (const file of files) {
    const source = await readFile(new URL(`../../src/host/services/${file}`, import.meta.url), 'utf8');
    assert.equal(source.includes("reasoningEffort:'low'"), false, `${file} still hardcodes low effort`);
    assert.ok(source.includes('modelCallOptions'), `${file} does not use modelCallOptions`);
  }
});

test('finish failures expose the provider code and message instead of a bare error kind', () => {
  assert.equal(finishFailureText({ finish: { kind: 'error', failure: { code: 'PROVIDER_ERROR', message: 'unsupported effort' } } }), 'PROVIDER_ERROR: unsupported effort');
  assert.equal(finishFailureText({ finish: { kind: 'max-tokens' } }), 'max-tokens');
});
