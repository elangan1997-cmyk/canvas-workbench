import test from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { localVoices, synthesizeVoice, voicePreviewHandler } from '../../src/host/services/voice-provider.js';
import { findFFmpeg } from '../../src/host/services/video-storyboard.js';

const text = '一抹青蓝，来自窑火。';
const profile = { id: 'demo', baseUrl: 'https://example.com/v1', model: 'demo-tts', apiKey: 'mock-key' };
const speech = { id: 'demo', speed: 1.25, voice: 'demo-voice', version: 'v1' };
const choice = { ...speech, profile };
const response = (statusCode, data) => Object.assign(Readable.from([data]), { statusCode });
const binary = await findFFmpeg().catch(() => null);

function fixture() {
  const bytes = Buffer.alloc(44 + 3200);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24); bytes.writeUInt32LE(32000, 28); bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(3200, 40);
  for (let i = 44; i < bytes.length; i += 2) bytes.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), i);
  return bytes;
}

async function preview(body, transport, origin = true) {
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
    headers: { 'content-type': 'application/json' }, method: 'POST'
  });
  const res = {
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(data) { this.body = data; }
  };
  await voicePreviewHandler(null, { resolveSpeech: async () => choice, transport })(req, res, { sameOriginRequest: () => origin });
  return res;
}

test('preview requires same origin, exact authorization and plain text', async () => {
  let calls = 0;
  const run = (opts, origin) => preview({ speech, text, allow_remote: true, ...opts }, () => { calls++; }, origin);
  assert.equal((await run({}, false)).status, 403);
  assert.equal((await run({ allow_remote: 'true' })).status, 403);
  for (const input of ['[[slnc 1000]]', '［［rate 100］］', '<speak/>', '一'.repeat(61), '  ']) {
    assert.equal((await run({ text: input })).status, 400);
  }
  assert.equal((await run({ apiKey: 'invalid' })).status, 400);
  assert.equal(calls, 0);
});

test('preview posts one compatible request and returns normalized 48k mono PCM in WAV', { skip: !binary }, async () => {
  const calls = [];
  const res = await preview({ speech, text, allow_remote: true }, (url, opts) => {
    calls.push([url, opts.method, opts.headers.authorization, JSON.parse(opts.body)]);
    return response(200, fixture());
  });
  assert.deepEqual(calls, [['https://example.com/v1/audio/speech', 'POST', 'Bearer mock-key',
    { model: profile.model, voice: speech.voice, input: text, speed: 1.25, response_format: 'wav' }]]);
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'audio/wav');
  assert.equal(res.body.readUInt16LE(22), 1);
  assert.equal(res.body.readUInt32LE(24), 48000);
  assert.equal(res.body.readUInt16LE(34), 16);
  assert.equal(res.body.readUInt32LE(40), 9600);
});

test('a compatible gateway returning MP3 is also decoded via the pipe', { skip: !binary }, t => {
  let mp3;
  try {
    mp3 = execFileSync(binary, ['-v', 'error', '-f', 'wav', '-i', 'pipe:0', '-f', 'mp3', 'pipe:1'],
      { input: fixture(), timeout: 5000, stdio: 'pipe' });
  } catch { return t.skip('ffmpeg has no MP3 encoder'); }
  return synthesizeVoice({ ...choice, text, binary, transport: () => response(200, mp3) }).then(pcm => {
    // MP3 encoders introduce delay and padding when writing to a non-seekable pipe.
    assert.ok(Buffer.isBuffer(pcm) && pcm.length > 9000 && pcm.length < 28800);
    const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
    assert.equal(samples.reduce((peak, v) => Math.max(peak, Math.abs(v)), 0), 26000);
  });
});

test('no key or body in errors, no redirects, bounded audio, no private targets', async () => {
  const run = (transport, options) => synthesizeVoice({ ...choice, text, transport, ...options });
  for (const code of [307, 401, 429, 500, 200]) {
    let calls = 0;
    await assert.rejects(run(() => { calls++; return response(code, Buffer.from('mock-key')); }), e => e.status >= 400 && !e.message.includes('mock-key'));
    assert.equal(calls, 1);
  }
  await assert.rejects(run(() => response(200, Buffer.alloc(8388609))), /过大/);
  await assert.rejects(run(() => { throw new Error('mock-key'); }), e => !e.message.includes('mock-key'));
  let sent = false;
  await assert.rejects(run(() => { sent = true; }, { profile: { ...profile, baseUrl: 'https://192.168.1.2/v1' } }));
  assert.equal(sent, false);
  await assert.rejects(run(() => { sent = true; }, {signal: AbortSignal.abort()}), { name: 'AbortError' });
  assert.equal(sent, false);
});

test('installed Chinese voices use their actual macOS identifiers and leave no files', {
  skip: process.platform !== 'darwin' || !binary || !process.env.DSH_TEST_MAC_VOICE
}, async t => {
  const work = await mkdtemp(join(tmpdir(), 'dsh-voice-test-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const voices = await localVoices();
  const selected = voices.filter(v => /^Reed\b/.test(v) || ['Tingting', 'Meijia'].includes(v));
  assert.ok(selected.length);
  for (const voice of selected) {
    await t.test(voice, async () => {
      const data = await synthesizeVoice({ profile: { id: 'local' }, voice, speed: 1, text, work, binary });
      assert.ok(data.length > 9600);
      t.diagnostic(voice + ' ' + data.length / 96000 + 's');
      assert.deepEqual(await readdir(work), []);
    });
  }
});
