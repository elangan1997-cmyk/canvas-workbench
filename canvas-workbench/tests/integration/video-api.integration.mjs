import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { startHost } from './host-harness.mjs';
import { TINY_PNG } from './api-requests.mjs';

// Test the actual DSH Host, filesystem store, frame encoding and HTTP transport.
// The only provider is an ephemeral fixture on loopback. No desktop credentials.
test('设置 → 连通性 → 节点参数 → 请求与轮询 → MP4 入库 → 删除', async t => {
  const video = spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=32x32:d=0.1',
    '-c:v','libx264','-threads','1','-f','mp4','-movflags','frag_keyframe+empty_moov','pipe:1']);
  if (video.status !== 0) return t.skip('需要 FFmpeg 和 libx264');
  const old = process.env.DSH_HOME;
  const cwd = await realpath(await mkdtemp(join(tmpdir(),'canvas-video-api-')));
  process.env.DSH_HOME = join(cwd, 'isolated');
  const project = join(cwd,'陶艺测试'), key = 'dummy-video-fixture';
  let host;
  const hits = [];
  const provider = createServer(async (req,res) => {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    hits.push({ method:req.method, url:req.url, auth:req.headers.authorization, body:Buffer.concat(parts).toString('latin1') });
    if (req.url.endsWith('/content')) return res.writeHead(200,{'content-type':'video/mp4'}).end(video.stdout);
    res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(req.url.endsWith('models')
      ? { data:[] } : { id:'job01',status:req.method === 'POST' ? 'queued' : 'completed' }));
  });
  t.after(async () => {
    await host?.close();
    if (provider.listening) await new Promise(resolve => provider.close(resolve));
    if (old === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = old;
    await rm(cwd,{recursive:true,force:true});
  });
  await mkdir(project);
  await writeFile(join(project,'canvas.json'),'{"elements":[]}');
  await new Promise(resolve => provider.listen(0,'127.0.0.1',resolve));
  host = await startHost({ pluginDir:fileURLToPath(new URL('../../',import.meta.url)),workspaceRoot:cwd });
  const api = async (path, data, expected = 200) => {
    const r = await fetch(host.baseUrl + '/dsh-canvas/' + path,{
      headers:{origin:host.baseUrl,'content-type':'application/json','sec-fetch-site':'same-origin'},
      ...(data && { method:'POST', body:JSON.stringify(data) })
    });
    const body = await r.json();
    assert.equal(JSON.stringify(body).includes(key),false);
    assert.equal(r.status,expected,body.error);
    return body;
  };
  const model = {protocol:'openai',model:'demo-i2v',name:'测试',apiKey:key,
    baseUrl:'http://127.0.0.1:' + provider.address().port + '/v1', resolutions:['720p','1080p'],
    defaultResolution:'720p', durations:[4,8], defaultDuration:4};
  await api('video-settings',{action:'test',model});
  await api('video-settings',{action:'save',model,makeDefault:true});
  const { defaultModelId,models:[profile] } = await api('video-settings');
  assert.equal(defaultModelId, profile.id);
  assert.equal((await api('capabilities')).data.capabilities['video.generate'],true);
  const node = { cwd,project,ratio:'9:16',duration:8,resolution:'1080p',modelId:profile.id,modelVersion:profile.version,
    imageData:TINY_PNG,prompt:'瓷瓶转动' };
  await api('video-model',node,403);
  assert.equal(hits.length,1);
  const result = await api('video-model',{ ...node,allowRemote:true });
  assert.deepEqual(hits.map(r => r.method+' '+r.url),['GET /v1/models','POST /v1/videos','GET /v1/videos/job01','GET /v1/videos/job01/content']);
  assert.ok(hits.every(r => r.auth === 'Bearer '+key));
  for (const [field,value] of Object.entries({model:'demo-i2v',size:'1080x1920',seconds:'8'}))
    assert.ok(hits[1].body.includes('name="'+field+'"\r\n\r\n'+value+'\r\n'),field);
  assert.ok(hits[1].body.includes('name="input_reference"'));
  assert.deepEqual(await readFile(join(project,'.dsh-video-media',result.mediaId)),video.stdout);
  const after = await api('video-settings',{action:'delete',id:profile.id});
  assert.equal(after.defaultModelId,'local');
  assert.equal(after.models.length,0);
});
