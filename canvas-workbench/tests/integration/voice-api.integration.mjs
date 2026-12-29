import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findFFmpeg, videoStoryboard } from '../../src/host/services/video-storyboard.js';
import { executeVideoNode } from '../../src/host/services/video-agent.js';
import { startHost } from './host-harness.mjs';

// Exercise the real Host, settings store, provider transport and WAV decoder.
// Both servers bind to ephemeral loopback ports and use only fixture credentials.
test('配音模型保存、授权试听、音色与语速、失效版本和删除', async t => {
  const binary = await findFFmpeg().catch(() => null);
  if (!binary) return t.skip('需要 FFmpeg 进行试听解码');
  const oldHome = process.env.DSH_HOME;
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'canvas-voice-api-')));
  process.env.DSH_HOME = join(cwd, 'isolated');
  let host, provider;
  t.after(async () => {
    try {
      await host?.close();
    } finally {
      if (provider?.listening) await new Promise(resolve => provider.close(resolve));
      if (oldHome === undefined) delete process.env.DSH_HOME;
      else process.env.DSH_HOME = oldHome;
      await rm(cwd, { recursive:true, force:true });
    }
  });

  // A non-silent 24 kHz fixture should return as 48 kHz mono with the same duration.
  const fixture = join(cwd, 'sample.wav');
  execFileSync(binary, ['-nostdin','-v','error','-f','lavfi','-i',
    'sine=frequency=470:sample_rate=24000:duration=0.6','-c:a','pcm_s16le',fixture], { timeout:15000 });
  const sample = await readFile(fixture);
  const key = 'fixture-voice-allowed', denied = 'fixture-voice-denied';
  const hits = [];
  provider = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const auth = req.headers.authorization;
    hits.push({ method:req.method, url:req.url, auth, body:Buffer.concat(chunks).toString('utf8') });
    if (req.url !== '/v1/audio/speech' || req.method !== 'POST') return res.writeHead(404).end();
    if (auth !== 'Bearer ' + key) return res.writeHead(401).end('private-provider-error ' + auth);
    res.writeHead(200, { 'content-type':'audio/wav', 'content-length':sample.length }).end(sample);
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  host = await startHost({ pluginDir:fileURLToPath(new URL('../../', import.meta.url)), workspaceRoot:cwd });

  async function api(path, data, expected = 200) {
    const response = await fetch(host.baseUrl + '/dsh-canvas/voice-' + path, {
      headers:{ origin:host.baseUrl, 'content-type':'application/json', 'sec-fetch-site':'same-origin' },
      ...(data && { method:'POST', body:JSON.stringify(data) }),
      redirect:'error', signal:AbortSignal.timeout(30000)
    });
    assert.equal(response.status, expected);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (path === 'preview' && expected === 200) {
      assert.match(response.headers.get('content-type'), /^audio\/wav\b/);
      return Buffer.from(await response.arrayBuffer());
    }
    const body = await response.json();
    assert.doesNotMatch(JSON.stringify(body), /fixture-voice-|private-provider-error|canvas-voice-api-|apiKey/);
    assert.equal(body.ok, expected === 200);
    return body;
  }

  const model = { name:'陶艺旁白', model:'fixture-tts', apiKey:key,
    baseUrl:'http://127.0.0.1:' + provider.address().port + '/v1/',
    voices:['alloy','coral'], defaultVoice:'alloy', defaultSpeed:1 };
  const created = await api('settings', { action:'save', model, makeDefault:true });
  const { defaultModelId, models:[profile] } = await api('settings');
  assert.equal(defaultModelId, profile.id);
  assert.deepEqual(created.models, [profile]);
  assert.equal(profile.hasKey, true);
  const speech = { id:profile.id, version:profile.version, voice:'coral', speed:1.25 };
  const text = '手心里的泥，慢慢成了一盏茶。';
  const preview = { speech, text, allow_remote:true };
  await api('preview', { speech, text }, 403);
  await api('preview', { ...preview, allow_remote:'true' }, 403);
  await api('preview', { ...preview, speech:{ ...speech, voice:'missing' } }, 409);
  await api('preview', { ...preview, speech:{ ...speech, speed:2.1 } }, 400);
  assert.equal(hits.length, 0);

  const wav = await api('preview', preview);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].method, 'POST');
  assert.equal(hits[0].url, '/v1/audio/speech');
  assert.equal(hits[0].auth, 'Bearer ' + key);
  assert.deepEqual(JSON.parse(hits[0].body), {
    model:model.model, input:text, voice:speech.voice, speed:speech.speed, response_format:'wav'
  });
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.ok(Math.abs((wav.length - 44) / (48000 * 2) - .6) < .01);
  assert.ok(wav.subarray(44).some(byte => byte !== 0));

  // An authorized preview must never grant access to a subsequent edit.
  await t.test('单片合成需重新授权，用 API 音频重排字幕并保存无密钥的可编辑节点',
    { skip:!process.env.DSH_REMOTION_TEST_HOME }, async () => {
      const project = join(cwd,'project'), media = join(project,'.dsh-video-media');
      await mkdir(media,{recursive:true});
      await writeFile(join(project,'canvas.json'),'{"elements":[]}');
      const config = await readFile(join(process.env.DSH_REMOTION_TEST_HOME,'canvas-workbench','remotion-runtime.json'),'utf8');
      await writeFile(join(process.env.DSH_HOME,'canvas-workbench','remotion-runtime.json'),'\ufeff'+config.replace(/^\uFEFF/,''));
      const node = {id:'source',x:0,y:0,type:'video',mediaId:randomUUID()+'.mp4'};
      execFileSync(binary,['-nostdin','-v','error','-f','lavfi','-i','color=blue:size=320x180:rate=24',
        '-t','0.75','-c:v','libx264','-pix_fmt','yuv420p',join(media,node.mediaId)],{timeout:15000});
      const signal=AbortSignal.timeout(120000);
      const saved=await videoStoryboard({project,action:'save',revision:0,signal,
        board:{ratio:'16:9',shots:[],graph:{nodes:[node],edges:[]}}});
      const render=allow_remote=>executeVideoNode({
        project,signal,checkScope:()=>signal.throwIfAborted(),progress:()=>{},
        args:{action:'video_montage',base_revision:saved.revision,node_id:node.id,allow_remote,
          montage:{narration:[text],speech,voice:true,subtitles:true}}
      });
      await assert.rejects(render(false),e=>e.status===403);
      assert.equal(hits.length,1);
      const cut=await render(true);
      assert.equal(hits.length,2);
      assert.deepEqual(hits[1],hits[0]);
      assert.ok(cut.audio && cut.duration>.75);
      assert.deepEqual(cut.speech,speech);
      assert.equal(cut.cues[0].start,.167);
      assert.equal(cut.cues[0].end,.875);
      assert.ok((await readFile(cut.srt,'utf8')).includes(text));
      const loaded=await videoStoryboard({project,action:'load',signal});
      assert.doesNotMatch(JSON.stringify(loaded.board),/fixture-voice-|127\.0\.0\.1|apiKey|allow_remote/);
      const {nodes,edges}=loaded.board.graph;
      assert.deepEqual(JSON.parse(nodes.find(n=>n.id===cut.nodeId).content).speech,speech);
      assert.ok(edges.some(e=>e.from===node.id && e.to===cut.nodeId));
    });
  const priorHits=hits.length;
  const changed = await api('settings', { action:'save', model:{ ...profile, apiKey:denied } });
  const { id, version } = changed.models[0];
  assert.equal(id, profile.id);
  assert.notEqual(version, profile.version);
  await api('preview', preview, 409);
  assert.equal(hits.length, priorHits);
  const updated = { ...preview, speech:{ ...speech, version } };
  await api('preview', updated, 401);
  assert.equal(hits.length, priorHits + 1);
  assert.equal(hits.at(-1).auth, 'Bearer ' + denied);
  const removed = await api('settings', { action:'delete', id, version });
  assert.equal(removed.defaultModelId, 'local');
  assert.deepEqual((await api('settings')).models, []);
  await api('preview', updated, 409);
  assert.equal(hits.length, priorHits + 1);
});
