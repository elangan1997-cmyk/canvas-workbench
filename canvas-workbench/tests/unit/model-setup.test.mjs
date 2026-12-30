import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {canvasModelProposal} from '../../src/shared/contracts/model-setup.js';
import {createCanvasAutomation} from '../../src/host/services/canvas-automation.js';
import {installCanvasAutomationTool} from '../../src/host/services/canvas-automation-tool.js';

const ui = await readFile(new URL('../../src/client/features/model-settings/00-setup.js',import.meta.url),'utf8');
const {parse,prompt,keyOnlySetup}=vm.runInNewContext(ui+'\n({parse:parseCanvasModelPaste,prompt:modelSetupPrompt,keyOnlySetup})',{canvasModelProposal});
const sampleKey='sk-example-only-token';
test('仅粘贴密钥时保留现有表单，粘贴整组配置需走替换流程',()=>{
  for (const kind of ['image','voice','video']) {
    assert.equal(keyOnlySetup(parse(sampleKey,kind)),true);
    assert.equal(keyOnlySetup(parse('model=fixture-demo API_KEY='+sampleKey,kind)),false);
    assert.equal(keyOnlySetup(parse('model=fixture-demo',kind)),false);
  }
});
test('local paste handles service URLs, Chinese, environment variables, JSON and a standalone key',()=>{
  const v=parse('火山方舟 接入点 ID：ep-example API Key：'+sampleKey,'video');
  assert.equal(v.protocol,'ark'); assert.equal(v.model,'ep-example');assert.equal(v.apiKey,sampleKey);
  const i=parse('OPENAI_BASE_URL=https://gateway.example/v1/images/generations\nOPENAI_API_KEY='+sampleKey+'\nOPENAI_MODEL=img-1','image');
  assert.equal(i.baseUrl,'https://gateway.example'); assert.equal(i.model,'img-1'); assert.equal(i.apiKey,sampleKey);
  const a=parse(JSON.stringify({baseUrl:'https://gateway.example/v1/audio/speech',apiKey:sampleKey,model:'tts-1',voice:'cn_1'}),'voice');
  assert.equal(a.baseUrl,'https://gateway.example/v1');assert.equal(a.model,'tts-1');assert.equal(a.voice,'cn_1');assert.equal(a.apiKey,sampleKey);
  assert.equal(parse(sampleKey,'video').apiKey,sampleKey);
  assert.equal(parse('ark-example-token','video').baseUrl,'');
  for(const category of ['image','voice','video']){assert.ok(prompt(category).includes('model_setup'));assert.ok(!prompt(category).includes(sampleKey));}
});
test('full endpoints determine the video protocol even for a gateway hosting Seedance',()=>{
  const gateway=parse('地址 https://gateway.example/v1/videos，模型是 seedance-v1','video');
  assert.equal(gateway.protocol,'openai');assert.equal(gateway.model,'seedance-v1');
  const ark=canvasModelProposal({category:'video',baseUrl:'https://gateway.example/v3/contents/generations/tasks'});
  assert.equal(ark.baseUrl,'https://gateway.example/v3');assert.equal(ark.protocol,'ark');
  assert.throws(()=>canvasModelProposal({category:'video',baseUrl:'https://gateway.example/v1/videos',protocol:'ark'}));
  assert.equal(parse('模型为 tts-demo，音色是中文。','voice').voice,'中文');
});
test('a proposal rejects secrets, ambiguous credentials, protocol mismatches and credential-bearing URLs',()=>{
  for (const fields of [{apiKey:sampleKey},{key:sampleKey},{baseUrl:'https://service.example/?key=example'},{baseUrl:'https://alice:password@service.example'},
    {model:sampleKey},{baseUrl:'https://service.example/v1/audio/speech'},{baseUrl:'https://invalid.local'},{baseUrl:'https://example.com/'+sampleKey},{protocol:'unknown'},{voice:'zh'}]) {
    assert.throws(()=>canvasModelProposal({category:'video',...fields}),e=>!e.message.includes(sampleKey));
  }
  assert.throws(()=>parse('API Key=one-secret API Key=second-secret','image'));
  assert.throws(()=>parse('https://a.example/v1 https://b.example/v1','voice'));
});
test('registered Agent tool queues one confirmation per chat, without a project or credential storage', async t=>{
  const root=await mkdtemp(join(tmpdir(),'cw-setup-'));t.after(()=>rm(root,{recursive:true,force:true}));
  const service=createCanvasAutomation({chatContexts:new Map()},{root});t.after(()=>service.dispose());
  let tool;
  const host={effect:fn=>fn(),tools:{register:it=>{tool=it}}};
  installCanvasAutomationTool(host,service,sid=>({sessionId:sid,project:''}));
  const schema=tool.parameters.properties;
  assert.ok(schema.action.enum.includes('model_setup'));assert.ok(!Object.hasOwn(schema.setup.properties,'apiKey'));
  const run=(sid,setup,other={})=>tool.execute({action:'model_setup',setup,...other},{agent:{session:{id:sid}},signal:new AbortController().signal});
  await assert.rejects(run('',{category:'image'}));
  await assert.rejects(run('a',{category:'voice',apiKey:sampleKey}));
  await assert.rejects(run('a',{category:'voice'},{prompt:sampleKey}));
  const events=sessionId=>service.events({sessionId});
  assert.equal((await events('a')).length,0);
  const result=await run('a',{category:'video',baseUrl:'https://gateway.example/v1/videos',model:'video-01'});
  assert.equal(result.status,'pending_confirmation');
  const [first]=await events('a');assert.equal(first.setup.baseUrl,'https://gateway.example/v1');
  assert.equal((await events('b')).length,0);
  await run('a',{category:'voice',voice:'audio-a'});
  const next=await events('a');assert.equal(next.length,1);assert.equal(next[0].setup.category,'voice');
  await service.acknowledge({sessionId:'a',id:first.id});
  await service.acknowledge({sessionId:'b',id:next[0].id});
  assert.equal((await events('a')).length,1);
  await service.acknowledge({sessionId:'a',id:next[0].id});
  assert.equal((await events('a')).length,0);
  await run('b',{category:'image',model:'image-1'});
  t.mock.method(Date,'now',()=>first.deadline+180000);
  assert.equal((await events('b')).length,0);
  assert.deepEqual(await readdir(root),[]);
});
