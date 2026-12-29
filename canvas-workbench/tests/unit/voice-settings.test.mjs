import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { register } from '../../src/host/routes/external.routes.js';
import { readVoiceSettings, voiceSettingsHandler } from '../../src/host/services/voice-settings.js';

const apiKey = 'mock-voice-secret';
const localVoices = async () => ['Tingting', 'Meijia', 'Reed (中文（中国大陆）)'];
const profile = { name:'普通话', model:'speech-v1', apiKey, baseUrl:'https://gateway.example.com/v1///',
  voices:['alloy','声音 A'], defaultVoice:'声音 A', defaultSpeed:1.1 };
const save = (model, makeDefault = false) => ({ action:'save', model, makeDefault });

async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-voice-prefs-'));
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(async () => {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
    await rm(home, { recursive:true, force:true });
  });
  const dir = join(home, 'canvas-workbench');
  const path = join(dir, 'voice-settings.json');
  const run = async (body, { same = true, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const req = Object.assign(Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body || {}))]),
      { method, headers: { 'content-type':'application/json', ...headers } });
    const res = new EventEmitter(), response = {};
    res.writeHead = (status, head) => { response.status = status; response.headers = head; };
    res.end = data => { response.data = JSON.parse(data); };
    await voiceSettingsHandler({}, { localVoices })(req, res, { sameOriginRequest: () => same });
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.doesNotMatch(JSON.stringify(response.data), /mock-voice-secret|mock-rotated-secret|dsh-voice-prefs-/);
    return response;
  };
  return { run, path, dir, home };
}

test('注册独立的配音设置和试听入口', () => {
  const routes = [];
  register({ add(spec, handler) {
    if (spec.path.startsWith('/dsh-canvas/voice-')) {
      routes.push([spec.method, spec.path, spec.prefix]);
      assert.equal(typeof handler, 'function');
    }
  } }, {});
  assert.deepEqual(routes, [[null, '/dsh-canvas/voice-settings', false], ['POST', '/dsh-canvas/voice-preview', false]]);
});

test('配音设置返回本机音色，密钥仅保留在本机，轮换地址、切换默认与删除受版本约束', async t => {
  const { run, path, dir } = await fixture(t);
  const local = { id:'local', version:'local', name:'本机配音', voices:await localVoices(), defaultVoice:'Tingting', defaultSpeed:1 };
  const empty = { ok:true, defaultModelId:'local', models:[], local };
  assert.deepEqual((await run()).data, empty);
  const created = (await run(save(profile, true))).data;
  const old = created.models[0];
  assert.equal(created.defaultModelId, old.id);
  assert.equal(old.baseUrl, 'https://gateway.example.com/v1');
  assert.ok(old.hasKey && old.id && old.version);
  assert.equal(old.defaultVoice, profile.defaultVoice);
  assert.deepEqual(old.voices, profile.voices);
  assert.ok(!('apiKey' in old));
  assert.deepEqual((await run()).data, created);
  if (process.platform !== 'win32') assert.equal((await lstat(path)).mode & 0o777, 0o600);
  const edited = (await run(save({ ...old, name:'新名称', apiKey:'' }))).data.models[0];
  assert.equal(edited.id, old.id);
  assert.notEqual(edited.version, old.version);
  assert.equal((await readVoiceSettings(localVoices)).models[0].apiKey, apiKey);
  for (const version of [undefined, old.version]) {
    assert.equal((await run(save({ ...old, version }))).status, 409);
    for (const action of ['default','delete'])
      assert.equal((await run({ action, id:old.id, version })).status, 409);
  }
  const changed = { ...edited, baseUrl:'https://other.example.com' };
  assert.equal((await run(save(changed))).status, 400);
  const rotated = (await run(save({ ...changed, apiKey:'mock-rotated-secret' }))).data.models[0];
  assert.equal((await readVoiceSettings(localVoices)).models[0].apiKey, 'mock-rotated-secret');
  assert.equal((await run({ action:'default', id:'local' })).status, 409);
  assert.equal((await run({ action:'default', id:'local', version:'local' })).data.defaultModelId, 'local');
  assert.equal((await run({ action:'delete', id:'local', version:'local' })).status, 400);
  const { id, version } = rotated;
  assert.equal((await run({ action:'default', id, version })).data.defaultModelId, id);
  assert.deepEqual((await run({ action:'delete', id, version })).data, empty);
  assert.deepEqual(await readdir(dir), ['voice-settings.json']);
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { defaultModelId:'local', models:[] });
});

test('同时更改一个音色配置只允许一个版本写入', async t => {
  const { run } = await fixture(t);
  const entry = (await run(save(profile))).data.models[0];
  const results = await Promise.all([.5, 2].map(defaultSpeed => run(save({ ...entry, defaultSpeed }))));
  assert.deepEqual(results.map(r => r.status).sort(), [200,409]);
  assert.deepEqual((await run()).data, results.find(r => r.status === 200).data);
});

test('配置拒绝跨站、非 JSON、凭据 URL、私有地址、无效音色、语速和超长请求', async t => {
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
  for (const patch of [{ baseUrl:'https://gateway.example.com/v1/audio/speech' }, { voices:[] },
    { voices:['alloy',' alloy '], defaultVoice:'alloy' }, { voices:Array(49).fill('a') }, { defaultVoice:'other' },
    { defaultSpeed:.49 }, { defaultSpeed:2.01 }, { defaultSpeed:'1' }, { voices:[apiKey], defaultVoice:apiKey },
    { apiKey:'' }, { model:apiKey }, { apiKey:'a\nb' }])
    assert.equal((await run(save({ ...profile, ...patch }))).status, 400);
  assert.deepEqual((await run()).data.models, []);
  for (const host of ['localhost','127.0.0.1'])
    assert.equal((await run(save({ ...profile, baseUrl:'http://' + host + ':8080/v1' }))).status, 200);
});

test('多个窗口同时保存不丢条目，限制总数量', async t => {
  const { run } = await fixture(t);
  const result = await Promise.all(Array.from({ length:24 }, (_, i) => run(save({ ...profile, model:'voice-' + i }))));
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
