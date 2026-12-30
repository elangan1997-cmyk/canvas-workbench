import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { readVideoSettings, videoSettingsHandler } from '../../src/host/services/video-settings.js';

const apiKey = 'mock-video-secret';
const profile = { name: '视频 · 标准', model: 'my-model', protocol: 'ark', apiKey,
  baseUrl: 'https://gateway.example.com/api/v3///', resolutions: ['480p','720p'], durations: [8,4],
  defaultDuration: 4, defaultResolution: '720p' };
const save = (model, makeDefault = false) => ({ action:'save', model, makeDefault });

async function fixture(t, testConnection = () => assert.fail('Should not call any provider')) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-video-prefs-'));
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
    await rm(home, { recursive:true, force:true });
  });
  const dir = join(home, 'canvas-workbench');
  const path = join(dir, 'video-settings.json');
  const run = async (body, { same = true, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const req = Object.assign(Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body || {}))]),
      { method, headers: { 'content-type':'application/json', ...headers } });
    const res = new EventEmitter(), response = {};
    res.writeHead = (status, head) => { response.status = status; response.headers = head; };
    res.end = data => { response.data = JSON.parse(data); };
    await videoSettingsHandler({}, { testConnection })(req, res, { sameOriginRequest: () => same });
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.doesNotMatch(JSON.stringify(response.data), /mock-video-secret|mock-rotated-secret|dsh-video-prefs-/);
    return response;
  };
  return { run, path, dir, home };
}

test('Windows 带 UTF-8 BOM 的模型设置可读取并保留凭据', async t => {
  const { run,path } = await fixture(t);
  const created = (await run(save(profile,true))).data;
  await writeFile(path,'\ufeff'+await readFile(path,'utf8'));
  assert.deepEqual((await run()).data,created);
  assert.equal((await readVideoSettings()).models[0].apiKey,apiKey);
});

test('视频配置仅返回安全字段，保留、轮换及删除本机凭据，旧节点版本失效', async t => {
  const { run, path, dir } = await fixture(t);
  assert.deepEqual((await run()).data, { ok:true, defaultModelId:'local', models:[] });
  const created = (await run(save(profile, true))).data;
  const old = created.models[0];
  assert.equal(created.defaultModelId, old.id);
  assert.equal(old.baseUrl, 'https://gateway.example.com/api/v3');
  assert.deepEqual(old.durations, [4,8]);
  assert.ok(old.hasKey && old.id && old.version);
  assert.ok(!('apiKey' in old));
  assert.deepEqual((await run()).data, created);
  if (process.platform !== 'win32') assert.equal((await lstat(path)).mode & 0o777, 0o600);
  const edited = (await run(save({ ...old, name:'新名称', apiKey:'' }))).data;
  assert.equal(edited.models[0].id, old.id);
  assert.notEqual(edited.models[0].version, old.version);
  assert.equal((await readVideoSettings()).models[0].apiKey, apiKey);
  assert.equal((await run(save(old))).status, 409);
  for (const patch of [{ baseUrl:'https://other.example.com/v1' }, { protocol:'openai' }])
    assert.equal((await run(save({ ...edited.models[0], ...patch }))).status, 400);
  assert.equal((await run(save({ ...edited.models[0], protocol:'openai', apiKey:'mock-rotated-secret' }))).status, 200);
  assert.equal((await readVideoSettings()).models[0].apiKey, 'mock-rotated-secret');
  assert.equal((await run({ action:'default', id:'local' })).data.defaultModelId, 'local');
  assert.equal((await run({ action:'default', id:old.id })).data.defaultModelId, old.id);
  const removed = await run({ action:'delete', id:old.id });
  assert.deepEqual(removed.data, { ok:true, defaultModelId:'local', models:[] });
  assert.deepEqual(await readdir(dir), ['video-settings.json']);
  assert.ok(!(await readFile(path, 'utf8')).includes('secret'));
});

test('检测仅请求连接，不提交生成、不保存新密钥、不把已有密钥发给新服务', async t => {
  const calls = [];
  const { run, path } = await fixture(t, async ({ profile, signal }) => {
    calls.push(profile);
    assert.ok(!signal.aborted);
    if (profile.name === '网络错误') throw new Error(profile.apiKey);
    return { ok:true, message:'连接成功', debug:profile };
  });
  const check = model => run({ action:'test', model });
  assert.deepEqual((await check(profile)).data, { ok:true, message:'连接成功' });
  await assert.rejects(lstat(path), { code:'ENOENT' });
  const saved = (await run(save(profile))).data.models[0];
  assert.equal((await check({ ...saved, baseUrl:'https://other.example.com' })).status, 400);
  assert.equal(calls.length, 1);
  assert.equal((await check(saved)).status, 200);
  assert.equal(calls.at(-1).apiKey, apiKey);
  assert.equal((await check({ ...saved, name:'网络错误', apiKey:'mock-rotated-secret' })).status, 502);
  assert.equal((await readVideoSettings()).models[0].apiKey, apiKey);
});

test('配置拒绝跨站、非 JSON、凭据 URL、私有地址、不支持的模型档位和超长请求', async t => {
  const { run } = await fixture(t);
  assert.equal((await run(undefined, { same:false })).status, 403);
  assert.equal((await run(save(profile), { headers:{ 'sec-fetch-site':'cross-site' } })).status, 403);
  assert.equal((await run(save(profile), { headers:{ 'content-type':'text/plain' } })).status, 415);
  assert.equal((await run(null, { method:'PUT' })).status, 405);
  assert.equal((await run('X'.repeat(32769))).status, 413);
  assert.equal((await run('{bad')).status, 400);
  for (const baseUrl of ['https://user:pass@dom.example', 'https://dom.example/v1?key=x', 'https://dom.example#frag',
    'http://dom.example', 'http://localhost', 'http://127.1:8111', 'https://127.0.0.1', 'https://[::1]', 'https://10.0.0.1', 'https://site.local'])
    assert.equal((await run(save({ ...profile, baseUrl }))).status, 400, baseUrl);
  for (const patch of [{ protocol:'bad' }, { durations:[0,4] }, { durations:[4,16] }, { defaultDuration:5 },
    { resolutions:['360p'] }, { defaultResolution:'1080p' }, { apiKey:'' }, { model:apiKey }, { apiKey:'a\nb' }])
    assert.equal((await run(save({ ...profile, ...patch }))).status, 400);
  assert.deepEqual((await run()).data.models, []);
  for (const host of ['localhost','127.0.0.1'])
    assert.equal((await run(save({ ...profile, baseUrl:'http://' + host + ':8080/v1' }))).status, 200);
});

test('多个窗口同时保存不丢条目，限制总数量', async t => {
  const { run } = await fixture(t);
  const result = await Promise.all(Array.from({ length:24 }, (_, i) => run(save({ ...profile, model:'video-' + i }))));
  assert.ok(result.every(r => r.status === 200));
  assert.equal((await run(save(profile))).status, 400);
  const { models } = (await run()).data;
  assert.equal(new Set(models.map(m => m.id)).size, 24);
  assert.equal(new Set(models.map(m => m.model)).size, 24);
});

test('已有配置损坏时拒绝写入，不覆盖损坏文件', async t => {
  const { run, dir, path } = await fixture(t);
  await mkdir(dir);
  await writeFile(path, '{' + apiKey);
  assert.equal((await run()).status, 500);
  assert.equal((await run(save(profile))).status, 500);
  assert.equal(await readFile(path, 'utf8'), '{' + apiKey);
});

test('拒绝通过目录或文件符号链接读写设置', { skip: process.platform === 'win32' }, async t => {
  const { run, dir, home, path } = await fixture(t);
  const outside = join(home, 'target');
  await mkdir(outside);
  await symlink(outside, dir);
  assert.equal((await run(save(profile))).status, 500);
  assert.deepEqual(await readdir(outside), []);
  await rm(dir);
  await mkdir(dir);
  await symlink(join(outside, 'file'), path);
  assert.equal((await run()).status, 500);
  assert.equal((await run(save(profile))).status, 500);
  assert.deepEqual(await readdir(outside), []);
});

test('只填接入信息即可保存，改模型重算选项，改名称保留已有自定义档位', async t => {
  const {run} = await fixture(t);
  const fields = {protocol:'ark', baseUrl:'https://gateway.example.com/v3', model:'doubao-seedance-2-0-fast-260128', apiKey};
  const saved = (await run(save(fields))).data.models[0];
  assert.deepEqual(saved.resolutions,['480p','720p']);
  assert.equal(saved.durations.length,12);
  assert.equal(saved.defaultDuration,5);
  const rename = p => ({id:p.id,version:p.version,model:p.model,protocol:p.protocol,baseUrl:p.baseUrl,name:'测试'});
  const full = (await run(save({...rename(saved), model:'doubao-seedance-2-5-261001'}))).data.models[0];
  assert.equal(full.durations.at(-1),30);assert.equal(full.resolutions.at(-1),'4k');
  const lite = (await run(save({...rename(full), model:'seedance-1.5-pro'}))).data.models[0];
  assert.deepEqual(lite.resolutions,['480p','720p','1080p']);assert.equal(lite.durations.at(-1),12);
  const custom = (await run(save(profile))).data.models.at(-1);
  const renamed = (await run(save(rename(custom)))).data.models.at(-1);
  assert.deepEqual(renamed.durations,[4,8]);assert.deepEqual(renamed.resolutions,profile.resolutions);
  const unknown = (await run(save({...rename(renamed),model:'ep-abc'}))).data.models.at(-1);
  assert.equal(unknown.capabilitySource,'fallback');
  assert.deepEqual(unknown.durations,saved.durations);
});

test('检测结果只对本次服务、模型和密钥生效，未知网关标注通用档位',async t=>{
  const {dir,path}=await fixture(t);
  const fn=videoSettingsHandler({}, {testConnection:async()=>({message:'ok',capabilities:{
    durations:[6,10],resolutions:['1080p'],defaultResolution:'1080p',defaultDuration:6,capabilitySource:'gateway'
  }})});
  const send=async(action,model)=>{
    const req=Object.assign(Readable.from([Buffer.from(JSON.stringify({action,model}))]),{method:'POST',headers:{'content-type':'application/json'}});
    const res=new EventEmitter();let data;
    res.writeHead=status=>assert.equal(status,200);res.end=body=>{data=JSON.parse(body)};
    await fn(req,res,{sameOriginRequest:()=>true});return data;
  };
  const draft={protocol:'openai',model:'custom-id',apiKey,baseUrl:'https://example.com/v1'};
  assert.deepEqual(await send('test',draft),{ok:true,message:'ok'});
  await assert.rejects(lstat(path),{code:'ENOENT'});
  for(const patch of [{model:'other-id'},{apiKey:'new-demo-key'},{baseUrl:'https://example.net/v1'}])
    assert.equal((await send('save',{...draft,...patch})).models.at(-1).capabilitySource,'fallback');
  const entry=(await send('save',draft)).models.at(-1);
  assert.deepEqual(entry.durations,[6,10]);assert.deepEqual(entry.resolutions,['1080p']);
  assert.deepEqual(await readdir(dir),['video-settings.json']);
  assert.equal((await readVideoSettings()).models.at(-1).capabilitySource,'gateway');
});
