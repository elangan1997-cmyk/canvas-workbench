import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../../src/client/core/canvas/frame/00-srcdoc.js', import.meta.url), 'utf8');
const html = vm.runInNewContext(source + '\nEXCALIDRAW_SRCDOC');
const script = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
  .find(([, body]) => body.includes('ReactDOM.createRoot'))[1];

const image = (id, customData = {}) => ({ type: 'image', id, fileId: id, x: 3, y: 560, width: 25, height: 25, customData });
const settle = () => new Promise(resolve => setImmediate(resolve));

// Keep the actual frame message handlers, React callbacks and timer boundaries.
// The fake scene deliberately returns a new array for each user edit.
function harness(width = 320) {
  const timers = new Map(), listeners = new Map(), messages = [], hooks = [], effects = [];
  let tree, main, hook, timer = 0, rows = [], files = {}, state = { selectedElementIds: { a: true } };
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
    useState(initial) {
      const index = hook++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
    },
    useRef(initial) {
      const index = hook++;
      return hooks[index] ||= { current: initial };
    },
    useEffect(setup, deps) {
      const index = hook++, prev = hooks[index];
      if (prev && deps && deps.every((v, i) => Object.is(prev.deps[i], v))) return;
      effects.push(() => { prev?.cleanup?.(); hooks[index] = { deps, cleanup: setup() }; });
    },
  };
  const document = { getElementById: () => document, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
  const window = {
    innerWidth: width, innerHeight: 580, __dshSceneToken: 'first', parent: { postMessage: m => messages.push(structuredClone(m)) },
    addEventListener(name, cb) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(cb);
    },
    removeEventListener(name, cb) { listeners.get(name)?.delete(cb); },
    React: react, ReactDOM: { createRoot: () => ({ render: element => { main = element.type; } }) },
    ExcalidrawLib: { Excalidraw() {} },
  };
  const scrolls = [], fetches = [], history = [];
  let resolveFetch;
  const response = new Promise(resolve => { resolveFetch = resolve; });
  const context = vm.createContext({
    window, document, setInterval: () => 0, clearInterval() {}, fetch: url => { fetches.push(url); return response; },
    FileReader: class { readAsDataURL() { this.result = 'data:image/png;base64,AQID'; this.onload(); } },
    Image: class { set src(url) { this.naturalWidth = this.naturalHeight = 200; this.onload(); } },
    setTimeout: cb => { timers.set(++timer, cb); return timer; }, clearTimeout: id => timers.delete(id),
  });
  vm.runInContext(script, context);
  function find(name, node = tree) {
    if (!node?.props) return;
    if ((node.props.className || '').split(' ').includes(name) || name === 'canvas' && node.props.excalidrawAPI) return node;
    for (const child of node.children) {
      if (!child) continue;
      const found = find(name, child);
      if (found) return found;
    }
  }
  const bar = {
    offsetWidth: width === 320 ? 292 : 504, offsetHeight: 40,
    style: { setProperty(k, v) { this[k] = v; } }, toggleAttribute(k, v) { this[k] = v; }, querySelector: () => null,
  };
  function render() {
    hook = 0;
    tree = main();
    const ref = find('dsh-selection-toolbar')?.props.ref;
    if (ref) ref.current = bar;
    effects.splice(0).forEach(effect => effect());
  }
  render();
  const props = find('canvas').props;
  function change(next, patch) { rows = next; if (patch) state = { ...state, ...patch }; props.onChange(rows, state, files); }
  props.excalidrawAPI({
    scrollToContent(items, options) { scrolls.push({ ids: items.map(v => v.id), options }); },
    getSceneElements: () => rows, getFiles: () => files, getAppState: () => state,
    resetScene() { files = {}; change([]); },
    history: { clear() { history.length = 0; } },
    addFiles(items) { for (const item of items) files[item.id] = item; },
    updateScene(scene) {
      if (scene.appState) state = { ...state, ...scene.appState };
      change(scene.elements || rows);
      if (scene.commitToHistory) history.push(Array.from(rows).filter(n=>!n.isDeleted).map(n=>n.id));
    },
  });
  messages.length = 0;
  return {
    change, render, find, bar, window, messages, scrolls, fetches, history, get state() { return state; },
    get rows() { return rows; }, get files() { return files; },
    resolve() { resolveFetch({ ok: true, blob: async () => ({}) }); },
    tick() { const batch = [...timers.values()]; timers.clear(); batch.forEach(cb => cb()); },
    message(data) {
      // The capture listener intercepts the message before the legacy fallback.
      listeners.get('message').values().next().value({ data, source: window.parent, stopImmediatePropagation() {} });
    },
    event(name, event) { for (const cb of listeners.get(name) || []) cb({ ...event, type: name }); },
  };
}

test('narrow selection menus fit the viewport, flip up and consume one Escape without deselecting', () => {
  const h = harness();
  h.change([image('a')]); h.render();
  assert.equal(h.bar.style.left, '8px');
  assert.equal(h.bar['data-above'], true);
  assert.ok(parseInt(h.bar.style['--menu-space']) <= parseInt(h.bar.style.top));
  assert.ok(h.find('dsh-text-rebuild-action'));
  assert.equal(h.find('dsh-layered-image-action'), undefined);
  h.find('dsh-more-toggle').props.onClick({ stopPropagation() {} }); h.render();
  assert.ok(h.find('dsh-layered-image-action'));
  assert.ok(h.find('dsh-photoshop'));
  let prevented = 0, stopped = 0;
  const key = { key: 'Escape', preventDefault() { prevented++; }, stopImmediatePropagation() { stopped++; } };
  h.event('keydown', key); h.render(); h.event('keydown', key);
  assert.equal(prevented, 1); assert.equal(stopped, 1);
  assert.ok(h.find('dsh-selection-toolbar'));
  assert.equal(h.find('dsh-selection-menu'), undefined);
  h.change([{ ...image('a'), x: 2000, y: -500 }]); h.render();
  assert.equal(parseInt(h.bar.style.left) + h.bar.offsetWidth, 312);
  assert.equal(h.bar['data-above'], false);
});

test('changing only tag or format immediately updates the label and available actions', () => {
  const h = harness(840);
  h.change([image('a')]); h.render();
  assert.ok(h.find('dsh-layered-image-action'));
  h.change([image('a', { dshTagColor: 'red' })]); h.render();
  assert.equal(h.find('dsh-image-tag-dot').props.style.background, '#ff5f57');
  h.change([image('a')]); h.render();
  assert.equal(h.find('dsh-image-tag-dot'), undefined);
  h.change([image('a', { dshSourceKind: 'psd' })]); h.render();
  assert.equal(h.find('dsh-image-tag-dot').props.style.background, '#31A8FF');
  assert.equal(h.find('dsh-layered-image-action'), undefined);
  assert.ok(h.find('dsh-text-rebuild-action'));
});

test('concurrent source refreshes preserve moves, new objects and edits made while previews load', async () => {
  const h = harness();
  h.change([image('a'), image('b')]);
  for (const id of ['a', 'b']) h.message({ type: 'refresh-source', elementId: id, url: '/preview' });
  h.change([{ ...image('a', { dshTagColor: 'blue' }), x: 200 }, image('b'), image('new')]);
  h.resolve(); await settle();
  assert.equal(h.rows.length, 3);
  assert.equal(h.rows[0].x, 200); assert.equal(h.rows[0].customData.dshTagColor, 'blue');
  assert.notEqual(h.rows[0].fileId, 'a'); assert.notEqual(h.rows[1].fileId, 'b');
  assert.equal(h.rows[2].id, 'new');
});

test('repeated filesystem polls coalesce a Photoshop batch and keep its latest update', async () => {
  const h = harness();
  h.change(Array.from({length:12},(_,id)=>image(String(id),{dshSourceKind:'psd'})));
  const send = (item,mtime) => h.message({ type:'refresh-source', elementId:item.id, mtime, url:'/preview?file='+item.id });
  for(let i=0;i<5;i++) h.rows.forEach(item => send(item,1));
  assert.equal(h.fetches.length,3);
  send(h.rows[0],2);
  send(h.rows[0],3);
  send(h.rows[10],4);
  h.resolve(); await settle();
  assert.equal(h.fetches.length,13);
  assert.equal(h.rows[0].customData.dshSourceMtime,3);
  assert.equal(h.rows[10].customData.dshSourceMtime,4);
  assert.ok(h.rows.every(row=>row.fileId!==row.id));
});

test('refreshing a deleted, replaced, renamed or previous-project image never revives its old link', async () => {
  for (const kind of ['delete', 'replace', 'rename', 'switch']) {
    const h = harness();
    h.change([image('a')]); h.message({ type: 'refresh-source', elementId: 'a', url: '/preview' });
    if (kind === 'switch') h.window.__dshSceneToken = 'second';
    if (kind === 'delete') h.change([]);
    if (kind === 'replace') h.change([{ ...image('a'), fileId: 'replacement' }]);
    if (kind === 'rename') h.change([image('a', { dshFileName: 'renamed.png' })]);
    const before = h.rows;
    h.resolve(); await settle();
    assert.equal(h.rows, before, kind); assert.equal(Object.keys(h.files).length, 0, kind);
  }
});

test('late disk hydration and each delayed load stage cannot overwrite a newer project', async () => {
  for (const stage of ['fetch', 0, 1, 2]) {
    const h = harness();
    h.message({ type: 'load', token: 'A', snapshot: { elements: [image('a')], files: {
      a: stage === 'fetch' ? { dshPath: '/project/a.png' } : { dataURL: 'old' },
    } } });
    if (stage === 'fetch') {
      h.change([image('transient')]); h.tick();
      assert.equal(h.messages.length, 0);
    } else { for (let i = 0; i < stage; i++) h.tick(); }
    h.message({ type: 'load', token: 'B', snapshot: { elements: [image('b')], files: { b: { dataURL: 'new' } } } });
    h.tick(); h.tick(); h.tick();
    h.resolve(); await settle(); h.tick(); h.tick(); h.tick();
    assert.deepEqual(h.messages.map(m => [m.type, m.token]), [['loaded', 'B']], String(stage));
    assert.deepEqual(Object.keys(h.files), ['b']);
    assert.equal(h.rows[0].id, 'b');
  }
});

test('an explicit save during project hydration does not return the previous or partial scene', () => {
  const h = harness();
  h.change([image('old')]);
  h.message({ type: 'load', token: 'B', snapshot: { elements: [image('b')], files: { b: { dataURL: 'new' } } } });
  for (let i = 0; i < 3; i++) {
    h.message({ type: 'snapshot-request', requestId: 'save' });
    assert.deepEqual(h.messages.at(-1), { type: 'snapshot-response', requestId: 'save', token: 'B', snapshot: null });
    h.tick();
  }
  h.message({ type: 'snapshot-request', requestId: 'save' });
  assert.equal(h.messages.at(-1).snapshot.elements[0].id, 'b');
});

test('arrange updates matching images in place without removing drawings, text or untagged images', () => {
  const h = harness();
  const scene = [image('a', { dshTagColor: 'green' }), { type: 'rectangle', id: 'box' },
    image('b'), { type: 'text', id: 'title', text: '春季选品' }];
  h.change(scene);
  h.message({ type: 'arrange-images', order: 'pixels', tag: 'green' });
  assert.equal(h.rows[0].width, 240);
  assert.deepEqual(h.rows.slice(1), scene.slice(1));
  assert.equal(h.messages.at(-1).count, 1);
});

test('selection notifications are immediate, lightweight and stable during moves and marquee selection', () => {
  const h = harness();
  h.change([image('a'), image('b')]);
  assert.deepEqual(h.messages, [{ type: 'image-selection', ids: ['a'], token: 'first' }]);
  h.change([{ ...image('a'), x: 80 }, image('b')]);
  h.change([image('a'), image('b')], { selectedElementIds: { b: true }, selectionElement: { type: 'selection' } });
  assert.equal(h.messages.length, 1);
  h.change([image('a'), image('b')], { selectedElementIds: { a: true, b: true }, selectionElement: null });
  h.change([image('a'), image('b')], { selectedElementIds: {} });
  assert.deepEqual(h.messages.map(m => m.ids), [['a'], ['a', 'b'], []]);
});

test('near the top, the toolbar moves beneath the image and keeps both Adobe shortcuts in 320px', () => {
  const h = harness();
  h.change([{ ...image('a'), y: 72, height: 145 }]); h.render();
  assert.ok(parseInt(h.bar.style.top) > 217);
  assert.equal(h.find('dsh-photoshop').props['aria-label'], 'Ps 编辑');
  assert.equal(h.find('dsh-illustrator').props['aria-label'], 'AI 编辑');
  const top = h.bar.style.top;
  h.change([{ ...image('a'), y: 325 }], { selectedElementsAreBeingDragged: true }); h.render();
  assert.equal(h.bar.style.top, top);
  h.change([{ ...image('a'), y: 325 }], { selectedElementsAreBeingDragged: false }); h.render();
  assert.notEqual(h.bar.style.top, top);
});

test('unselected raster images do not build labels and long selected filenames remain available', () => {
  const h = harness();
  let reads = 0;
  const photos = Array.from({ length: 1000 }, (_, i) => image(String(i), {
    dshSourceKind: 'image', get dshFileName() { reads++; return 'photo.png'; },
  }));
  h.change(photos); h.render();
  assert.equal(reads, 0);
  assert.equal(h.find('dsh-image-name-plain'), undefined);
  const name = '素材'.repeat(60) + '.png';
  h.change([image('a', { dshFileName: name })]); h.render();
  const label = h.find('dsh-image-name-plain');
  assert.ok(label.props.title.endsWith(name));
  assert.equal(label.props.tabIndex, 0);
  label.props.onKeyDown({ key: 'F2', preventDefault() {}, stopPropagation() {} }); h.render();
  assert.equal(h.find('dsh-image-name-input').props.value, name.slice(0, -4));
});

const view = { width: 800, height: 750, scrollX: 0, scrollY: 0, zoom: { value: 1 } };

test('strip focuses without unnecessary pan, supports multi-select and ignores stale projects', () => {
  const h = harness(800);
  h.change([image('a'), { ...image('b'), x: 155 }, { ...image('c'), x: 1100 }], view);
  const focus = { type: 'focus-image', token: 'first', id: 'b' };
  h.message({ ...focus, token: 'obsolete' });
  assert.deepEqual(Object.keys(h.state.selectedElementIds), ['a']);
  h.message(focus);
  assert.deepEqual(Object.keys(h.state.selectedElementIds), ['b']);
  assert.equal(h.scrolls.length, 0);
  h.message({ ...focus, id: 'a', additive: true });
  assert.deepEqual(Object.keys(h.state.selectedElementIds).sort(), ['a', 'b']);
  h.message({ ...focus, id: 'b', additive: true });
  assert.deepEqual(Object.keys(h.state.selectedElementIds), ['a']);
  h.window.matchMedia = () => ({ matches: true });
  h.message({ ...focus, id: 'c', fit: true });
  assert.equal(h.scrolls[0].options.fitToViewport, true);
  assert.equal(h.scrolls[0].options.animate, false);
  h.message({ type: 'fit-artboard', token: 'first' });
  assert.equal(h.scrolls[1].ids.length, 3);
  assert.equal(h.scrolls[1].options.fitToContent, true);
});

test('empty project cannot inherit the selection, pan or zoom of another project', () => {
  const h = harness(800);
  h.change([image('a')], { ...view, scrollX: 700 });
  h.message({ type: 'load', token: 'second', snapshot: {
    elements: [], files: {}, appState: { selectedElementIds: { a: true }, scrollX: 70, zoom: { value: 3 } }
  } });
  h.tick(); h.tick(); h.tick();
  assert.equal(h.state.zoom.value, 1);
  assert.equal(h.state.scrollX, 0);
  assert.deepEqual(Object.keys(h.state.selectedElementIds), []);
});

test('auto imports avoid prior art across 12 slots and preserve explicit placement', async () => {
  const h = harness(800);
  h.change([], view);
  const add = { type: 'add-image', url: '/preview', explicit: true, name: 'bottle.png' };
  for (let i = 0; i < 14; ++i) h.message(add);
  h.resolve(); await settle();
  assert.equal(h.rows.length, 14);
  for (const [i, a] of h.rows.entries()) {
    for (const b of h.rows.slice(i + 1)) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    }
  }
  h.message({ ...add, atX: 101, atY: 22 }); await settle();
  assert.equal(h.rows.at(-1).x, 101); assert.equal(h.rows.at(-1).y, 22);
});

test('navigation follows the visual rows after arrange without disturbing the scene order', async () => {
  const overlay = await readFile(new URL('../../src/client/app/02-CanvasOverlay.js', import.meta.url), 'utf8');
  const order = vm.runInNewContext(overlay.slice(overlay.indexOf('function imagesInReadingOrder'), overlay.indexOf('function ImageStrip')) + ';imagesInReadingOrder');
  const scene = [image('center'), { ...image('left'), x: -30, y: 563 }, { ...image('top'), y: 260 },
    { ...image('removed'), isDeleted: true }, { type: 'text' }];
  assert.equal(order(scene).map(v => v.id).join(','), 'top,left,center');
  assert.equal(scene[0].id, 'center');
});

test('material drops honor the pointer and delayed reads cannot leak into a new project', async () => {
  for (const switched of [false, true]) {
    const h = harness(800);
    h.change([], view);
    h.event('drop', { clientX: 430, clientY: 350, preventDefault() {}, stopImmediatePropagation() {},
      dataTransfer: { getData() { return JSON.stringify({ name: 'drop.png', url: '/preview' }); } } });
    await settle();
    if (switched) h.window.__dshSceneToken = 'new-project';
    h.resolve(); await settle();
    if (switched) assert.equal(h.rows.length, 0);
    else {
      assert.equal(h.rows[0].x + h.rows[0].width / 2, 430);
      assert.equal(h.rows[0].y + h.rows[0].height / 2, 350);
    }
  }
});

const batchOriginal = { ...image('a', { dshFileName: '样张.png', dshSourcePath: '/project/source.png' }), x: 180, y: 95, width: 180, height: 130 };
function outputMessage(kind = 'psd') {
  const name = '成品.' + (kind === 'image' ? 'png' : kind);
  const path = '/project/outputs/' + name;
  return { type: 'automation-output', token: 'first', id: 'batch-' + kind, sourceId: 'a', path, kind, name,
    url: '/dsh-canvas/' + (kind === 'image' ? 'image' : 'preview') + '?path=' + encodeURIComponent(path), mtime: 1234, size: 512 };
}

test('single and multi-image batch actions pass the current project token and only selected image ids', () => {
  const h = harness();
  h.change([batchOriginal], view); h.render();
  assert.equal(h.find('dsh-batch'), undefined);
  assert.equal(h.find('dsh-primary').props['aria-label'], '编辑图片');
  h.find('dsh-more-toggle').props.onClick({stopPropagation(){}}); h.render();
  h.find('dsh-batch').props.onClick();
  assert.deepEqual(h.messages.at(-1), { type: 'open-batch', token: 'first', ids: ['a'] });
  h.find('dsh-more-toggle').props.onClick({stopPropagation(){}}); h.render();
  h.change([batchOriginal, image('b'), { type: 'rectangle', id: 'frame' }], { selectedElementIds: { a: true, b: true, frame: true } });
  assert.equal(h.messages.at(-1).objectCount, 3);
  h.render(); h.find('dsh-batch').props.onClick();
  assert.deepEqual(h.messages.at(-1), { type: 'open-batch', token: 'first', ids: ['a', 'b'] });
});

test('空白起步提示不改变画布，画出第一个对象即隐藏，图形选中也能导出',()=>{
  const h=harness();
  h.message({type:'load',token:'empty',snapshot:{elements:[],files:{},appState:{}}});
  h.tick();h.tick();h.tick();h.render();
  assert.ok(h.find('dsh-blank-guide'));
  h.change([{type:'rectangle',id:'box'}],{selectedElementIds:{box:true}});h.render();
  assert.equal(h.find('dsh-blank-guide'),undefined);
  assert.deepEqual(h.messages.at(-1),{type:'image-selection',ids:[],objectCount:1,token:'empty'});
  h.change([{type:'rectangle',id:'box'}],{selectedElementIds:{}});
  assert.deepEqual(h.messages.at(-1),{type:'image-selection',ids:[],token:'empty'});
});

test('从新项目本身开始撤销，误删后立即撤销会补发原图而不重传其他预览',()=>{
  const h=harness(800);
  const open=(token,ids)=>{
    h.message({type:'load',token,snapshot:{elements:ids.map(id=>image(id)),
      files:Object.fromEntries(ids.map(id=>[id,{id,dataURL:'image-'+id,mimeType:'image/png'}])),
      appState:{...view,selectedElementIds:{a:true}}}});
    h.tick();h.tick();h.tick();h.render();
  };
  open('previous',['c']);
  open('active',['a','b']);
  assert.deepEqual(h.history,[['a','b']]);
  const original = h.rows;
  h.find('dsh-more-toggle').props.onClick({stopPropagation(){}});h.render();
  h.find('dsh-danger').props.onClick();
  assert.deepEqual(h.history,[['a','b'],['b']]);
  const removed=h.messages.find(m=>m.type==='deleted-selection');
  assert.deepEqual(removed.snapshot.usedFileIds,['b']);
  assert.deepEqual(removed.snapshot.files,{});
  h.change(original,view);h.tick();
  const restored=h.messages.filter(m=>m.type==='changed').at(-1);
  assert.deepEqual(Object.keys(restored.snapshot.files),['a']);
  assert.equal(restored.snapshot.files.a.dataURL,'image-a');
});

test('同批 PSD 按顺序读取并排成网格，损坏文件不中断其他文件，完成后只定位一次',async()=>{
  const h=harness(800);h.change([],view);
  const files=Array.from({length:12},(_,i)=>({name:'photo-'+i+'.psd',size:8000000}));
  h.message({type:'import-images',token:'first',files}); h.resolve();await settle();
  for(let i=0;i<files.length;i++){
    const requests=h.messages.filter(m=>m.type==='import-external-file');
    assert.equal(requests.length,i+1);
    const request=requests.at(-1),messageCount=h.messages.length;
    assert.equal(request.name,files[i].name);
    assert.equal(request.dataURL,'');
    assert.ok(request.file);
    h.message({type:'stop-import',token:'first',jobId:-1});
    h.message({type:'design-preview',requestId:request.requestId,token:'wrong',error:'late'});
    await settle();
    assert.equal(h.messages.length,messageCount);
    h.message({type:'design-preview',token:'first',requestId:request.requestId,
      ...(i===4?{error:'损坏'}:{image:{name:request.name,path:'/p/'+request.name,url:'/thumb',kind:'psd'}})});
    await settle();
  }
  assert.equal(h.rows.length,11);
  assert.equal(h.history.length,1);
  assert.equal(h.history[0].length,11);
  assert.equal(new Set(h.rows.map(n=>n.y)).size,3);
  assert.equal(h.rows[5].x,h.rows[0].x);
  assert.equal(h.scrolls.length,1);
  const done=h.messages.at(-1);
  assert.equal(done.type,'import-finished');
  assert.equal(done.failed,1);
  assert.equal(done.count,11);
  assert.match(done.examples[0],/photo-4\.psd.*损坏/);
});

test('预览与读取重叠时最多提前读一份，停止只保留在途文件，换项目丢弃旧结果',async()=>{
  for(const scenario of ['stop','switch','failed']){
    const h=harness(800);h.change([],view);
    const files=['a.psd','b.psd','c.psd'].map(name=>({name,size:100}));
    h.message({type:'import-images',token:'first',files});await settle();
    const requests=()=>h.messages.filter(m=>m.type==='import-external-file');
    const receipt=(index,error)=>{
      const {requestId,name}=requests()[index];
      h.message({type:'design-preview',token:'first',requestId,error,
        image:{path:'/tmp/'+name,name,kind:'psd',url:'/thumb/'+name}});
    };
    assert.equal(requests().length,1);
    receipt(0);await settle();
    assert.equal(h.rows.length,0);
    assert.equal(requests().length,2);
    assert.deepEqual(h.fetches,['/thumb/a.psd']);
    const progress=h.messages.filter(m=>m.type==='import-progress').at(-1);
    assert.equal(progress.index,1);assert.equal(progress.through,2);
    if(scenario==='switch')h.message({type:'load',token:'second',snapshot:{elements:[],appState:{},files:{}}});
    else h.message({type:'stop-import',token:'first',jobId:progress.jobId});
    receipt(1,scenario==='failed'?'损坏':null);await settle();
    assert.equal(h.rows.length,0);assert.equal(requests().length,2);
    h.resolve();await settle();
    assert.equal(requests().length,2);
    if(scenario==='switch'){
      assert.equal(h.rows.length,0);
      assert.equal(h.messages.some(m=>m.type==='import-finished'),false);
    }else{
      const failed=Number(scenario==='failed');
      assert.equal(h.rows.length,2-failed);
      assert.deepEqual(Array.from(h.rows,e=>e.customData.dshSourcePath),['/tmp/a.psd','/tmp/b.psd'].slice(0,2-failed));
      assert.equal(h.history.length,1);
      assert.equal(h.messages.at(-1).stopped,true);
      assert.equal(h.messages.at(-1).failed,failed);
    }
  }
});

test('停止后只完成正在处理的文件，切换项目后不再插入任何旧预览',async()=>{
  for(const switched of [false,true]){
    const h=harness(800);h.change([],view);
    h.message({type:'import-images',token:'first',files:[{name:'a.psd'},{name:'b.psd'}]});h.resolve();await settle();
    const {requestId}=h.messages.at(-1);
    if(switched)h.message({type:'load',token:'second',snapshot:{elements:[],appState:{},files:{}}});
    else h.message({type:'stop-import',token:'first',jobId:h.messages.find(m=>m.type==='import-progress').jobId});
    h.message({type:'design-preview',token:'first',requestId,image:{path:'/tmp/a.psd',name:'a.psd',kind:'psd',url:'/thumb'}});
    await settle();
    assert.equal(h.rows.length,switched?0:1);
    assert.equal(h.messages.filter(m=>m.type==='import-external-file').length,1);
    if(!switched)assert.equal(h.messages.at(-1).stopped,true);
  }
});

test('live batch indicators follow zoom, pan and dragging without writing the scene or intercepting clicks', () => {
  const h = harness(800);
  h.change([batchOriginal], { ...view, selectedElementIds: {} }); h.tick(); h.messages.length = 0;
  const row = { id: 'job-1', sourceId: 'a', label: '拆分图层', detail: '核对边界', status: 'running', percent: 46 };
  const progress = { type: 'automation-progress', token: 'first', items: [row] };
  h.message({ ...progress, token: 'other' }); h.render();
  assert.equal(h.find('dsh-automation-card'), undefined);
  h.message(progress); h.render(); h.tick();
  const card = h.find('dsh-automation-card');
  assert.equal(card.props.style.pointerEvents, 'none');
  assert.equal(card.props.style.left, '180px');
  assert.equal(card.props.style.top, '235px');
  assert.match(card.props['aria-label'], /拆分图层，46%，核对边界/);
  assert.equal(h.messages.length, 0);
  h.message({ type: 'snapshot-request', requestId: 'test' });
  assert.doesNotMatch(JSON.stringify(h.messages.at(-1).snapshot), /job-1|拆分图层|核对边界/);
  h.change([{ ...batchOriginal, x: 80 }], { zoom: { value: 1.25 }, scrollX: 40, scrollY: -25, selectedElementsAreBeingDragged: true });
  h.render();
  const moved = h.find('dsh-automation-card').props.style;
  assert.equal(moved.left, '150px'); assert.equal(moved.top, '260px');
  for (const [status, text] of [['failed', '失败'], ['needs_review', '待核对'], ['queued', '排队中']]) {
    h.message({ ...progress, items: [{ ...row, status }] }); h.render();
    assert.ok(h.find('dsh-automation-card').props['aria-label'].includes(text));
  }
  h.message({ ...progress, items: [] }); h.render();
  assert.equal(h.find('dsh-automation-card'), undefined);
  h.message(progress); h.render();
  h.message({ type: 'load', token: 'second', snapshot: { elements: [batchOriginal], files: {} } });
  h.tick(); h.tick(); h.tick(); h.render();
  assert.equal(h.find('dsh-automation-card'), undefined);
});

test('batch outputs preserve the live scene, avoid existing artwork, and expose the original PSD in Photoshop', async () => {
  const h = harness(800);
  const other = { ...image('b'), x: 190, y: 340, width: 220, height: 190, angle: Math.PI / 2 };
  const before = structuredClone([batchOriginal, other]);
  h.change([batchOriginal, other], view);
  for (const kind of ['psd', 'svg', 'ai', 'image']) h.message(outputMessage(kind));
  h.resolve(); await settle(); h.tick();
  const outputs = h.rows.slice(2);
  assert.equal(outputs.length, 4);
  assert.deepEqual(Array.from(h.rows.slice(0, 2)), before);
  assert.equal(h.scrolls.length, 0);
  assert.deepEqual(h.state.selectedElementIds, { a: true });
  assert.equal(h.state.zoom.value, 1);
  const seen = [];
  for (const el of outputs) {
    const cd = el.customData, message = outputMessage(cd.dshSourceKind);
    assert.equal(el.x + el.width / 2, 270);
    assert.ok(el.y > 545);
    assert.ok(seen.every(prev => el.y >= prev.y + prev.height));
    seen.push(el);
    assert.equal(cd.dshAutomationOutputId, message.id);
    assert.equal(cd.dshSourcePath, message.path);
    assert.equal(cd.dshSourceMtime, message.mtime); assert.equal(cd.dshSourceSize, message.size);
    assert.equal(cd.dshManaged, false);
    assert.deepEqual(h.messages.find(m => m.type === 'automation-output-result' && m.id === message.id),
      { type: 'automation-output-result', token: 'first', id: message.id, ok: true, elementId: el.id });
  }
  const psd = outputs.find(el => el.customData.dshSourceKind === 'psd');
  h.change(h.rows, { selectedElementIds: { [psd.id]: true } }); h.render();
  assert.equal(h.find('dsh-photoshop').props['aria-label'], '打开 PSD');
  h.find('dsh-photoshop').props.onClick();
  assert.equal(h.messages.at(-1).type, 'request-photoshop-edit');
  assert.equal(h.messages.at(-1).sourcePath, outputMessage().path);
});

test('batch output insertion deduplicates concurrent and repeated messages by path or output id', async () => {
  const h = harness(800), out = outputMessage();
  h.change([batchOriginal], view);
  h.message(out); h.message(out); h.message({ ...out, id: 'alias' });
  h.change([{ ...batchOriginal, x: 365 }, { id: 'new', type: 'rectangle', x: 10, y: 150, width: 45, height: 45 }]);
  h.resolve(); await settle();
  h.message({ ...out, path: '/elsewhere/result.psd' }); await settle();
  const replies = h.messages.filter(m => m.type === 'automation-output-result');
  assert.equal(replies.length, 4);
  assert.deepEqual(h.fetches, [out.url]);
  assert.ok(replies.every(m => m.ok && m.elementId === h.rows[2].id));
  assert.equal(h.rows.length, 3);
  assert.equal(h.rows[2].x, 365);
  assert.equal(h.rows[1].id, 'new');
  assert.equal(Object.keys(h.files).length, 1);
});

test('a delayed preview cannot cross projects or attach to a removed source, and invalid URLs fail closed', async () => {
  for (const action of ['stale', 'switch', 'delete', 'url']) {
    const h = harness(800), out = outputMessage();
    h.change([batchOriginal], view);
    if (action === 'stale') out.token = 'other';
    if (action === 'url') out.url = 'https://example.invalid/preview';
    h.message(out);
    if (action === 'switch') h.window.__dshSceneToken = 'second';
    if (action === 'delete') h.change([]);
    h.resolve(); await settle();
    assert.equal(h.rows.length, action === 'delete' ? 0 : 1, action);
    assert.equal(Object.keys(h.files).length, 0);
    const reply = h.messages.at(-1);
    assert.equal(reply.type, 'automation-output-result');
    assert.equal(reply.ok, false); assert.equal(reply.token, out.token);
    assert.ok(reply.error);
  }
});


test('Adobe originals use only the linked job and the current scene, not the extracted PNG path', () => {
  for (const [app, ext, label] of [['photoshop','psd','打开源 PSD'],['illustrator','ai','打开源 AI']]) {
    const h = harness(900);
    const origin = { jobId:'test-link',app,document:'example.'+ext };
    h.change([{ ...batchOriginal, customData: { ...batchOriginal.customData, dshBridge: origin } }], view);
    h.render();
    const button = h.find('dsh-'+app);
    assert.equal(button.props['aria-label'],label);
    button.props.onClick();
    assert.deepEqual(h.messages.at(-1), { type:'open-adobe-original', token:'first', jobId:'test-link', app });
  }
});

test('concurrent discovery and import add one PSD per path without blocking manual copies', async () => {
  const h = harness(800);
  h.change([], view);
  const file = { type:'add-image', url:'/preview', explicit:true, name:'poster.psd', kind:'psd',
    uniqueSource:true, path:'/project/assets/poster.psd' };
  h.message(file);
  h.message(file);
  h.message({ ...file, path:'/project/other/poster.psd' });
  h.resolve(); await settle();
  assert.equal(h.rows.length, 2);
  assert.equal(h.fetches.length, 2);
  h.message({ ...file, uniqueSource:false }); await settle();
  assert.equal(h.rows.length, 3);
  h.change([], view);
  h.message(file); await settle();
  assert.equal(h.rows.length, 1);
});
