import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../../src/client/features/video-generation/02-Graph.js', import.meta.url), 'utf8');
const { graphSeed, graphAssets, graphLinkProblem, graphLayout, graphFrame, graphReadingTarget, graphStep, graphResizeView, graphPostGroup, graphTypes, graphStarter, graphSwitchVideoModel, graphVideoChoice, graphVideoParams, graphFilmLinks, graphRelated } = vm.runInNewContext(
  script + '\n({graphSeed, graphAssets, graphLinkProblem, graphLayout, graphFrame, graphReadingTarget, graphStep, graphResizeView, graphPostGroup, graphTypes, graphStarter, graphSwitchVideoModel, graphVideoChoice, graphVideoParams, graphFilmLinks, graphRelated})', { crypto: webcrypto });
const list = [{ id:'p', kind:'psd' }, { id:'one' }, { id:'two' }];

test('分栏优先显示下一步操作，前后切换节点不改变原连线、画面顺序和可读尺寸', () => {
  const graph = graphStarter('video',['one']), nodes = graph.nodes;
  const before = JSON.stringify(graph);
  const [image, output] = nodes;
  assert.equal(graphReadingTarget(nodes), output);
  assert.equal(graphReadingTarget(nodes,image.id), image);
  assert.equal(graphStep(nodes,'',1),image);
  assert.equal(graphStep(nodes,image.id,-1),output);
  assert.equal(graphStep(nodes,output.id,1),image);
  assert.equal(graphStep([],'',-1),undefined);
  const blank = graphStarter('video',[]).nodes;
  assert.equal(graphReadingTarget(blank),blank[0]);
  const many = graphStarter('board',['one','two']).nodes;
  assert.equal(graphReadingTarget(many,'removed').type,'storyboard');
  for (const item of nodes) {
    const {x,z} = graphFrame([item],271,690,1.08);
    assert.ok(z >= .9 && x + item.x*z >= 15 && x + (item.x+graphTypes[item.type][2])*z <= 256);
    const compact = graphFrame([item],271,310,1.08,true);
    assert.ok(compact.z>=.74 && compact.y+item.y*compact.z>=44);
    assert.ok(compact.y+(item.y+graphTypes[item.type][3])*compact.z<=305);
  }
  assert.equal(JSON.stringify(graph),before);
});

test('四种快速开始均按合法方向连线，无重叠、无副作用，重复创建 ID 唯一', () => {
  const ids = Object.freeze(['b', 'a', 'b']);
  const all = new Set();
  for (const [key, input, types, count] of [
    ['image', [], ['edit'], 0],
    ['image', ids, ['image', 'edit'], 1],
    ['board', ids, ['image', 'prompt', 'storyboard', 'output'], 3],
    ['board', [], ['image', 'prompt', 'storyboard', 'output'], 3],
    ['video', ids, ['image', 'output'], 1],
    ['capture', ids, ['video', 'image', 'edit'], 2]
  ]) {
    const { nodes, edges } = graphStarter(key, input);
    assert.deepEqual(Array.from(nodes, n => n.type), types);
    assert.equal(edges.length, count);
    for (const { id } of [...nodes, ...edges]) {
      assert.ok(id && !all.has(id));
      all.add(id);
    }
    for (const [i, e] of edges.entries()) {
      assert.equal(graphLinkProblem({ nodes, edges: edges.slice(0, i) }, e.from, e.to), '');
    }
    for (const a of nodes) for (const b of nodes) {
      if (a === b) continue;
      const [, , w, h] = graphTypes[a.type], [, , w2, h2] = graphTypes[b.type];
      assert.ok(a.x + w < b.x || b.x + w2 < a.x || a.y + h < b.y || b.y + h2 < a.y);
    }
    const image = nodes.find(n => n.type === 'image');
    if (image) assert.deepEqual([...image.elementIds], key === 'capture' || !input.length ? [] : ['b', 'a']);
    if (key === 'video') assert.equal(nodes.at(-1).sourceKey, 'branch');
    if (key === 'capture') assert.equal(nodes[0].mediaId, undefined);
    if (key === 'board') assert.equal(nodes[2].count, input.length ? 2 : 5);
  }
  assert.deepEqual(Array.from(graphStarter('image').nodes, n => n.type), ['edit']);
  assert.throws(() => graphStarter('unknown'), /模板/);
});

test('联动高亮只沿上游和下游传播，分支、汇合、独立节点与循环均可处理', () => {
  const nodes = ['a','b','c','d','side','other','alone'].map(id => ({ id }));
  const edges = [['a','b'],['b','c'],['c','d'],['a','side'],['other','d']].map(([from, to]) => ({ from, to }));
  const related = id => [...graphRelated({ nodes, edges }, id)].sort();
  assert.deepEqual(related('b'), ['a','b','c','d']);
  assert.deepEqual(related('d'), ['a','b','c','d','other']);
  assert.deepEqual(related('alone'), ['alone']);
  assert.deepEqual(related('missing'), []);
  edges.push({ from: 'c', to: 'b' });
  assert.deepEqual(related('c'), ['a','b','c','d']);
});

test('旧项目按分镜顺序建图，新项目优先选区，再回退至非 PSD 原图', () => {
  const ids = (shots, selection) => {
    const g = graphSeed({ shots }, list, selection);
    return [...graphAssets(g, g.nodes.find(n => n.type === 'storyboard').id)];
  };
  assert.deepEqual(ids([], []), ['one','two']);
  assert.deepEqual(ids([], ['p']), ['p']);
  assert.deepEqual(ids([{elementId:'two'},{elementId:'one'},{elementId:'two'}], ['p']), ['two','one']);
});

test('校验连线方向、重复输入、循环和主输出冲突', () => {
  const g = graphSeed({shots:[]}, list, []);
  const [image, text, plan, result] = g.nodes.map(n => n.id);
  assert.match(graphLinkProblem(g, image, plan), /已存在/);
  assert.match(graphLinkProblem(g, result, image), /循环/);
  assert.match(graphLinkProblem(g, image, result), /分镜/);
  assert.match(graphLinkProblem(g, image, text), /不能/);
  g.nodes.push({type:'edit',id:'edit'});
  assert.equal(graphLinkProblem(g, text, 'edit'), '');
  assert.equal(graphLinkProblem(g, image, 'edit'), '');
  g.edges = g.edges.filter(e => e.from !== image);
  assert.deepEqual([...graphAssets(g, plan)], []);
});

test('自动排节点保留连线且同列不重叠，视口适配后整图可见', () => {
  const g = graphSeed({shots:[]}, list, []);
  const fitted = graphLayout(g);
  assert.deepEqual(g.edges, fitted.edges);
  for (const n of fitted.nodes) for (const m of fitted.nodes) {
    if (n === m || n.x !== m.x) continue;
    assert.ok(n.y + graphTypes[n.type][3] < m.y || m.y + graphTypes[m.type][3] < n.y);
  }
  for (const width of [320, 560, 760, 1240]) {
    const {x,y,z} = graphFrame(fitted.nodes, width, 680);
    for (const n of fitted.nodes) {
      assert.ok(x + n.x*z >= 0 && x + (n.x+graphTypes[n.type][2])*z <= width);
      assert.ok(y + n.y*z > 50 && y + (n.y+graphTypes[n.type][3])*z < 630);
    }
  }
});

test('合片按已保存的原片顺序标示来源，换片不串线，整理后仍然在输出右侧', () => {
  const graph = { edges: [], nodes: [
    { id:'a', type:'output', mediaId:'a.mp4' }, { id:'b', type:'output', mediaId:'b.mp4' },
    { id:'film-1', type:'video', content:'b.mp4,a.mp4', output:'joined.mp4' }
  ] };
  const input = () => [...graphFilmLinks(graph)].map(e => [e.from, e.take]);
  assert.deepEqual(input(), [['b',1],['a',2]]);
  assert.deepEqual([...graphRelated(graph, 'film-1')].sort(), ['a','b','film-1']);
  assert.deepEqual([...graphRelated(graph, 'b')].sort(), ['b','film-1']);
  const arranged = graphLayout(graph);
  const x = id => arranged.nodes.find(n => n.id === id).x;
  assert.ok(x('film-1') > x('a'));
  assert.equal(arranged.edges.length, 0);
  graph.nodes[1].mediaId = 'c.mp4';
  assert.deepEqual(input(), [['a',2]]);
});

test('新增节点取 API 默认档位，成片保留本机，切换、重载、过期与删除均不会串用配置', () => {
  const api = { id:'abc', version:'v1', resolutions:['720p','1080p'], durations:[4,8],
    defaultDuration:4, defaultResolution:'720p', baseUrl:'https://example.invalid', hasKey:true };
  const catalog = { defaultModelId:'abc', models:[api] }, local = { maxSeconds:5 };
  const fresh = graphVideoChoice({}, catalog, local, '9:16', 2);
  assert.deepEqual({ ...graphVideoParams(fresh) }, { modelId:'abc', modelVersion:'v1', resolution:'720p', duration:4, ratio:'9:16' });
  const saved = { ...graphVideoParams(fresh), resolution:'1080p', duration:8 };
  assert.deepEqual({ ...graphVideoParams(graphVideoChoice(saved, catalog, null, '16:9')) }, saved);
  assert.equal(graphVideoChoice({mediaId:'old.mp4'}, catalog, local, '9:16').size, '288×512');
  assert.equal(graphVideoChoice({modelId:'local'}, catalog, local, '16:9').id, 'local');
  assert.equal(graphVideoChoice({...saved, modelVersion:'old'}, catalog, local, '16:9').stale, true);
  assert.equal(graphVideoChoice(saved, {models:[]}, local, '16:9').stale, true);
});

test('收放聊天框保持视口中心，重新打开按原片聚焦最近两版，排除其他视频',()=>{
  const before={x:-1050,y:-700,z:.74};
  const after=graphResizeView(before,240,-300);
  assert.equal(after.x,before.x+120);
  assert.equal(after.y,before.y-150);
  assert.equal(after.z,before.z);
  assert.deepEqual({...graphResizeView(after,-240,300)},before);
  const videos=['src','other','v1','v2','side','v3'].map((id,i)=>({id,type:'video',output:id+'.mp4',sourceKey:i>1?'post':undefined}));
  const graph={nodes:videos,edges:videos.slice(2).map(n=>({from:n.id==='side'?'other':'src',to:n.id}))};
  assert.deepEqual(Array.from(graphPostGroup(graph),n=>n.id),['v3','src','v2']);
  assert.deepEqual(Array.from(graphPostGroup(graph,videos[4]),n=>n.id),['side','other']);
  assert.equal(graphPostGroup({nodes:videos.slice(0,2),edges:[]}).length,0);
});

test('多选剪片自动定位到新节点，按剪辑顺序显示源视频', () => {
  const nodes = ['a','b','c','film'].map(id=>({id,type:'video',output:id+'.mp4'}));
  nodes.at(-1).sourceKey='montage';
  const edges = ['b','a','c'].map(from=>({from,to:'film'}));
  assert.deepEqual(Array.from(graphPostGroup({nodes,edges}),n=>n.id),['film','b','a','c']);
});

test('跨画布传送按完整的有序选区复用，支持旧版单图引用，不篡改原节点', () => {
  const {graphTransferTarget: find,graphImages} = vm.runInNewContext(script+'\n({graphTransferTarget,graphImages})');
  const refs=graphImages(['b','a','a']);
  const graph={nodes:[{type:'output',elementId:'a'},{type:'image',elementId:'a'},{type:'image',...refs},{type:'image'}]};
  assert.equal(find(graph,['a']),graph.nodes[1]);
  assert.equal(find(graph,['b','a']),graph.nodes[2]);
  assert.equal(find(graph,['a','b']),undefined);
  assert.equal(find(graph,['b']),undefined);
  assert.equal(find(graph,[]),undefined);
  assert.deepEqual([...refs.elementIds],['b','a']);
});

test('送图文保留准确的源版本，按叠化中点和剪辑时间找到对应参考图，缺源时安全降级', () => {
  const {graphFrameFile:file,graphFrameOrigin:origin} = vm.runInNewContext(script+'\n({graphFrameFile,graphFrameOrigin})');
  const graph={nodes:[{type:'image',id:'a',elementId:'first'},{type:'image',id:'b',elementId:'second'},
    {type:'output',id:'s1',mediaId:'v1'}, {type:'output',id:'s2',mediaId:'v2'},
    {type:'video',id:'cut',output:'v3.mp4'}, {type:'video',id:'post'}],
    edges:[{from:'a',to:'s1'},{from:'b',to:'s2'},{from:'cut',to:'post'}]};
  const montage=n=>n?.id==='cut'?{ids:['s1','s2'],fps:24,clips:[{from:0,frames:73},{from:61,frames:70}]}:null;
  assert.equal(file(graph.nodes[2],'old.mp4'),'v1');
  assert.equal(file(graph.nodes[4],'old.mp4'),'v3.mp4');
  assert.equal(origin(graph,'cut',2.7,montage,[]),'first');
  assert.equal(origin(graph,'post',2.9,montage,[]),'second');
  graph.nodes.splice(3,1);
  assert.equal(origin(graph,'cut',3.4,montage,[]),undefined);
  graph.edges.push({from:'post',to:'cut'});
  assert.equal(origin(graph,'post',1,()=>null,[]),undefined);
});

test('画布进度条写入实际视频时间，暂停后可直接取帧，原生播放和回原片会更新进度', () => {
  const client = readFileSync(new URL('../../src/client/features/video-generation/03-GraphWorkspace.js', import.meta.url), 'utf8');
  const React={createElement:(type,props,...children)=>({type,props,children}),useRef:current=>({current}),useLayoutEffect(){}};
  const Player = vm.runInNewContext(script+'\n'+client+'\nGraphPlayer',{React});
  const v = {duration:5.71,currentTime:0,pause(){ this.paused=true; }};
  const input={style:{setProperty(name,value){this[name]=value;}}}, clock={};
  let active;
  const {children:[video,track,elapsed]}=Player({'aria-label':'剪辑 V2',register:el=>active=el});
  video.props.ref(v);track.props.ref.current=input;elapsed.props.ref.current=clock;
  video.props.onLoadedMetadata();
  assert.equal(active,v);
  assert.equal(input.max,'5.71');
  track.props.onInput({currentTarget:{valueAsNumber:3.321}});
  assert.ok(v.paused);
  assert.equal(v.currentTime,3.321);
  assert.equal(input.value,'3.321');
  assert.equal(clock.textContent,'3.32 / 5.71 s');
  v.currentTime=1.32;
  video.props.onSeeked();
  assert.equal(input.value,'1.32');
  track.props.onInput({currentTarget:{valueAsNumber:NaN}});
  assert.equal(v.currentTime,1.32);
  video.props.ref(null);
  assert.equal(active,null);
});

test('桌面非随机访问视频只在首次拖动读取一次，连续拖动取最后位置，卸载释放本地预览',async()=>{
  let reads=0;
  const freed=[];
  const env={AbortController, setTimeout,clearTimeout, location:{protocol:'dsh-app:'},
    URL:{createObjectURL:()=>'blob:test',revokeObjectURL:value=>freed.push(value)},
    fetch:async()=>{reads++;return {ok:true,blob:async()=>({})};}};
  const {graphSeek:seek,releaseGraphPlayer:release}=vm.runInNewContext(script+'\n({graphSeek,releaseGraphPlayer})',env);
  const player=Object.assign(new EventTarget(),{src:'dsh-app://app/dsh-canvas/video-media',duration:5.71,pause(){}});
  const p=seek(player,2.02);
  assert.equal(seek(player,4.23),p);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(player.src,'blob:test');
  player.dispatchEvent(new Event('loadedmetadata'));
  await p;
  assert.equal(player.currentTime,4.23);
  seek(player,3.321);
  assert.equal(player.currentTime,3.321);
  assert.equal(reads,1);
  release(player);
  assert.deepEqual(freed,['blob:test']);
});

test('回原片等待旧版本媒体就绪并验证实际解码时间，滑块先移动不会误报成功',async()=>{
  const restore = vm.runInNewContext(script+'\ngraphRestorePosition',{setTimeout,clearTimeout});
  const v=Object.assign(new EventTarget(),{duration:5.71,readyState:0,seeking:true,currentTime:0,pause(){}});
  let done=false;
  const ctrl=new AbortController();
  const wait=restore(v,4.202,ctrl.signal).then(()=>done=true);
  assert.equal(v.currentTime,0);
  v.readyState=1;
  v.dispatchEvent(new Event('loadedmetadata'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(v.currentTime,4.202);
  assert.equal(done,false);
  v.readyState=2;v.seeking=false;v.currentTime=0;
  v.dispatchEvent(new Event('seeked'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(done,false);
  v.currentTime=4.202;
  v.dispatchEvent(new Event('seeked'));
  await wait;
  assert.equal(done,true);
  v.readyState=0;
  const canceled=restore(v,2.1,ctrl.signal);
  ctrl.abort();
  await assert.rejects(canceled,/定位失败/);
});

test('同一节点在模型间切换时更换可选范围，回到本机清除远程参数',()=>{
  const a={id:'a',version:'A',resolutions:['480p','720p'],durations:[4,5,6],defaultResolution:'720p',defaultDuration:5};
  const b={id:'b',version:'B',resolutions:['1080p'],durations:[8,12],defaultResolution:'1080p',defaultDuration:8};
  const catalog={models:[a,b],defaultModelId:'a'}, local={maxSeconds:5};
  const old={modelId:'a',modelVersion:'A',resolution:'480p',duration:6};
  const next=graphSwitchVideoModel('b',catalog,local,old);
  const view=graphVideoChoice(next,catalog,local,'9:16');
  assert.deepEqual(view.resolutions,b.resolutions);assert.deepEqual(view.lengths,b.durations);
  assert.deepEqual({...graphVideoParams(view)},{ratio:'9:16',modelId:'b',modelVersion:'B',resolution:'1080p',duration:8});
  assert.equal(old.duration,6);
  const offline=graphSwitchVideoModel('local',catalog,local,next);
  assert.equal(offline.duration,5);assert.equal(offline.modelVersion,undefined);assert.equal(offline.resolution,undefined);
  assert.equal(graphSwitchVideoModel('missing',catalog,local,old),null);
  assert.equal(graphVideoChoice({...old,modelVersion:'old'},catalog,local,'9:16').lengths.length,0);
});
