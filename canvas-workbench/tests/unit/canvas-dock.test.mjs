import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const client = path => readFileSync(new URL('../../src/client/' + path, import.meta.url), 'utf8');
const overlay = client('app/02-CanvasOverlay.js');
const frame = vm.runInNewContext(client('core/canvas/frame/00-srcdoc.js') + '\nEXCALIDRAW_SRCDOC');
const capacity = vm.runInNewContext('(' + overlay.match(/function stripCapacity\(width\) \{[\s\S]*?\n    \}/)[0] + ')');
const resize = vm.runInNewContext(frame.slice(frame.indexOf('function automationBounds('),
  frame.indexOf('function automationResultPosition(')) + '\nresizedViewport');

test('展开会话保留输入框占位，历史与进度变化只调整通知位置', () => {
  let seatHeight = 130, chatHeight = 440, resizeChat, cursor;
  const changes = [], props = {}, effects = [], ref = { current: null };
  const scroll = {scrollTop:0, scrollHeight:970};
  const chat = {dataset:{}, getAttribute:()=>null, querySelector:()=>scroll,
    getBoundingClientRect:()=>({height:chatHeight})};
  const seat = {closest:()=>chat, querySelector:()=>null,
    getBoundingClientRect:()=>({height:seatHeight})};
  const overlay = {style:{
    setProperty(key,value) { props[key]=value; if (key==='--cw-composer-space') changes.push(value); },
    removeProperty(key) { delete props[key]; if (key==='--cw-composer-space') changes.push(null); }
  }};
  const useSeat = vm.runInNewContext(client('app/01-layout.js')+'\nuseCanvasChatSeat', {
    React: { Component:class {}, useRef:()=>ref, useLayoutEffect(run,deps) {
      const i = cursor++, old = effects[i];
      if (old && deps.every((v,j)=>v===old.deps[j])) return;
      old?.cleanup?.();
      effects[i] = {deps,cleanup:run()};
    }},
    ResizeObserver:class { constructor(cb){resizeChat=cb;} observe(){} disconnect(){} },
    MutationObserver:class { observe(){} disconnect(){} },
    requestAnimationFrame:fn=>{fn();return 0;}
  });
  const dock = {current:{closest:()=>seat}};
  const show = (mode,session='one') => {cursor=0; useSeat(dock, {overlay,mode}, session);};
  show('compose');
  seatHeight=180;
  resizeChat();
  assert.equal(props['--cw-composer-space'],'196px');
  changes.length=0;
  seatHeight=116;
  show('history');
  assert.equal(scroll.scrollTop,970);
  assert.equal(props['--cw-chat-space'],'456px');
  chatHeight=470;
  resizeChat();
  assert.equal(props['--cw-chat-space'],'486px');
  assert.equal(props['--cw-composer-space'],'196px');
  assert.ok(changes.every(value=>value==='196px'));
  show('history','two');
  assert.equal(props['--cw-composer-space'],'132px');
  show('hidden');
  assert.deepEqual(props,{});
  assert.equal(chat.dataset.cwChat,undefined);
  assert.match(client('app/03-styles.js'), /\.cw-full \.dsh-canvas-frame-wrap\{margin-bottom:var\(--cw-composer-space,/);
});

test('缩略条留出左右工具区，逐像素拉宽不会跳回另一种布局', () => {
  let previous = 3;
  for (let width = 320; width <= 1512; width++) {
    const count = capacity(width);
    assert.ok(count === previous || count === previous + 1);
    assert.ok(count >= 3 && count <= 10);
    // 177px of navigation and spacing, plus the visible thumbnails.
    const strip = 177 + count * 36;
    const available = width <= 581 ? width : width - 218 - Math.min(218, Math.max(64, width - 850));
    assert.ok(strip <= available, '工具区重叠，面板宽度 ' + width);
    previous = count;
  }
  assert.equal(capacity(610), 3);
  assert.equal(capacity(760), 8);
  assert.equal(capacity(1100), 10);
});

test('切换全屏和分栏时保持所有可见作品居中，忽略已删除对象', () => {
  const objects = [
    { x: -850, y: -315, width: 1700, height: 630 },
    { x: 50000, y: 50000, width: 20, height: 25, isDeleted: true }
  ];
  let state = {}, w = Infinity, h = Infinity;
  for (const [width, height] of [[1280, 600], [760, 720], [320, 580], [610, 630], [1280, 490]]) {
    state = resize(objects, state, w, h, width, height);
    const z = state.zoom.value;
    assert.ok(Math.abs(state.scrollX * z - width / 2) < 0.01);
    assert.ok((state.scrollX - 850) * z >= 0);
    assert.ok((state.scrollY - 315) * z >= (width <= 412 ? 138 : 104) - 0.01);
    assert.ok((state.scrollY + 315) * z <= height - (width <= 581 ? 118 : 78) + 0.01);
    w = width;
    h = height;
  }
});

test('手动放大看细节时保留缩放和视野中心，空画布不重置视口', () => {
  const state = { scrollX: -90, scrollY: -32, zoom: { value: 2 } };
  const object = { x: 0, y: 0, width: 600, height: 400 };
  const change = resize([object], state, 760, 700, 1100, 480);
  assert.equal(change.zoom, undefined);
  assert.equal(change.scrollX, -5);
  assert.equal(change.scrollY, -87);
  assert.equal(resize([], state, 760, 700, 1100, 480), null);
});

test('长对话只跳过已测量的消息，新增消息和退出画布时正确更新观察范围', () => {
  let resize, mutate;
  const watched = new Set();
  const observeRows = vm.runInNewContext(client('app/01-layout.js')+'\nobserveCanvasChatRows', {
    React: {Component:class {}},
    ResizeObserver:class {
      constructor(fn) { resize=fn; }
      observe(row) { watched.add(row); }
      unobserve(row) { watched.delete(row); }
      disconnect() { assert.equal(watched.size,0); }
    },
    MutationObserver:class {constructor(fn){mutate=fn;} observe(){} disconnect(){}}
  });
  const row = () => ({nodeType:1,dataset:{},matches:()=>true,querySelectorAll:()=>[],
    style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}}});
  const old = row(), fresh = row();
  const stop = observeRows({querySelectorAll:()=>[old],contains:()=>true});
  assert.equal(old.dataset.cwSized,undefined);
  const measure = (target,height)=>resize([{target,contentRect:{height}}]);
  measure(old,132.5);
  measure(old,0);
  assert.equal(old.style['--cw-row-height'],'132.5px');
  mutate([{removedNodes:[old],addedNodes:[fresh]}]);
  measure(old,76);
  assert.equal(old.dataset.cwSized,undefined);
  assert.equal(old.style['--cw-row-height'],undefined);
  measure(fresh,101);
  assert.equal(fresh.dataset.cwSized,'');
  assert.equal(fresh.style['--cw-row-height'],'101px');
  stop();
  assert.equal(fresh.dataset.cwSized,undefined);
  assert.equal(fresh.style['--cw-row-height'],undefined);
});
