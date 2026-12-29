import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../../src/client/app/00-DesignModeToggle.js', import.meta.url),'utf8');
function setup(draft='', snapshot=false) {
  const writes=[];
  const input={
    setDraft(value) { writes.push(value); draft=value; },
    state:{getSnapshot:()=>({draft})}
  };
  if (!snapshot) Object.defineProperty(input,'draft',{get:()=>draft});
  const editor={isConnected:true,value:draft};
  const service={for:ctx=>ctx===scope && input};
  const scope={get:key=>key==='conversation' && {input:service}};
  const sessions={list:{getSnapshot:()=>({current:'s1'})},scope:id=>id==='s1' && scope};
  const clientRootContext={get:key=>key==='sessions' && sessions, get sessions(){ throw new Error('unregistered direct service access'); }};
  const api=vm.runInNewContext(script+'\n({fillVideoDraft,videoEditPrompts})',{clientRootContext});
  return {...api,sessions,service,input,editor,writes,fill:(text,prior='',append=false)=>api.fillVideoDraft('s1',text,prior,append,editor)};
}

test('新版原生输入框按绑定会话保护选区引用，只有明确要求时才追加',()=>{
  const {sessions,service,editor,input,fill,writes}=setup('原文');
  const binding={sessionId:'s1'};
  sessions.binding=()=>binding;
  const calls=[];
  service.requestDraftInitialization=(token,opts)=>{
    assert.equal(token,binding);
    calls.push(opts.whenDraftExists);
    return opts.whenDraftExists==='keep'?'preserved':'applied';
  };
  editor.textContent='原文\u200B';
  assert.equal(fill('转场'),'occupied');
  assert.equal(fill('转场','',true),'appended');
  assert.equal(fill('转场','原文'),'filled');
  input.state.getSnapshot=()=>({draft:'原文',occurrences:[{}]});
  assert.equal(fill('转场','原文'),'occupied');
  assert.deepEqual(calls,['keep','append','replace','keep']);
  assert.deepEqual(writes,[]);
});

test('剪辑指令按素材、已剪成片和多选顺序区分，选好配音时引用该音色和语速',()=>{
  const {videoEditPrompts:prompts}=setup();
  assert.match(prompts('clip')[0][1],/本机中文音色/);
  assert.match(prompts('montage','音色 1×')[0][1],/选好的音色和语速.*保留.*同步/);
  assert.match(prompts('sequence')[0][1],/按选中顺序.*叠化.*字幕/);
  assert.ok(prompts('clip').some(([label])=>label==='加弹幕'));
});

test('仅写入当前会话，允许改选未编辑的示例，重复点击不堆叠',()=>{
  const {fill,editor,writes,fillVideoDraft}=setup();
  assert.equal(fillVideoDraft('other','换配音','',false,editor),'session');
  assert.equal(fill('换配音'),'filled');
  editor.value='换配音';
  assert.equal(fill('换配音'),'same');
  assert.equal(fill('改转场','换配音'),'filled');
  assert.deepEqual(writes,['换配音','改转场']);
});

test('原生草稿保留，用户确认追加才写回，原文和换行完整保留',()=>{
  const {fill,editor,writes}=setup('保留这句\n第二行',true);
  assert.equal(fill('改转场','保留这句'),'occupied');
  assert.deepEqual(writes,[]);
  assert.equal(fill('改转场','',true),'appended');
  editor.value='保留这句\n第二行\n改转场';
  assert.equal(fill('改转场'),'same');
  assert.deepEqual(writes,[editor.value]);
});

test('编辑状态不同步、输入框已卸载或宿主能力不可用时禁止覆盖',()=>{
  const {editor,fill,input,writes}=setup();
  editor.value='还在输入';
  assert.equal(fill('改转场'),'manual');
  editor.value=''; editor.isConnected=false;
  assert.equal(fill('改转场'),'session');
  editor.isConnected=true; input.setDraft=undefined;
  assert.equal(fill('改转场'),'manual');
  assert.deepEqual(writes,[]);
});
