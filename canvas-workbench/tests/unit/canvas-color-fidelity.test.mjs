import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const sourceUrl = new URL('../../src/client/core/canvas/frame/00-srcdoc.js', import.meta.url);

async function backdrop() {
  const html = vm.runInNewContext(await readFile(sourceUrl,'utf8')+'\nEXCALIDRAW_SRCDOC');
  const code = html.slice(html.indexOf('var canvasDefaultBackground='), html.indexOf('function fileObject('));
  const helpers = vm.runInNewContext(code+'\n({updateCanvasDots,snapshotAppState,empty})',{systemDark:true});
  const grid = {style:{},classList:{toggle(name,active){grid[name]=active;}}};
  const scene = {querySelector: selector => selector === '.excalidraw-container' ? grid : null};
  return {html, grid, update:state=>helpers.updateCanvasDots(scene,state), ...helpers};
}

test('点阵在素材下方，跟随缩放和平移且不叠加到原生吸附网格',async()=>{
  const {html,grid,update}=await backdrop();
  assert.match(html,/#ex-root \.excalidraw-container\{[^}]*background-image:radial-gradient/);
  assert.doesNotMatch(html,/\.dsh-blank \.excalidraw__canvas/);
  assert.match(html,/updateCanvasDots\(sceneRef\.current,st\)/);
  update({scrollX:47,scrollY:-12,zoom:{value:.5}});
  assert.equal(grid.style.backgroundSize,'11px 11px');
  assert.equal(grid.style.backgroundPosition,'23.5px -6px');
  assert.equal(grid['dsh-snap-grid'],false);
  update({scrollX:-14,scrollY:33,zoom:{value:2},gridSize:20});
  assert.equal(grid.style.backgroundSize,'44px 44px');
  assert.equal(grid.style.backgroundPosition,'-28px 66px');
  assert.equal(grid['dsh-snap-grid'],true);
  update({zoom:{value:.125}});
  assert.equal(grid.style.backgroundSize,'11px 11px');
});

test('点阵仅适用于工作台，项目保存和透明导出不会写入点阵背景',async()=>{
  const {html,empty,snapshotAppState}=await backdrop();
  assert.equal(empty.viewBackgroundColor,'transparent');
  assert.equal(empty.theme,'dark');
  assert.equal(snapshotAppState(empty).viewBackgroundColor,'#ffffff');
  assert.equal(snapshotAppState({viewBackgroundColor:'#cd9944'}).viewBackgroundColor,'#cd9944');
  assert.equal(empty.viewBackgroundColor,'transparent');
  assert.match(html,/exportBackground:false,exportWithDarkMode:false/);
});

test('暗色画布用完整反相还原图片颜色', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  assert.match(
    source,
    /\.excalidraw\.theme--dark canvas\.excalidraw__canvas\{filter:invert\(1\) hue-rotate\(180deg\)!important\}/,
    '暗色主题必须覆盖 Excalidraw 的 invert(.93)，避免图片抬黑、发白'
  );
  assert.doesNotMatch(
    source,
    /theme--dark canvas\.excalidraw__canvas\{filter:invert\(0\.93\)/,
    '不应在 DSH 覆盖中重新引入 0.93 的对比度压缩'
  );
});
