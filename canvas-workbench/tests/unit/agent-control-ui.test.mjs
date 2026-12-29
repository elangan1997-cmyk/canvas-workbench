import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const file=readFileSync(new URL('../../src/client/features/automation/01-CanvasControl.js',import.meta.url),'utf8');
function setup(){
  const nodes=['old','new','other'].map((id,i)=>({id,type:'video',heading:i===2?'草木':'釉光入水',number:i===1?3:2}));
  const graph={nodes,node:id=>nodes.find(n=>n.id===id),playable:n=>!!n,targets:[],clipIds:[],binding:'ready',loaded:true,revision:5,
    versions:{items:new Map(nodes.map(n=>[n.id,{family:n.heading,number:n.number,heading:n.heading,latest:n.id!=='old'}]))},
    labelFor:n=>n.heading+' · V'+n.number, flush:async()=>5, select(ids){this.clipIds=this.targets=ids;},
    player:id=>players[id],file:id=>id+'.mp4',importCaptured:async(n,pic,time)=>{
      assert.equal(pic.id,n.id); const id=n.id+'-'+time;
      images.push({id,customData:{dshVideoFrame:{id:n.id,file:n.id+'.mp4',time}}}); return id;
    }};
  const images=[],players=Object.fromEntries(nodes.map(n=>[n.id,{id:n.id,pause(){},currentTime:0}]));
  const state={video:false,graph,ids:[],switchWorkspace:v=>{state.video=v;},scene:()=>({elements:images}),
    focusImages:ids=>{state.ids=ids;},compare:ids=>state.comparing={items:[{id:'origin'},...ids.map(id=>({id}))]}};
  const {runCanvasControl,controlVideoIds}=vm.runInNewContext(file+'\n({runCanvasControl,controlVideoIds})',{
    setTimeout,imagesInReadingOrder:v=>v,graphRestorePosition:async(v,seconds)=>{v.currentTime=seconds;},graphCapture:async v=>[{id:v.id}]});
  const ctrl=new AbortController(),env={signal:ctrl.signal,check:()=>ctrl.signal.throwIfAborted(),confirm:async()=>{},read:()=>state,progress:()=>{}};
  return {run:steps=>runCanvasControl(steps,env),resolve:step=>controlVideoIds(step,graph),graph,env,ctrl,state,images,players};
}
test('选区、指定的旧版和默认最新版分别解析，重名与缺失时不猜',()=>{
  const {resolve,graph}=setup();
  assert.throws(()=>resolve({version:2}),/多个/);
  assert.throws(()=>resolve({label:'釉光',version:1}),/找不到/);
  assert.equal(resolve({label:'釉光入水'})[0],'new');
  assert.equal(resolve({label:'釉光入水',version:2})[0],'old');
  graph.select(['old']);
  assert.equal(resolve({label:'釉光入水'})[0],'old');
  assert.equal(resolve({version:3})[0],'new');
});
test('一句话切换版本、取帧、对比和回到精确版本与秒数',async()=>{
  const {run,state,players}=setup();
  const results=await run([{op:'to_image',label:'釉光入水',version:2,seconds:1.8},{op:'compare'}]);
  assert.equal(results[0].frames[0].seconds,1.8);
  assert.equal(results[1].compared.join(','),'origin,old-1.8');
  assert.equal(state.video,false);
  players.old.currentTime=0;
  await run([{op:'return_video'}]);
  assert.equal(state.video,true);assert.equal(players.old.currentTime,1.8);assert.equal(players.new.currentTime,0);
});
test('多帧顺序不丢失，用户终止后不执行后面的步骤',async()=>{
  const {run,env,ctrl,images}=setup();
  env.progress=text=>{if(text.startsWith('2/'))ctrl.abort();};
  await assert.rejects(run([{op:'to_image',node_ids:['new'],times:[0,1.5,2.1]},{op:'to_image',node_ids:['old']}]),/已完成 1\/2/);
  assert.deepEqual(images.map(v=>v.id),['new-0','new-1.5','new-2.1']);
});
test('按分镜顺序选择最新视频，缺镜时不丢弃原选区',async()=>{
  const {run,graph}=setup();
  graph.shots=[{id:'b'},{id:'a'}];
  for (const node of graph.nodes) {
    const take=graph.versions.items.get(node.id);
    Object.assign(take,{node,kind:'shot',family:JSON.stringify(['shot',[node.id==='other'?'a':'b']])});
  }
  const results=await run([{op:'latest_shots'}]);
  assert.equal(results[0].nodeIds.join(','),'new,other');
  graph.shots.push({id:'missing'});
  await assert.rejects(run([{op:'latest_shots'}]),/镜头 3 缺少/);
  assert.equal(graph.clipIds.join(','),'new,other');
});
test('工作台拒绝过期图层、保留选区且只在确认后回执',async()=>{
  const {run,images,state}=setup();
  images.push({id:'red'},{id:'blue',locked:true});
  let calls=[];
  Object.assign(state,{organize:async step=>{calls.push(step.op);return 1;},save:async()=>calls.push('save')});
  await assert.rejects(run([{op:'tag_images',color:'blue',element_ids:['blue']}]),/锁定/);
  assert.equal(calls.length,0);
  await run([{op:'tag_images',color:'red',element_ids:['red']},{op:'sort_images',order:'time',color:'red'}]);
  assert.deepEqual(calls,['tag_images','save','sort_images','save']);
});
test('多组重名优先使用选中版本，否则列出两个具体版名',()=>{
  const {graph,resolve}=setup();
  graph.nodes[0].heading='剪辑 · 春风';
  graph.nodes[2].heading='后期 · 春风';
  assert.throws(()=>resolve({label:'春风',version:2}),/剪辑 · 春风.*后期 · 春风/);
  graph.select(['other']);
  assert.equal(resolve({label:'春风',version:2})[0],'other');
});
