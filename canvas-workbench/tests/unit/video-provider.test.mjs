import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { generateRemoteVideo, testVideoConnection, VideoProviderError } from '../../src/host/services/video-provider.js';
import { parseImageHeaderSize } from '../../src/shared/utils/image-metadata.js';
import { TINY_PNG } from '../integration/api-requests.mjs';

const video = spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=blue:s=32x32:d=0.1',
  '-c:v','libx264','-threads','1','-f','mp4','-movflags','frag_keyframe+empty_moov','pipe:1']);
const media = { skip: video.status !== 0 ? '需要 FFmpeg + libx264' : false };
const profile = { protocol:'ark', baseUrl:'https://ark.example/api/v3', apiKey:'secret-only', model:'ep-demo' };
const body = { ratio:'16:9', duration:5, resolution:'720p', imageData:TINY_PNG, prompt:'蓝釉花器' };
const mock = (data, statusCode=200, headers={}) => Object.assign(Readable.from([
  Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data))]),{ statusCode,headers });
async function fixture(t, replies, overrides={}) {
  const root = await realpath(await mkdtemp(join(tmpdir(),'dsh-cloud-video-')));
  t.after(() => rm(root,{recursive:true,force:true}));
  const calls = [], events = [];
  const transport = async (url, options) => {
    calls.push({url,...options});
    const value = replies.shift();
    if (value instanceof Error) throw value;
    return value;
  };
  const run = () => generateRemoteVideo({ profile, body, root, transport, pollMs:1,
    onProgress:message=>events.push(message), ...overrides });
  return { run, calls, events, root };
}

test('方舟使用裁切后的 adaptive 首帧，轮询后下载真实 MP4，不把密钥带给 CDN', media, async t => {
  const { run, calls, events, root } = await fixture(t,[
    mock({id:'task-1'}), mock({status:'running',progress:62}),
    mock({status:'succeeded',content:{video_url:'https://cdn.example/result?token=x'}}),
    mock(null,302,{location:'https://origin.example/asset'}), mock(video.stdout)
  ]);
  const result = await run();
  assert.deepEqual(await readFile(join(root,'.dsh-video-media',result.mediaId)), video.stdout);
  assert.equal(calls[0].url,profile.baseUrl+'/contents/generations/tasks');
  assert.equal(calls[1].url,calls[0].url+'/task-1');
  const payload=JSON.parse(calls[0].body);
  assert.equal(payload.content[1].role,'first_frame');
  assert.equal(payload.content[0].text,body.prompt);
  assert.equal(payload.ratio,'adaptive');
  assert.equal(payload.duration,5);
  assert.equal(payload.resolution,'720p');
  const png = Buffer.from(payload.content[1].image_url.url.split(',')[1],'base64');
  assert.deepEqual(parseImageHeaderSize(png),{width:1280,height:720});
  assert.deepEqual(calls.map(c=>!!c.headers.authorization),[true,true,true,false,false]);
  assert.ok(events.some(s=>s.includes('62%')));
  assert.equal(calls.filter(c=>c.method==='POST').length,1);
});

test('兼容网关用 multipart 上传，按指定分辨率缩放，鉴权读取 content，不向跳转地址转发密钥', media, async t => {
  const { run,calls } = await fixture(t,[
    mock({id:'vid_2',status:'queued'}),mock({id:'vid_2',status:'completed'}),
    mock(null,307,{location:'/signed-url?access=token'}),mock(video.stdout)
  ], { profile:{...profile,protocol:'openai',baseUrl:'http://127.0.0.1:8123/v1'}, body:{...body,ratio:'9:16',duration:4} });
  await run();
  assert.equal(calls[0].url,'http://127.0.0.1:8123/v1/videos');
  const form = calls[0].body.toString('utf8');
  assert.match(form,/name="seconds"\r\n\r\n4/);
  assert.match(form,/name="size"\r\n\r\n720x1280/);
  assert.match(form,/name="input_reference"/);
  const pos=calls[0].body.indexOf(Buffer.from([137,80,78,71]));
  assert.deepEqual(parseImageHeaderSize(calls[0].body.subarray(pos)),{width:720,height:1280});
  assert.equal(calls[2].url,calls[0].url+'/vid_2/content');
  assert.ok(calls[2].headers.authorization);
  assert.equal(calls[3].headers.authorization,undefined);
});

test('检查连接仅读取列表，不回显密钥、返回体或模型名称',async()=>{
  for(const protocol of ['openai','ark']) {
    let sent;
    const result=await testVideoConnection({profile:{...profile,protocol},transport:async(url,options)=>{
      sent={url,...options};
      return mock({data:[profile.apiKey]});
    }});
    assert.equal(sent.method,'GET');
    assert.equal(sent.body,undefined);
    assert.ok(sent.url.endsWith(protocol==='ark' ? '/tasks?page_size=1' : '/models'));
    assert.equal(result.ok,true);
    assert.ok(!JSON.stringify(result).includes(profile.apiKey));
  }
});

test('仅允许公网 HTTPS 与配置的本地网关，禁止内网、元数据、嵌入用户及 IPv6 变体', async()=>{
  let sent=0;
  for (const addr of ['http://example.com','https://localhost','https://127.1','https://10.0.0.1','https://[::1]',
    'https://[::ffff:7f00:1]','https://[fc00::1]','https://metadata.google.internal.local','https://169.254.169.254',
    'https://user:secret-only@example.com','http://10.0.0.1:8000']) {
    await assert.rejects(testVideoConnection({profile:{...profile,baseUrl:addr},transport:()=>sent++}),{status:403});
  }
  assert.equal(sent,0);
});

test('创建失败只发起一次，拒绝内网下载、异常任务编号、非法状态和泄密错误',media, async t=>{
  for (const value of [mock({},401),new Error(profile.apiKey),mock({id:'..',status:'running'}),
    mock({id:'task',status:'succeeded',content:{video_url:'http://127.0.0.1:8123/secret-only'}}),
    mock({id:'task',status:'failed',error:profile.apiKey})]) {
    const {run,calls}=await fixture(t,[value]);
    await assert.rejects(run(),e=>e instanceof VideoProviderError && !e.message.includes(profile.apiKey));
    assert.equal(calls.length,1);
  }
});

test('中止轮询后不再提交或下载',media,async t=>{
  const ctrl=new AbortController();
  const {run,calls}=await fixture(t,[mock({id:'task',status:'queued'})],{
    signal:ctrl.signal,onProgress:message=>{if(message.includes('排队'))ctrl.abort();}
  });
  await assert.rejects(run(),{status:499});
  assert.equal(calls.length,1);
});

test('仅按完整模型 ID 识别网关提供的档位，忽略列表中的敏感字段和无效值',async()=>{
  const check=async id=>testVideoConnection({profile:{...profile,protocol:'openai',model:id},transport:async()=>mock({
    data:[{id:'abc',capabilities:{resolutions:['480p'],durations:[4]}},
      {id:'abc-fast',capabilities:{video:{resolutions:['invalid','1080P','720p'],durations:['6',10,0,31,profile.apiKey]}}}]
  })});
  const info=await check('abc-fast');
  assert.deepEqual(info.capabilities.resolutions,['720p','1080p']);
  assert.deepEqual(info.capabilities.durations,[6,10]);
  assert.ok(!JSON.stringify(info).includes(profile.apiKey));
  assert.equal((await check('abc-other')).capabilities,undefined);
});
