import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { videoVersionIndex, nextVideoNumber } from '../../src/shared/utils/video-versions.js';
import { videoStoryboard } from '../../src/host/services/video-storyboard.js';

const shot = {id:'shot',elementId:'img',motion:'still',duration:2,prompt:''};
const {graphStackView,graphStackLayout,graphStackOrder,graphOrigin} = vm.runInNewContext(
  readFileSync(new URL('../../src/client/features/video-generation/02-Graph.js',import.meta.url),'utf8')+
  '\n({graphStackView,graphStackLayout,graphStackOrder,graphOrigin})');
const cut = (id,version,recipe={},sourceKey='montage') => ({
  id,type:'video',sourceKey,output:id+'.mp4',
  label:(sourceKey==='montage'?'剪辑':'Remotion')+' · 釉光入水'+(version>1?' · V'+version:''),
  content:JSON.stringify({title:'釉光入水',ids:['a','b'],...recipe})
});

test('叠放按真实来源切换，旧版下游保留来源，合片虚线不重接，拖动和切版不改原图',()=>{
  const output = id=>({id,type:'output',mediaId:id,x:300,y:id==='a'?0:480});
  const film = (id,content,label,y)=>({id,type:'video',label,content,output:id+'.mp4',x:600,y});
  const graph = {nodes:[
    {id:'img',type:'image',shotId:'shot',x:0,y:0},output('a'),output('b'),
    film('film-a','a,z','合片',0),film('film-b','b,z','合片 · V2',340),
    {id:'frame',type:'image',x:900,y:0}
  ],edges:[{id:'i1',from:'img',to:'a'},{id:'i2',from:'img',to:'b'},{id:'historical',from:'film-a',to:'frame'}]};
  const before=structuredClone(graph), versions=videoVersionIndex(graph,[shot]);
  const preview = (pins,delta)=>graphStackView(graph,versions,new Map(pins),delta);
  const initial=preview([]);
  assert.deepEqual(Array.from(initial.nodes,n=>n.id),['img','b','film-b','frame']);
  assert.deepEqual(Array.from(initial.edges,e=>e.id),['i2','historical']);
  assert.equal(initial.edges[1].from,'film-a');
  assert.equal(initial.edges[1].via,'film-b');
  assert.equal(initial.film.length,1);
  assert.equal(initial.film[0].from,'b');
  assert.equal(initial.byId.get('a').y,480);
  const oldSlots=new Map([[versions.items.get('a').family,'a']]);
  assert.equal(graphStackView(graph,versions,new Map(),null,oldSlots).byId.get('b').y,0);
  const pin=[versions.items.get('film-a').family,{id:'film-a',latest:'film-b'}];
  const first=preview([pin]);
  assert.equal(first.edges[1].via,undefined);
  assert.equal(first.film[0].from,'a');
  assert.equal(first.film[0].via,'b');
  assert.equal(first.byId.get('film-a').y,initial.byId.get('film-b').y);
  const drag=preview([],{id:'film-b',x:512,y:40});
  assert.equal(drag.byId.get('film-a').x,512);
  assert.equal(drag.anchors.get('film-b'),'film-a');
  const layout=graphStackLayout(graph,first);
  assert.deepEqual(layout.edges,graph.edges);
  assert.deepEqual(layout.nodes.map(n=>n.id),graph.nodes.map(n=>n.id));
  assert.deepEqual(graph,before);
});

test('历史版本来源靠近下游端口，长线和多个来源的标签位置可辨认',()=>{
  const start={x:2200,y:400}, end={x:2290,y:1900};
  const marker=graphOrigin(start,end,[1],1);
  assert.equal(marker.x,2245);
  assert.ok(Math.abs(marker.y-end.y)<45);
  assert.ok(marker.path.endsWith('2290,1900'));
  assert.equal(graphOrigin(start,end,[1,2],2).y-graphOrigin(start,end,[1,2],1).y,27);
});

test('新结果自动显示，普通导入不叠放，换版保留多选位置且不重复加入',()=>{
  const graph={nodes:[cut('one',1),cut('two',2),{id:'import',type:'video',mediaId:'src',label:'剪辑 · 釉光入水'}],edges:[]};
  const index=videoVersionIndex(graph);
  const pins=new Map([[index.items.get('one').family,{id:'one',latest:'two'}]]);
  assert.deepEqual(Array.from(graphStackView(graph,index,pins).nodes,n=>n.id),['one','import']);
  graph.nodes.push(cut('three',3));
  assert.deepEqual(Array.from(graphStackView(graph,videoVersionIndex(graph),pins).nodes,n=>n.id),['import','three']);
  assert.deepEqual([...graphStackOrder(['one','import'],'one','two')],['two','import']);
  assert.deepEqual([...graphStackOrder(['one','two'],'one','two')],['one','two']);
  assert.deepEqual([...graphStackOrder(['one'],'one','two')],[]);
});

test('视频对话标识按实际选区取旧版、顺序和导入名，不跟随最新或对照版',()=>{
  const script = readFileSync(new URL('../../src/client/features/video-generation/03-GraphWorkspace.js',import.meta.url),'utf8');
  const target = vm.runInNewContext(script+'\ngraphChatTarget');
  const {items} = videoVersionIndex({nodes:[cut('A',2),cut('B',3)],edges:[]});
  items.set('file',{name:'陶艺.mp4'});
  assert.equal(target([],items),null);
  assert.deepEqual({...target(['A'],items)},{label:'剪辑 · 釉光入水',version:'V2',title:'剪辑 · 釉光入水 · V2'});
  assert.equal(target(['file'],items).version,'');
  const multi=target(['B','A'],items);
  assert.equal(multi.label,'已选 2 段');
  assert.equal(multi.title,'1. 剪辑 · 釉光入水 · V3\n2. 剪辑 · 釉光入水 · V2');
});

test('同名剪辑和后期独立编号，同一来源换序仍属同组，能区分改词、去弹幕和换声',()=>{
  const a={voice:true,narration:['釉光','一抹蓝']}, b={...a,narration:['釉光','倒影']};
  const c={...b,speech:{voice:'Reed',speed:.9,id:'local',version:'local'}};
  const nodes=[cut('m1',1,a),cut('m2',2,b),cut('m3',3,c),cut('m4',4,{...c,ids:['b','a']}),
    cut('p1',1,{overlays:[{type:'danmaku',text:'弹幕'}]},'post'),cut('p2',2,{overlays:[]},'post'),
    cut('other',1,{ids:['a','different']})];
  const graph={nodes,edges:['p1','p2'].map(to=>({from:'film',to}))};
  const before=structuredClone(graph);
  const {groups,items}=videoVersionIndex(graph);
  assert.equal(groups.size,3);
  assert.equal(items.get('m2').change,'改第 2 句');
  assert.match(items.get('m3').change,/配音 Reed 0.9×/);
  assert.equal(items.get('m4').change,'镜头顺序调整');
  assert.equal(items.get('p2').change,'去弹幕');
  assert.notEqual(items.get('other').name,items.get('m1').name);
  assert.equal(items.get('m3').latest,false);
  assert.equal(items.get('p2').latest,true);
  assert.deepEqual(graph,before);
});

test('缺少首版、中间版和旧版重号时，不把现有高版本降号或复用号码',()=>{
  const nodes=[cut('v3',3),cut('old',1),cut('copy',3)];
  const {items}=videoVersionIndex({nodes,edges:[]});
  assert.equal(items.get('v3').number,3);
  assert.equal(items.get('copy').number,4);
  assert.equal(nextVideoNumber(nodes),5);
  assert.equal(nextVideoNumber([nodes[0]]),4);
  assert.equal(videoVersionIndex({nodes:[nodes[0]],edges:[]}).items.get('v3').number,3);
  const titled=cut('title',1,{title:'陶艺 · V7'});
  titled.label='剪辑 · 陶艺 · V7';
  assert.equal(nextVideoNumber([titled]),2);
});

test('合片通过项目合片序号区分，普通同名导入文件和未生成镜头不参与版本',()=>{
  const film={id:'film-1',type:'video',output:'x',label:'成片 · 2 镜',content:'a,b'};
  const other={...film,id:'film-2',content:'c,b',label:'成片 · 2 镜 · V2'};
  const graph={nodes:[film,other,{id:'other',type:'video',mediaId:'v',label:other.label},
    {id:'out',type:'output',label:film.label},{id:'img',type:'image',shotId:'shot'}],edges:[{from:'img',to:'out'}]};
  const {items}=videoVersionIndex(graph,[shot]);
  assert.equal(items.size,2);
  assert.equal(items.get('film-2').change,'更换第 1 镜');
  assert.equal(items.get('film-1').name,'合片 · 2 镜 · V1');
});

test('旧项目的同镜头跨模型分支重新布局和删首版后保留 V2，新拍为 V3',async t=>{
  const root=await realpath(await mkdtemp(join(tmpdir(),'canvas-takes-')));
  t.after(()=>rm(root,{force:true,recursive:true}));
  const frame={id:'img',type:'image',shotId:'shot',elementId:'img',x:0,y:1};
  const make=id=>({id,x:0,y:0,type:'output',sourceKey:'branch',label:'模型'+id,mediaId:randomUUID()+'.mp4'});
  const first=make('A'),second=make('B'),third=make('C');
  const board=outputs=>({ratio:'16:9',shots:[shot],graph:{nodes:[frame,...outputs],
    edges:outputs.map(n=>({id:'to-'+n.id,from:'img',to:n.id}))}});
  await writeFile(join(root,'canvas.json'),JSON.stringify({elements:[{id:'img',type:'image'}]}));
  await writeFile(join(root,'.dsh-storyboard.json'),JSON.stringify({version:1,revision:1,board:board([first,second])}));
  let revision=1;
  const save=async outputs=>{
    const result=await videoStoryboard({project:root,action:'save',revision,board:board(outputs)});
    revision=result.revision;
    return videoVersionIndex(result.board.graph,[shot]).items;
  };
  assert.equal((await save([second,first])).get('B').number,2);
  assert.equal((await save([second])).get('B').number,2);
  assert.equal((await save([third,second])).get('C').number,3);
  const loaded=await videoStoryboard({project:root,action:'load'});
  assert.equal(videoVersionIndex(loaded.board.graph,[shot]).items.get('B').name,'镜头 1 · V2');
});
