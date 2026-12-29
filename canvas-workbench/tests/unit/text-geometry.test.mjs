import test from 'node:test';
import assert from 'node:assert/strict';
import { refineTextGeometry } from '../../src/host/services/text-geometry.js';
import { mergeTextCandidates } from '../../src/host/services/text-coverage.js';

test('matches model rows to measured table lines without merging their text or columns', () => {
  const blocks = [
    { text: '【产品名称】', x: 36, y: 414, width: 204, height: 58, color: '#123456' },
    { text: '观赏鱼专用盐', x: 242, y: 414, width: 400, height: 58 }
  ];
  const result = refineTextGeometry(blocks, [
    { text: '观赏鱼专用盐', x: 80, y: 120, width: 660, height: 122 },
    { text: '【产品名称】 观赏鱼专用盐', x: 60, y: 427, width: 371, height: 34 }
  ]);
  assert.equal(result.refinedCount, 2);
  assert.equal(result.blocks[0].text, blocks[0].text);
  assert.equal(result.blocks[0].color, '#123456');
  assert.equal(result.blocks[0].y, 425);
  assert.equal(result.blocks[1].y, 425);
  assert.equal(result.blocks[0].height, 38);
  assert.ok(result.blocks[0].x + result.blocks[0].width < result.blocks[1].x + 5);
});

test('minor local OCR omissions still align model content and overlap duplicates without changing text', () => {
  const text = '路途颠簸、产品相互摩擦，会产生少量粉尘。';
  const result = refineTextGeometry([
    { text, x: 70, y: 1187, width: 590, height: 30 },
    { text, x: 52, y: 1210, width: 522, height: 30 }
  ], [{ text: '路途、产品相互摩擦，会产生少量粉尘。', x: 48, y: 1208, width: 567, height: 32 }]);
  assert.equal(result.refinedCount, 2);
  assert.ok(result.blocks.every((b) => b.text === text && b.y === 1206 && b.x === 46));
});

test('excludes packaging outside selection, rotated text and unmatched OCR content', () => {
  const block = { text: '观赏鱼专用盐', x: 100, y: 1300, width: 300, height: 50, rotation: 0 };
  const line = { text: '观赏鱼专用盐', x: 130, y: 1305, width: 260, height: 30 };
  assert.deepEqual(refineTextGeometry([block], [line], [{ x: 0, y: 0, width: 800, height: 900 }]).blocks, [block]);
  assert.equal(refineTextGeometry([{ ...block, rotation: 15 }], [line]).refinedCount, 0);
  assert.equal(refineTextGeometry([block], [{ ...line, text: '不相关文字' }]).refinedCount, 0);
});

test('short badge OCR fragments cannot shrink a complete model number',()=>{
 const block={text:'02',x:53,y:1214,width:49,height:35};
 assert.deepEqual(refineTextGeometry([block],[{text:'02',x:88,y:1238,width:21,height:16}],[],{minLength:2}).blocks,[block]);
});

test('上下偏移的同一免责声明会被吸附到同一条本地 OCR 行并合并',()=>{
 const text='效果示意；实际表现受缸体、鱼只密度、过滤系统与维护影响';
 const a={text,x:28,y:1565,width:862,height:42,confidence:90};
 const b={text,x:36,y:1640,width:847,height:29,confidence:97.9};
 const line={text,x:36,y:1604,width:847,height:42};
 const refined=refineTextGeometry([a,b],[line]);
 assert.equal(refined.blocks[0].y,1602);
 assert.equal(mergeTextCandidates(refined.blocks).length,1);
});

test('模型把同一行复制到近百像素外时仍吸附到真实本地 OCR 行',()=>{
 const text='同一缸水，同一机位';
 const falseBox={text,x:271,y:1471,width:375,height:46};
 const line={text,x:266,y:1561,width:386,height:43};
 const refined=refineTextGeometry([falseBox],[line]);
 assert.equal(refined.refinedCount,1);
 assert.equal(refined.blocks[0].y,1559);
 const disclaimer={text:'效果示意；实际表现受缸体、鱼只密度、过滤系统与维护影响',x:28,y:1558,width:861,height:35};
 const disclaimerLine={text:disclaimer.text,x:36,y:1640,width:847,height:29};
 assert.equal(refineTextGeometry([disclaimer],[disclaimerLine]).blocks[0].y,1638);
});
