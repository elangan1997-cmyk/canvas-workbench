// 本地 Excalidraw 补丁：去除协作配置、保留 SVG 色彩、固定桌面编辑器布局。
//
// 背景:excalidraw-0.17.6.production.min.js 是上游官方压缩构建,内含其托管
// 协作服务(excalidraw.com)的客户端配置 VITE_APP_FIREBASE_CONFIG(带一个
// 形似 GCP apiKey 的公开客户端 key)。画布工作台把 Excalidraw 当作纯本地
// 绘图组件在隔离 iframe 里使用,从不调用协作功能,该配置是死数据;但它会让
// 安全扫描器(dsh-plugin-vet R7 等规则)报"硬编码密钥"误报。
//
// 处理:把配置字面量整体替换为 null。另一个补丁让 SVG 保持和 PNG 相同的深色模式色彩处理。
//   VITE_APP_FIREBASE_CONFIG:'{"apiKey":…}'  →  VITE_APP_FIREBASE_CONFIG:null
// 升级 vendored Excalidraw 后请重新运行本脚本。上游原文件的 sha256 记录在
// CHANGELOG 对应版本条目中,可自行下载 npm 的 excalidraw@0.17.6 压缩产物核对。
//
//   node scripts/patch-vendor-excalidraw.mjs           # 应用补丁(幂等)
//   node scripts/patch-vendor-excalidraw.mjs --check   # 只校验:已补丁且无 AIza 残留
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { psdPreviewScale } from './psd-preview-scale.mjs';

const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(pluginRoot, 'vendor', 'excalidraw-0.17.6.production.min.js');

const CONFIG_RE = /VITE_APP_FIREBASE_CONFIG:'[^']*AIza[^']*'/g;

// 0.17.6 默认将所有 SVG 视为线稿并在深色模式反色。这里的 SVG 是产品设计稿。
const imageGuard = 'return"dark"===n.theme&&(0,i.wi)(e)&&!N(e,t)';
const svgException = imageGuard + '&&(null===(r=t.imageCache.get(e.fileId))||void 0===r?void 0:r.mimeType)!==d.LO.svg';

// DSH 桌面工作台通过拖动分栏改变 iframe 宽度。仅固定 editor 的控件布局，
// 让缩放和撤销始终可用。保留 viewport 弹窗断点、触控识别和侧栏空间判断。
const editorPrefix = 'a=e.device.editor,l=(0,I.v4)(a,{isMobile:';
const editorSuffix = ',canFitSidebar:r>i});return a!==l&&(e.device=Uo(Uo({},e.device),{},{editor:l}),!0)}},this.onResize=';
const responsive = editorPrefix + 'e.isMobileBreakpoint(r,o)' + editorSuffix;
const desktop = editorPrefix + '!1' + editorSuffix;
const viewport = 'isLandscape:n>r,isMobile:e.isMobileBreakpoint(n,r)';
// Excalidraw 0.17.6 rebuilds the raster cache of every visible photo after
// each zoom. Quantize only PSD preview caches and keep smoothing when scaled.
// The original export branch draws directly from the source, bypassing V.
const cache = 'i=t?n.zoom:z.zoom,a=G.get(e)';
const smooth = 'var Q=V(e,r,u),ee=n.imageSmoothingEnabled;null!=u&&u.shouldCacheIgnoreZoom';
const preview = 'i=t&&!t.isExporting?(/*cw-psd-start*/' + psdPreviewScale.toString() +
  '/*cw-psd-end*/)(e,n.zoom,window.devicePixelRatio):t?n.zoom:z.zoom,a=G.get(e)';
const scaled = smooth + '||u&&Q.zoomValue!==u.zoom.value&&e.customData&&e.customData.dshSourceKind==="psd"';
const source = await readFile(target, 'utf8');
const base = source.replace(/\/\*cw-psd-start\*\/[\s\S]*?\/\*cw-psd-end\*\//,
  ()=>'/*cw-psd-start*/' + psdPreviewScale.toString() + '/*cw-psd-end*/')
  .replace(preview,cache).replace(scaled,smooth);
if (base.split(cache).length !== 2 || base.split(smooth).length !== 2 || base.includes('cw-psd-start')) {
  throw new Error('Excalidraw 图片缓存或平滑处理已变化，请核对 PSD 预览缩放补丁');
}
const raw = base.replace(svgException + '}', imageGuard + '}').replace(responsive, desktop)
  .replace(cache,()=>preview).replace(smooth,scaled);
if (raw.split(imageGuard + '}').length !== 2) throw new Error('请检查新版 Excalidraw 的 SVG 反色逻辑');
if (raw.includes(responsive) || raw.split(desktop).length !== 2 || raw.split(viewport).length !== 2) {
  throw new Error('Excalidraw 编辑器或视口断点位置已变化，请重新核对桌面布局补丁');
}
const hits = raw.match(CONFIG_RE) ?? [];

if (process.argv.includes('--check')) {
  const patched = raw === source && !hits.length && !raw.includes('AIza');
  console.log(patched
    ? `vendor 补丁一致，已校验桌面布局、PSD 缓存、SVG 色彩及 Firebase 配置（sha256 ${createHash('sha256').update(raw).digest('hex').slice(0, 16)}…）`
    : 'vendor 的桌面布局、PSD 缓存、SVG 色彩或 Firebase 配置补丁缺失，请运行 npm run patch:vendor');
  process.exit(patched ? 0 : 1);
}

if (!hits.length) {
  if (!raw.includes('AIza')) {
    if (raw !== source) await writeFile(target, raw);
    console.log(raw === source ? 'vendor 已是补丁状态,无需处理' : '桌面布局、PSD 缓存和深色 SVG 补丁已应用');
  } else {
    console.error('未匹配到已知的 Firebase 配置模式,但文件里仍有 AIza 字样——上游格式可能变化,请人工检查');
    process.exit(1);
  }
} else {
  const patched = raw.replace(CONFIG_RE, 'VITE_APP_FIREBASE_CONFIG:null');
  await writeFile(target, patched);
  console.log(`已中性化 ${hits.length} 处 VITE_APP_FIREBASE_CONFIG(文件 sha256 ${createHash('sha256').update(patched).digest('hex').slice(0, 16)}…)`);
}
