import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { chooseSpeech } from '../../src/host/services/voice-choice.js';
import { createLocalSpeech } from '../../src/host/services/voice-provider.js';

const voice = "Microsoft 慧慧 Desktop ('简体中文')";
const text = '你好，陶艺。“$env:TMP” 和 $()。';
const signal = new AbortController().signal;
const wave = Buffer.from('RIFF....WAVEfmt ');

function fixture(list = [voice], bytes = wave) {
  const calls = [];
  const execute = (path, args, opts) => {
    const stdin = new PassThrough();
    const task = new Promise(resolve => {
      stdin.on('data', chunk => {
        const request = JSON.parse(chunk.toString('utf8'));
        calls.push({path,args,opts,request});
        resolve({stdout:request.action === 'list' ? Buffer.from(JSON.stringify(list)) : bytes});
      });
    });
    return Object.assign(task, {child:{stdin}});
  };
  return {calls, ...createLocalSpeech('win32',execute,'D:\\Windows 系统')};
}

test('Windows 仅通过标准输入发送中文音色和旁白，列举、试听复用固定脚本',async()=>{
  const {voices, audio, calls}=fixture([voice,'',null,voice,'错误\n音色']);
  const first=await voices();
  assert.deepEqual(first,[voice]);
  first.pop();
  const result=await audio({voice,text,signal,speed:.95});
  assert.deepEqual(result,{bytes:wave,format:'wav',tempo:.95});
  assert.deepEqual(calls.map(c=>c.request),[{action:'list'},{action:'speak',voice,text}]);
  assert.deepEqual(calls[0].args,calls[1].args);
  const {path,args,opts}=calls[1];
  assert.equal(path,'D:\\Windows 系统\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  assert.deepEqual(args.slice(0,-1),['-NoLogo','-NoProfile','-NonInteractive','-STA','-EncodedCommand']);
  const script=Buffer.from(args.at(-1),'base64').toString('utf16le');
  assert.ok(!script.includes(text) && !script.includes(voice));
  assert.match(script,/SetOutputToWaveStream/);
  assert.match(script,/\$speaker\.Speak\(/);
  assert.doesNotMatch(script,/SpeakSsml|Invoke-Expression/);
  assert.equal(opts.encoding,'buffer');
  assert.equal(opts.windowsHide,true);
  assert.equal(opts.signal,signal);
});

test('Windows 未安装音色、取消合成和错误音频均不冒用其他音色',async()=>{
  const {audio,calls}=fixture([voice],Buffer.from('unavailable'));
  await assert.rejects(audio({voice:'Tingting',text,speed:1,signal}),/中文音色/);
  await assert.rejects(audio({voice,text,speed:1,signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.equal(calls.length,1);
  await assert.rejects(audio({voice,text,speed:1,signal}),/WAV/);
});

test('未指定音色时使用当前系统默认中文音色，不能静默使用远程或替代用户指定音色',()=>{
  const local={id:'local', version:'local', defaultSpeed:1, defaultVoice:voice, voices:[voice]};
  const store={local,models:[],defaultModelId:'remote'};
  assert.deepEqual(chooseSpeech(store),{profile:local,voice,speed:1});
  assert.throws(()=>chooseSpeech(store,{id:'local',version:'local',voice:'Tingting',speed:1}),/音色已不可用/);
  assert.throws(()=>chooseSpeech({...store,local:{...local,defaultVoice:'',voices:[]}}),/暂无中文音色/);
});

test('macOS 并发读取音色只启动一次，超时后可重试，中文名称完整',async()=>{
  const calls=[];
  const {voices}=createLocalSpeech('darwin',async(path,args,options)=>{
    calls.push({path,args,options});
    if(calls.length===1) throw new Error('timeout');
    return {stdout:'Reed (中文（中国大陆）)  zh_CN # 你好\nTingting (中国大陆) zh_CN # 你好\nReed en_US # Hello'};
  });
  assert.deepEqual(await Promise.all([voices(),voices()]),[[],[]]);
  const expected=['Tingting','Reed (中文（中国大陆）)'];
  assert.deepEqual(await Promise.all([voices(),voices()]),[expected,expected]);
  assert.deepEqual(await voices(),expected);
  assert.equal(calls.length,2);
  assert.ok(calls.every(c=>c.options.timeout>5000));
});
