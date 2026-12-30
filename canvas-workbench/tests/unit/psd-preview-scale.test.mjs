import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psdPreviewScale } from '../../scripts/psd-preview-scale.mjs';

const card = Object.freeze({type:'image', customData:{dshSourceKind:'psd'}, width:240, height:160});

test('常规 PSD 预览从全览到 150% 复用同一缓存，视口缩放值保持不变', () => {
  for (const dpr of [1,2]) {
    for (const value of [.1,.21,.44,.95,1,1.319,1.5]) {
      const zoom = Object.freeze({ value });
      assert.equal(psdPreviewScale(card,zoom,dpr).value,1.5);
      assert.equal(zoom.value,value);
    }
  }
});

test('高清屏和大幅设计稿限制额外像素，放大时从不使用低于所需清晰度的缓存', () => {
  for (const dpr of [1,1.5,2,3,4]) for (const width of [24,160,240,420,1280,4096]) {
    for (const value of [.1,.43,1,1.5,1.6,2,3,5,8,20,30]) {
      const zoom = {value};
      const next = psdPreviewScale({...card, width}, zoom, dpr);
      assert.ok(next.value >= value);
      const max = Math.max(width,card.height)*dpr;
      if (next !== zoom) assert.ok(Math.floor(next.value*max) <= 1536);
      if (max*value>1536) assert.equal(next,zoom);
    }
  }
});

test('普通图片、图形和文字仍走原渲染路径，导出不进入 PSD 缓存', () => {
  const zoom = {value:.5};
  for (const obj of [{type:'image'}, {...card,type:'text'}, {...card,type:'rectangle'},
    {...card,customData:{dshSourceKind:'svg'}}, {...card,customData:{dshSourceKind:'image'}}]) {
    assert.equal(psdPreviewScale(obj,zoom,2),zoom);
  }
  const source=readFileSync(new URL('../../vendor/excalidraw-0.17.6.production.min.js',import.meta.url),'utf8');
  assert.equal(source.split('/*cw-psd-start*/').length,2);
  assert.ok(source.includes('t&&!t.isExporting?(/*cw-psd-start*/'+psdPreviewScale.toString()));
  assert.ok(source.includes('Q.zoomValue!==u.zoom.value&&e.customData&&e.customData.dshSourceKind==="psd"'));
});
