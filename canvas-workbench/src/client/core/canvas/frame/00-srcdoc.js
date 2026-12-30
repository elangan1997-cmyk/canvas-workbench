// Shared between the Excalidraw iframe and the video graph. Keep the renderer
// self-contained so it can also run inside the isolated srcdoc.
const WORKBENCH_PENDING_STYLE = `
.dsh-pending{--pd-ink:var(--dsh-fg,var(--cw-ink,#222936));--pd-muted:var(--dsh-fg-muted,var(--cw-muted,#586479));--pd-surface:var(--dsh-surface,var(--cw-surface,#fff));--pd-blue:var(--cw-blue,light-dark(#405bd9,#a4b8ff));container-type:size;position:absolute;isolation:isolate;box-sizing:border-box;overflow:hidden;pointer-events:none;user-select:none;border-radius:clamp(5px,9%,15px);color:var(--pd-ink);background:var(--pd-surface);box-shadow:0 4px 16px #131a320b;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif}
.dsh-pending::before,.dsh-pending::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none}
.dsh-pending::before{background:radial-gradient(ellipse at 52% 37%,color-mix(in srgb,var(--pd-blue) 13%,transparent),transparent 66%),linear-gradient(140deg,#739aff0a,transparent 68%,#a98aff0a)}
.dsh-pending::after{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--pd-blue) 24%,transparent)}
.dsh-pending .cw-wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:clamp(5px,5cqmin,13px);text-align:center;padding:0 6%;box-sizing:border-box}
.dsh-pending .cw-wait-icon{position:relative;width:clamp(12px,28cqmin,60px);height:clamp(12px,28cqmin,60px);flex:none;color:var(--pd-blue);overflow:visible}
.dsh-pending .cw-wait-icon path{transform-box:fill-box;transform-origin:center;animation:cw-sheet-float 2.6s cubic-bezier(.4,0,.2,1) infinite}
.dsh-pending .cw-wait-icon path:nth-child(2){animation-delay:-.21s}
.dsh-pending .cw-wait-icon path:nth-child(3){animation-delay:-.42s}
.dsh-pending[data-queued=true] .cw-wait-icon path{animation:none}
.dsh-pending[data-queued=true] .cw-wait-icon{color:var(--pd-muted);opacity:.7}
.dsh-pending .cw-wait-name,.dsh-pending .cw-wait-info{display:block;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;line-height:1.35}
.dsh-pending .cw-wait-name{font-weight:600;font-size:clamp(11px,8.6cqmin,19px);color:var(--pd-ink)}
.dsh-pending .cw-wait-info{font-size:clamp(10px,7cqmin,14px);font-weight:450;font-variant-numeric:tabular-nums;color:var(--pd-muted);letter-spacing:.02em;margin-top:-1.6cqmin}
.dsh-pending .cw-wait-track{width:64%;height:4px;background:color-mix(in srgb,var(--pd-blue) 15%,transparent);border-radius:99px;overflow:hidden}
.dsh-pending .cw-wait-track>div{height:100%;background:var(--pd-blue);border-radius:inherit;transition:width .36s ease}
@keyframes cw-sheet-float{0%,100%{transform:translateY(0)}48%{transform:translateY(-3px)}}
@container (max-width:102px) or (max-height:90px){.dsh-pending .cw-wait{gap:4px}.dsh-pending .cw-wait-info{display:none}.dsh-pending .cw-wait-name{font-size:10px}}
@container (max-width:76px) or (max-height:54px){.dsh-pending .cw-wait-name,.dsh-pending .cw-wait-track{display:none}.dsh-pending .cw-wait-icon{width:51cqmin;height:51cqmin}}
@media(prefers-reduced-motion:reduce){.dsh-pending .cw-wait-icon path{animation:none}.dsh-pending .cw-wait-track>div{transition:none}}
`;
function workspacePendingBody(E, title, detail, elapsed, percent) {
  const value = Number.isFinite(percent) ? Math.max(0,Math.min(100,Math.round(percent))) : null;
  const info = [detail, value !== null ? value+'%' : '', elapsed].filter(Boolean).join('  ·  ');
  return E('div', {className:'cw-wait', role:'status','aria-label': title + (detail ? '，'+detail : '')},
    E('svg', {className:'cw-wait-icon',viewBox:'0 0 48 48','aria-hidden':true,fill:'currentColor',stroke:'currentColor',strokeWidth:1.4,strokeLinejoin:'round'},
      [14,7,0].map((dy,i)=>E('path',{key:i, d:'M5 '+(17+dy)+' Q3 '+(16+dy)+' 5 '+(15+dy)+' L22 '+(6+dy)+' Q24 '+(5+dy)+' 26 '+(6+dy)+' L43 '+(15+dy)+' Q45 '+(16+dy)+' 43 '+(17+dy)+' L26 '+(26+dy)+' Q24 '+(27+dy)+' 22 '+(26+dy)+' Z', fillOpacity:[.09,.26,.87][i],strokeOpacity:[.46,.72,1][i]}))),
    E('div',{className:'cw-wait-name'},title),
    info && E('div',{className:'cw-wait-info','aria-live':'off'},info),
    value !== null && E('div',{className:'cw-wait-track',role:'progressbar','aria-label':title,'aria-valuenow':value},
      E('div',{style:{width:value+'%'}})));
}
// Excalidraw (MIT, 完全开源商用) 版 iframe：替代 tldraw，保留相同 postMessage 协议。
// 从 CDN 加载 React + Excalidraw UMD；离线/内网环境可能加载失败。
const EXCALIDRAW_SRCDOC = `<!doctype html><html><head><meta charset="utf-8"><style>
    /* Keep PSD badges above the drawing surface and below the native toolbar (z-index 4). */
    .dsh-name-layer{position:absolute;inset:0;z-index:3;pointer-events:none;overflow:hidden}
    ${WORKBENCH_PENDING_STYLE}
    @keyframes dshSweep{0%{left:-35%}100%{left:100%}}.dsh-image-name-plain{position:absolute;box-sizing:border-box;user-select:none}
    /* Keep native tool bindings, drop-downs and keyboard handling at every split size. */
    #ex-root .excalidraw{--editor-container-padding:12px;--color-primary:#365bd8;--color-primary-darker:#2c4db9;--color-primary-light:#e5ecff;--color-primary-light-darker:#d8e3ff;--color-brand-active:#365bd8;--island-bg-color:var(--dsh-surface,#fff);--dock-ink:#35435a;--dock-hover:#edf2fb;--dock-line:#dbe2ed;--dock-shadow:0 3px 10px #182d530a,0 1px 2px #12284d06;--shadow-island:0 0 0 1px var(--dock-line),var(--dock-shadow)}
    #ex-root .excalidraw.theme--dark{--color-primary:#aabfff;--color-primary-light:#263963;--color-primary-light-darker:#344e80;--island-bg-color:var(--dsh-surface,#1b2028);--dock-ink:#dce6f6;--dock-hover:#303b4e;--dock-line:#394354;--dock-shadow:0 4px 14px #03071140,0 1px 3px #0002}
    #ex-root .App-menu_top{grid-template-columns:42px minmax(0,1fr) 42px;gap:8px}
    #ex-root .App-menu_top__left{position:relative;z-index:2;gap:10px}
    #ex-root .App-menu_top .dropdown-menu-container{max-height:calc(100vh - 74px);overflow-y:auto;overscroll-behavior:contain}
    #ex-root .App-menu_top .dropdown-menu-container,#ex-root .App-menu__left{border-radius:12px}
    #ex-root .App-toolbar .HintViewer,#ex-root .App-toolbar label:has([data-testid="toolbar-image"]){display:none}
    #ex-root .App-toolbar,#ex-root .App-menu_top .main-menu-trigger,#ex-root .App-menu_bottom .layer-ui__wrapper__footer-left section,#ex-root .App-menu_bottom .help-icon{box-sizing:border-box;padding:4px;border:1px solid var(--dock-line);border-radius:22px;background:var(--island-bg-color);box-shadow:var(--dock-shadow);color:var(--dock-ink);--icon-fill-color:var(--dock-ink)}
    #ex-root .App-menu_top .main-menu-trigger,#ex-root .App-menu_bottom .help-icon{width:42px;height:42px;display:grid;place-items:center}
    #ex-root .App-menu_top .main-menu-trigger svg,#ex-root .App-menu_bottom .help-icon svg{width:19px;height:19px;color:var(--dock-ink)}
    #ex-root .App-toolbar-container{--lg-button-size:32px;--lg-icon-size:17px}
    #ex-root .App-toolbar>.Stack_horizontal{gap:2px;align-items:center}
    #ex-root .App-toolbar .App-toolbar__divider{margin:0 3px;height:18px;background:var(--dock-line)}
    #ex-root .App-toolbar .ToolIcon__icon,#ex-root .App-toolbar .App-toolbar__extra-tools-trigger{width:var(--lg-button-size);height:32px;padding:0;border-radius:50%;color:var(--dock-ink);background:transparent;box-shadow:none}
    #ex-root .App-toolbar .ToolIcon__keybinding{font:500 8px/1 -apple-system,sans-serif;bottom:2px;right:3px;color:inherit;opacity:.62}
    #ex-root .App-toolbar .ToolIcon:hover .ToolIcon__icon,#ex-root .App-toolbar .App-toolbar__extra-tools-trigger:hover,#ex-root .App-menu_top .main-menu-trigger:is(:hover,[aria-expanded=true]),#ex-root .App-menu_bottom .help-icon:hover{background:var(--dock-hover)}
    #ex-root .App-toolbar .ToolIcon input:checked+.ToolIcon__icon,#ex-root .App-toolbar .App-toolbar__extra-tools-trigger--selected{background:#365bd8;color:white;--icon-fill-color:#fff;--color-on-primary-container:white;box-shadow:0 1px 3px #164abc33}
    #ex-root .App-toolbar .ToolIcon__icon svg{color:inherit}
    #ex-root .App-toolbar .ToolIcon input:focus-visible+.ToolIcon__icon,#ex-root .App-menu button:focus-visible{outline:2px solid var(--color-primary);outline-offset:1px}
    #ex-root .App-menu_bottom{--lg-button-size:32px;--lg-icon-size:17px;bottom:12px;padding:0 12px;align-items:center}
    #ex-root .App-menu_bottom .layer-ui__wrapper__footer-left section{height:42px;gap:10px;align-items:center}
    #ex-root .App-menu_bottom :is(.zoom-actions,.undo-redo-buttons){position:relative;margin:0;background:transparent;box-shadow:none;overflow:visible}
    #ex-root .App-menu_bottom .zoom-actions:after{content:"";position:absolute;top:7px;right:-5px;width:1px;height:18px;background:var(--dock-line)}
    #ex-root .App-menu_bottom :is(.zoom-actions,.undo-redo-buttons) button{width:32px;height:32px;border:0!important;background:transparent!important;box-shadow:none;border-radius:16px!important;color:var(--dock-ink)}
    #ex-root .App-menu_bottom :is(.zoom-actions,.undo-redo-buttons) button:hover:not(:disabled){background:var(--dock-hover)!important}
    #ex-root .App-menu_bottom .zoom-actions .reset-zoom-button{width:48px!important;min-width:0!important;padding:0!important;font:600 12px/1 -apple-system,sans-serif!important;font-variant-numeric:tabular-nums!important;letter-spacing:-.2px}
    @media(max-width:580px){
      #ex-root .App-menu_top{grid-template-columns:42px minmax(0,1fr) 0;gap:4px}
      #ex-root .App-toolbar-container{--lg-button-size:clamp(23px,calc((100vw - 130px)/12),32px)}
      #ex-root .App-toolbar .ToolIcon__keybinding{display:none}
    }
    @media(max-width:412px){
      #ex-root .App-toolbar-container{--lg-button-size:32px}
      #ex-root .App-toolbar>.Stack_horizontal{grid-auto-flow:row;grid-template-columns:repeat(6,32px);gap:3px}
      #ex-root .App-toolbar .App-toolbar__divider{display:none}
      #ex-root .App-menu_top__left .selected-shape-actions{margin-top:35px}
      #ex-root .App-menu_top .App-toolbar__extra-tools-dropdown .dropdown-menu-container{max-height:calc(100vh - 110px)}
    }
    .dsh-moving+.dsh-name-layer .dsh-selection-toolbar,.dsh-moving+.dsh-name-layer .dsh-image-name-plain,.dsh-moving+.dsh-name-layer .dsh-image-tag-corner{visibility:hidden;pointer-events:none}
    #ex-root .dsh-photo-mode .excalidraw:not(.excalidraw--mobile) .selected-shape-actions{display:none}
    #ex-root .excalidraw-container{--dsh-dot:#d6dae2;background-color:var(--dsh-bg,#f5f6f8);background-image:radial-gradient(circle,var(--dsh-dot) 1px,transparent 1.3px);background-size:22px 22px}
    #ex-root .excalidraw-container.theme--dark{--dsh-dot:#33353b;background-color:var(--dsh-bg,#191a1e)}
    #ex-root .excalidraw-container.dsh-snap-grid{background-image:none}
    .dsh-image-name-plain{max-width:min(300px,50vw);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:grab;pointer-events:auto;font:550 11px/18px -apple-system,"PingFang SC",sans-serif;color:var(--dsh-fg,#405074);background:var(--dsh-surface,#fff);border-radius:5px;padding:0 5px;box-shadow:0 1px 3px #1b305312}
    .dsh-image-name-plain:hover{color:light-dark(#365bd8,#afc4ff)}
    .dsh-image-name-input{position:absolute;z-index:85;box-sizing:border-box;height:24px;padding:3px 7px;border:1px solid #3b82f6;border-radius:6px;background:#fff;box-shadow:0 0 0 3px rgba(59,130,246,.18);color:#1e293b;font:500 11px/16px ui-rounded,"SF Pro Rounded",sans-serif;outline:none;pointer-events:auto;transform:translateY(-27px)}
    .dsh-selection-toolbar{position:absolute;z-index:80;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:3px;box-sizing:border-box;width:max-content;max-width:calc(100vw - 16px);min-width:0;padding:4px;border:1px solid var(--dsh-line,rgba(255,255,255,.14));border-radius:21px;background:var(--dsh-surface,#191e28);box-shadow:0 5px 18px rgba(22,39,73,.10),0 1px 3px rgba(22,39,73,.06);color:var(--dsh-fg,#f8fafc);pointer-events:auto;white-space:nowrap;animation:dsh-toolbar-in .12s ease-out}
    .dsh-selection-count{padding:0 7px;color:var(--dsh-fg-muted,#94a3b8);font:600 11px/28px ui-rounded,"SF Pro Rounded",sans-serif}
    .dsh-selection-divider{width:1px;height:18px;margin:0 2px;background:var(--dsh-line,rgba(255,255,255,.14))}
    .dsh-selection-more{display:flex}
    .dsh-selection-menu{position:absolute;top:calc(100% + 7px);right:-1px;box-sizing:border-box;width:min(274px,100%);max-height:var(--menu-space,50vh);overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:2px;padding:6px;border:1px solid var(--dsh-line,rgba(255,255,255,.14));border-radius:12px;background:var(--dsh-surface,#191e28);box-shadow:0 10px 32px rgba(15,23,42,.16),0 2px 8px rgba(15,23,42,.10);z-index:90}
    .dsh-selection-toolbar[data-above] .dsh-selection-menu{top:auto;bottom:calc(100% + 7px)}
    .dsh-selection-menu>*{flex:none}
    .dsh-selection-menu .dsh-selection-action{white-space:nowrap;width:100%;text-align:left}
    .dsh-selection-menu .dsh-selection-adobe{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:5px 0;margin:2px 0;border-block:1px solid var(--dsh-line,rgba(255,255,255,.14))}
    .dsh-selection-adobe .dsh-selection-action{text-align:center}
    .dsh-selection-toolbar button:focus-visible{outline:2px solid #4285ff;outline-offset:1px}
    .dsh-selection-toolbar .dsh-more-toggle[aria-expanded=true]{background:var(--dsh-hover,rgba(255,255,255,.10))}
    @media(max-width:380px){.dsh-selection-toolbar{gap:2px;padding:3px}.dsh-selection-toolbar>.dsh-selection-action,.dsh-selection-more>.dsh-more-toggle{padding:0 5px;font-size:11px}}
    /* 画布图片颜色标记：更多菜单内的七色调色板与画布角标圆点 */
.dsh-tag-palette{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:5px 3px 7px;border-bottom:1px solid var(--dsh-line,rgba(255,255,255,.09));margin-bottom:3px;white-space:nowrap;flex-wrap:wrap}
.dsh-tag-palette>span{flex:none}
.dsh-selection-menu .dsh-tag-palette .dsh-selection-action{width:auto;min-width:0;padding:0 4px;flex:none}
.dsh-tag-dot-btn{width:19px;height:19px;flex:none;padding:0;border:2px solid rgba(255,255,255,.34);border-radius:50%;cursor:pointer;transition:transform .12s ease}
.dsh-tag-dot-btn:hover{transform:scale(1.18)}
.dsh-image-tag-dot{display:inline-block;max-width:14px;max-height:14px;box-sizing:border-box;width:8px;height:8px;margin-right:5px;border-radius:50%;border:1.5px solid rgba(255,255,255,.65);vertical-align:baseline;flex:none}
.dsh-image-tag-corner{position:absolute;z-index:70;width:13px;height:13px;border:2px solid rgba(255,255,255,.7);border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.4);pointer-events:none}
.dsh-selection-action{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:5px;z-index:1;height:31px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--dsh-fg,#e2e8f0);font:600 12px/30px ui-rounded,"SF Pro Rounded",sans-serif;cursor:pointer;transition:background .12s ease,color .12s ease,transform .12s ease}
    .dsh-selection-action:hover{background:var(--dsh-hover,rgba(255,255,255,.1));color:var(--dsh-fg,#fff)}
    .dsh-selection-action:active{transform:translateY(1px)}
    .dsh-selection-action.dsh-material-drag-action{cursor:grab}.dsh-selection-action.dsh-material-drag-action:active{cursor:grabbing}
    .dsh-selection-action.dsh-primary{background:#365bd8;color:#fff}.dsh-selection-action.dsh-primary:hover{background:#2e50c1}
    .dsh-selection-action svg{width:16px;height:16px;flex:none}
    .dsh-selection-menu>.dsh-selection-action{justify-content:flex-start;gap:9px}
    .dsh-selection-action .dsh-adobe-icon{border-radius:5px;font:700 12px/19px -apple-system,sans-serif;display:inline-block;width:19px;text-align:center;background:#082340;color:#66c2ff}
    .dsh-selection-action .dsh-adobe-icon.ai{background:#422308;color:#ffae50}
    .dsh-selection-toolbar>.dsh-selection-action.dsh-photoshop,.dsh-selection-toolbar>.dsh-selection-action.dsh-illustrator{padding-inline:5px}
    .dsh-selection-menu .dsh-selection-adobe button{justify-content:flex-start}
    @media(max-width:645px){
      .dsh-selection-toolbar>.dsh-selection-action,.dsh-selection-more>.dsh-selection-action{padding-inline:6px;gap:4px}
      .dsh-selection-toolbar>.dsh-selection-action.dsh-illustrator .dsh-action-label,.dsh-selection-toolbar>.dsh-selection-action.dsh-photoshop .dsh-action-label{display:none}
    }
    .dsh-selection-action.dsh-danger{color:light-dark(#b62b38,#fda4af)}.dsh-selection-action.dsh-danger:hover{background:rgba(239,68,68,.12)}
    .dsh-selection-action.dsh-batch{color:light-dark(#274ec8,#c3d3ff);background:light-dark(#eaf0ff,#25375d);font-weight:650}
    .dsh-selection-action.dsh-batch:hover{color:#fff;background:#365bd8}
    .dsh-selection-toolbar>.dsh-selection-action.dsh-batch .dsh-action-label{display:inline}
    .dsh-selection-toolbar>.dsh-selection-action,.dsh-selection-more>.dsh-more-toggle{border-radius:15px}
    @media(max-width:710px){.dsh-selection-toolbar>.dsh-selection-action.dsh-photoshop .dsh-action-label,.dsh-selection-toolbar>.dsh-selection-action.dsh-illustrator .dsh-action-label{display:none}}
    .dsh-selection-menu{width:min(264px,calc(100vw - 18px));right:var(--menu-inset,-1px);padding:7px;gap:2px}
    .dsh-selection-menu .dsh-selection-action{min-height:33px;border-radius:8px;font-size:13px}
    .dsh-selection-menu .dsh-danger{border-top:1px solid var(--dsh-line);margin-top:4px}
    .dsh-selection-menu .dsh-batch{color:inherit;background:transparent;font-weight:500}
    .dsh-selection-menu .dsh-batch:hover{background:var(--dsh-hover)}
    .dsh-selection-toolbar>.dsh-selection-action,.dsh-selection-more>.dsh-more-toggle{height:33px;font-size:12px;min-width:32px}
    .dsh-selection-toolbar>.dsh-selection-action.dsh-photoshop,.dsh-selection-toolbar>.dsh-selection-action.dsh-illustrator{padding-inline:5px}
    .dsh-selection-toolbar>.dsh-selection-action.dsh-photoshop .dsh-action-label,.dsh-selection-toolbar>.dsh-selection-action.dsh-illustrator .dsh-action-label{display:none}
    @media(max-width:449px){
      .dsh-selection-toolbar{gap:2px;padding:3px}
      .dsh-selection-toolbar>.dsh-selection-action,.dsh-selection-more>.dsh-selection-action{padding-inline:7px;height:32px}
      .dsh-selection-toolbar>.dsh-selection-action svg,.dsh-selection-more>.dsh-more-toggle svg,.dsh-selection-toolbar>.dsh-selection-divider{display:none}
      .dsh-selection-toolbar>.dsh-selection-action .dsh-action-label,.dsh-selection-more>.dsh-more-toggle .dsh-action-label{display:inline}
    }
    .dsh-blank-guide{box-sizing:border-box;position:absolute;z-index:3;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,calc(100% - 32px));background:color-mix(in srgb,var(--dsh-surface,#fff) 96%,transparent);
      pointer-events:none;padding:26px 14px;text-align:center;border:1.5px dashed color-mix(in srgb,var(--dsh-fg-muted,#576780) 42%,transparent);border-radius:18px;color:var(--dsh-fg,#222936);font:13px/1.65 "PingFang SC","Microsoft YaHei",sans-serif}
    .dsh-blank-guide strong{font-size:17px;display:block;font-weight:630;margin:8px 0 3px}
    .dsh-blank-guide p{color:var(--dsh-fg-muted,#586479);margin:0 0 17px;line-height:1.65}
    .dsh-blank-guide>svg{color:light-dark(#3758d4,#a4b8ff);background:light-dark(#ebf0ff,#333f65);padding:10px;border-radius:13px;box-sizing:content-box}
    .dsh-blank-guide button{pointer-events:auto;cursor:pointer;border:1px solid var(--dsh-line,#d6dce8);border-radius:9px;background:transparent;color:inherit;height:37px;font:550 13px/1 "PingFang SC","Microsoft YaHei",sans-serif;padding:0 14px}
    .dsh-blank-guide button:hover{background:var(--dsh-hover,#edf0f6)}
    .dsh-blank-guide button:first-of-type{background:#365bd8;border-color:#365bd8;color:white;margin-right:8px}
    .dsh-blank-guide button:first-of-type:hover{background:#2b48b8}
    .dsh-blank-guide button:last-child{position:absolute;right:7px;top:7px;height:30px;width:30px;border:none;font:18px Arial;padding:0;color:var(--dsh-fg-muted,#586479)}
    .dsh-blank-guide button:focus-visible{outline:2px solid light-dark(#3958d7,#a4b8ff);outline-offset:2px}
    @media(max-width:335px){.dsh-blank-guide{padding:21px 7px;width:calc(100% - 22px)}.dsh-blank-guide p{font-size:12px}.dsh-blank-guide button{padding:0 10px}}
    @media(max-height:420px){.dsh-blank-guide{padding-block:11px}.dsh-blank-guide>svg{display:none}}
    @media(max-height:286px){.dsh-blank-guide{display:none}}
    .dsh-name-layer .dsh-image-tag-corner.dsh-format-badge{width:auto;height:17px;line-height:17px;font-size:10px;letter-spacing:.3px;font-weight:700;padding:0 5px;border:0;border-radius:4px;box-shadow:0 1px 4px #0b1d371a;background:light-dark(#fff,#242936);color:light-dark(#254996,#b1ccff)}
    .dsh-automation-card{z-index:74;--tone:light-dark(#365bd8,#a2baff);pointer-events:none;position:absolute;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px 6px;box-sizing:border-box;padding:7px 9px 8px;overflow:hidden;border:1px solid var(--dsh-line,#d5ddeb);border-radius:9px;box-shadow:0 3px 13px #14295214,0 1px 2px #14295208;background:var(--dsh-surface,#fff);color:var(--dsh-fg,#24324d);font:550 11px/16px -apple-system,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums;user-select:none}
    .dsh-automation-card[data-tone="error"]{--tone:light-dark(#ba2d3f,#ff99a6)}
    .dsh-automation-card[data-tone="review"]{--tone:light-dark(#985300,#ffc56a)}
    .dsh-automation-card[data-tone="success"]{--tone:light-dark(#087b5b,#71dfbd)}
    .dsh-automation-card[data-tone="quiet"]{--tone:light-dark(#65728a,#adbbd5)}
    .dsh-automation-card strong,.dsh-automation-card small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .dsh-automation-card strong{font-weight:600}
    .dsh-automation-card b{color:var(--tone);font-size:11px;white-space:nowrap}
    .dsh-automation-card small{grid-column:1/-1;opacity:.75;font-size:10.5px;line-height:14px;font-weight:450}
    .dsh-automation-card i{position:absolute;bottom:0;left:0;height:3px;background:var(--tone);transition:width .22s ease}
    .dsh-automation-card i.is-busy{animation:dshSweep 1.4s ease-in-out infinite}
    @media(prefers-reduced-motion:reduce){.dsh-automation-card i{transition:none}.dsh-automation-card i.is-busy{animation:none}}
    @keyframes dsh-toolbar-in{from{opacity:0}to{opacity:1}}
    @media(prefers-reduced-motion:reduce){.dsh-selection-toolbar{animation:none}}
    .dsh-image-editor{--ink:var(--dsh-fg,light-dark(#20283a,#edf1fa));--muted:light-dark(#606b7d,#aeb8c9);--line:var(--dsh-line,light-dark(#e1e5eb,#353b46));--soft:light-dark(#f3f5f8,#252a34);--accent:#365bd8;--active:light-dark(#e8edff,#243566);--active-ink:light-dark(#2c50c7,#bdcaff);position:fixed;inset:0;z-index:220;background:var(--dsh-surface,light-dark(#fff,#191d24));color:var(--ink);font:500 12px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;pointer-events:auto;user-select:none}
    .dsh-image-editor *{box-sizing:border-box}
    .dsh-image-editor-panel{height:100%;display:grid;grid-template-rows:auto auto minmax(68px,1fr) auto auto;grid-template-columns:minmax(0,1fr);overflow:auto;overscroll-behavior:contain}
    .dsh-image-editor-head,.dsh-mask-toolbar,.dsh-image-editor-status,.dsh-image-editor-actions,.dsh-mask-tools,.dsh-image-editor-zoom,.dsh-brush-label{display:flex;align-items:center;gap:4px;min-width:0}
    .dsh-image-editor-head,.dsh-mask-toolbar,.dsh-image-editor-status,.dsh-image-editor-foot{padding:8px 14px}
    .dsh-image-editor-head,.dsh-mask-toolbar{border-bottom:1px solid var(--line);gap:10px}
    .dsh-image-editor-title{font-weight:650;font-size:14px;flex:none}
    .dsh-image-editor-sub,.dsh-image-editor-hint{flex:1;min-width:0;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .dsh-image-editor button{display:inline-flex;align-items:center;justify-content:center;flex:none;gap:5px;height:30px;min-width:30px;border:0;border-radius:7px;padding:0 7px;background:transparent;font:inherit;color:inherit;cursor:pointer;white-space:nowrap}
    .dsh-image-editor button:hover:not(:disabled){background:var(--soft)}
    .dsh-image-editor button:disabled{opacity:.38;cursor:default}
    .dsh-image-editor :is(button,input):focus-visible{outline:2px solid var(--accent);outline-offset:1px}
    .dsh-image-editor .dsh-mask-tool.is-active,.dsh-image-editor .dsh-mask-tool.is-active:hover:not(:disabled){color:var(--active-ink);background:var(--active);font-weight:650}
    .dsh-mask-toolbar{justify-content:space-between;flex-wrap:wrap}
    .dsh-brush-label{flex:1;max-width:195px;gap:7px;white-space:nowrap;color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
    .dsh-brush-label input{width:0;min-width:48px;flex:1;accent-color:var(--accent);cursor:pointer;margin:0}
    .dsh-brush-label output{width:40px;text-align:right}
    .dsh-image-editor-stage{position:relative;min-height:0;display:grid;place-items:center;overflow:hidden;background:light-dark(#eef1f5,#101319);touch-action:none;outline:0;cursor:grab}
    .dsh-image-editor-media{position:relative;flex:none;transform-origin:center;line-height:0;box-shadow:0 1px 2px #131a2b16,0 6px 22px #121c3021;background:repeating-conic-gradient(#828d9f1a 0 25%,transparent 0 50%) 0/16px 16px}
    .dsh-image-editor-image,.dsh-image-editor-mask,.dsh-image-editor-preview{position:absolute;inset:0;width:100%;height:100%;user-select:none;-webkit-user-drag:none}
    .dsh-image-editor-mask{opacity:.53;cursor:none;touch-action:none}
    .dsh-image-editor-mask.dsh-select-cursor{cursor:crosshair}
    .dsh-image-editor-preview{pointer-events:none;fill:#ff315d85;stroke:#ff315d}
    .dsh-image-editor-stage:is(.is-pan,.is-pan-tool) .dsh-image-editor-mask{cursor:grab}
    .dsh-image-editor-stage.is-drag,.dsh-image-editor-stage.is-drag .dsh-image-editor-mask{cursor:grabbing}
    .dsh-mask-cursor{position:absolute;top:0;left:0;display:none;border:1.5px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #000b,inset 0 0 0 1px #0006;pointer-events:none}
    .dsh-image-editor-status{gap:10px;padding-block:4px;color:var(--muted);border-block:1px solid var(--line);font-size:11px}
    .dsh-image-editor-zoom{margin-left:auto;gap:0;font-size:12px;font-variant-numeric:tabular-nums}
    .dsh-image-editor-zoom button{height:27px;min-width:27px;padding:0 5px}
    .dsh-image-editor-zoom span{min-width:42px;text-align:center}
    .dsh-image-editor-foot{padding-block:12px;display:grid;gap:8px}
    .dsh-image-editor-input{width:100%;height:64px;min-height:42px;max-height:25vh;resize:vertical;padding:9px 11px;border:1px solid var(--line);border-radius:10px;background:var(--soft);font:inherit;font-size:13px;color:var(--ink);outline:none;user-select:text}
    .dsh-image-editor-input:focus{border-color:var(--accent);box-shadow:0 0 0 2px #365bd817}
    .dsh-image-editor-input::placeholder{color:var(--muted)}
    .dsh-image-editor-actions{gap:12px}
    .dsh-image-editor-note{flex:1;min-width:0;color:var(--muted);font-size:12px;max-height:58px;overflow:auto;overflow-wrap:anywhere;user-select:text}
    .dsh-image-editor-note.dsh-error{color:light-dark(#b42336,#ff9aae)}
    .dsh-image-editor button.dsh-image-editor-send{height:34px;padding:0 14px;background:var(--accent);font-weight:600;color:white}
    .dsh-image-editor button.dsh-image-editor-send:hover:not(:disabled){background:#284bc6}
    .dsh-image-editor-busy{position:absolute;inset:0;display:grid;place-items:center;background:#0b102078;color:white}
    @media(max-width:510px){.dsh-image-editor-head,.dsh-mask-toolbar,.dsh-image-editor-status,.dsh-image-editor-foot{padding-inline:9px}.dsh-mask-tools{gap:1px}.dsh-mask-tool span,.dsh-image-editor-hint{display:none}.dsh-brush-label{max-width:160px}.dsh-image-editor-head{gap:4px}.dsh-image-editor .dsh-mask-tool{width:33px}.dsh-brush-label>span{display:none}}
    @media(max-height:510px){.dsh-image-editor-head,.dsh-mask-toolbar,.dsh-image-editor-status,.dsh-image-editor-foot{padding-block:4px}.dsh-image-editor-input{height:42px;padding-block:4px}.dsh-image-editor-foot{gap:4px}}
    .excalidraw [data-testid="toolbar-image"],#ex-root [data-testid="toolbar-image"],.excalidraw [aria-label="插入图像"],.excalidraw [aria-label="Insert image"],.excalidraw [title^="插入图像"]{display:none!important}
    .excalidraw .dsh-hidden-social-links{display:none!important}
    /* Excalidraw 暗色主题会把画布先反相绘制，再用 invert(.93) 还原。
       .93 会把黑位抬高约 7% 并压缩对比度，导致同一张图比聊天预览发白。
       仅在暗色主题下把还原系数校正为 1，不改图片字节、元素透明度或浅色主题。 */
    .excalidraw.theme--dark canvas.excalidraw__canvas{filter:invert(1) hue-rotate(180deg)!important}
    /* 设置菜单需要位于画布文件名标签和选中工具条之上；打开菜单时暂时收起标签，关闭后自动恢复。 */
    .dsh-excalidraw-menu-open .dsh-name-layer{display:none!important}
    .dsh-tip{display:none!important}

html,body,#ex-root,#ex-root>div,.excalidraw,.excalidraw-container{margin:0;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--dsh-bg,#f7f8fa)}.dsh-tip{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.65);color:#fff;font-size:12px;padding:6px 12px;border-radius:8px;pointer-events:none;z-index:5;max-width:80%;text-align:center}.dsh-err{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff3f3;border:1px solid #ecc;color:#a22;font-size:13px;padding:16px 20px;border-radius:10px;max-width:80%;white-space:pre-wrap}@media(prefers-color-scheme:dark){html,body,#ex-root,#ex-root>div,.excalidraw,.excalidraw-container{background:var(--dsh-bg,#15171c)}.dsh-err{background:#2a171b;border-color:#7f1d1d;color:#fecaca}}
/* 隐藏 Excalidraw 内置素材库入口（默认侧栏触发按钮），改用插件自有素材库 */
.excalidraw .default-sidebar-trigger{display:none!important}
.excalidraw .layer-ui__wrapper__footer-left .sidebar-trigger{display:none!important}
</style></head><body><div id="ex-root"></div><div class="dsh-tip">拖拽=移动 · 滚轮=缩放 · 图片可移动/缩放</div><script crossorigin src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js"></script><script crossorigin src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js"></script><script src="https://cdn.jsdelivr.net/npm/@excalidraw/excalidraw@0.17.6/dist/excalidraw.production.min.js"></script><script>(function(){var lastRuntimeError="";var post=function(m){try{window.parent.postMessage(m,"*")}catch(e){}};window.addEventListener("error",function(ev){lastRuntimeError="画布运行错误: "+String(ev&&ev.message||ev&&ev.error||"未知错误");post({type:"error",message:lastRuntimeError})});window.addEventListener("unhandledrejection",function(ev){lastRuntimeError="画布异步错误: "+String(ev&&ev.reason&&ev.reason.message||"未知错误");post({type:"error",message:lastRuntimeError})});var root=window.ReactDOM.createRoot(document.getElementById("ex-root"));var api=null,ready=false,insertChain=Promise.resolve(),requestSceneLoad=null,hydrating=false,expectedElements=0;
  // Excalidraw paints its own opaque backdrop unless the scene is transparent.
  // Keep the workbench paper on the DOM container, outside the dark-mode filters,
  // bitmap and PNG export path. The parent owns theme changes (including system).
  var systemDark=!!(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  var canvasDefaultBackground="transparent",savedPaper="#ffffff";
  var empty={viewBackgroundColor:canvasDefaultBackground,theme:systemDark?"dark":"light"};
  function updateCanvasDots(scene,state){
    var board=scene.querySelector(".excalidraw-container");
    if(!board)return;
    var z=state&&state.zoom&&state.zoom.value;
    if(!(z>0&&isFinite(z)))z=1;
    var spacing=22*z;
    // At overview zoom, keep a power-of-two subset instead of a solid haze.
    while(spacing<7)spacing*=2;
    var size=spacing+"px "+spacing+"px";
    var position=(Number(state&&state.scrollX)||0)*z+"px "+(Number(state&&state.scrollY)||0)*z+"px";
    if(board.style.backgroundSize!==size)board.style.backgroundSize=size;
    if(board.style.backgroundPosition!==position)board.style.backgroundPosition=position;
    board.classList.toggle("dsh-snap-grid",!!(state&&state.gridSize));
  }
  function snapshotAppState(st){
    var next=Object.assign({},st||empty);
    // A screen-only transparent background must not overwrite project paper.
    if(next.viewBackgroundColor===canvasDefaultBackground)next.viewBackgroundColor=savedPaper;
    return next;
  }
  function fileObject(fl){var f={};if(fl&&typeof fl.forEach==="function"){fl.forEach(function(v,k){f[k]=v})}else if(fl&&typeof fl==="object"){Object.keys(fl).forEach(function(k){f[k]=fl[k]})}return f}function serialize(el,st,fl){var elements=el||[],used={};elements.forEach(function(item){if(item&&item.type==="image"&&!item.isDeleted&&item.fileId)used[item.fileId]=true;});var f={},src=fileObject(fl);Object.keys(src).forEach(function(k){if(!used[k])return;var v=src[k];if(v&&v.dataURL)f[k]={id:v.id||k,dataURL:v.dataURL,mimeType:v.mimeType,created:v.created||Date.now(),lastRetrieved:v.lastRetrieved};});return {elements:elements,appState:snapshotAppState(st),files:f}};// Keep the emitter outside Main: overlay label updates re-render Main during a drag.
  // Recreating its timer or file cache on each render would resend every image.

  var canvasChangeTimer=0,pendingCanvasChange=null,sentCanvasFiles={},automationChangeStamp="";
  function cancelCanvasChange(){
    if(canvasChangeTimer)clearTimeout(canvasChangeTimer);
    canvasChangeTimer=0;pendingCanvasChange=null;
  }
  function resetSentCanvasFiles(files){
    sentCanvasFiles={};
    Object.keys(files||{}).forEach(function(id){var f=files[id];if(f&&f.dataURL)sentCanvasFiles[id]={dataURL:f.dataURL,mimeType:f.mimeType};});
  }
  function flushCanvasChange(){
    if(canvasChangeTimer)clearTimeout(canvasChangeTimer);
    canvasChangeTimer=0;
    var change=pendingCanvasChange;pendingCanvasChange=null;
    if(!change||hydrating||change.token!==(window.__dshSceneToken||""))return;
    var snapshot=serialize(change.elements,change.appState,api&&api.getFiles?api.getFiles():change.files);
    post({type:"changed",snapshot:canvasFileDelta(snapshot,sentCanvasFiles,true),token:change.token});
  }
  // An explicit snapshot is a read barrier, not an acknowledgment. Only
  // ordered edits (changed and immediate deletion) advance the file baseline.
  function canvasFileDelta(snapshot,baseline,advance){
    var ids=Object.keys(snapshot.files),delta={},nextSent={};
    ids.forEach(function(id){
      var file=snapshot.files[id],previous=baseline[id];
      // Compare content, not just length: same-sized replacements must reach the parent.
      if(!previous||previous.dataURL!==file.dataURL||previous.mimeType!==file.mimeType)delta[id]=file;
      if(advance)nextSent[id]={dataURL:file.dataURL,mimeType:file.mimeType};
    });
    snapshot.usedFileIds=ids;snapshot.files=delta;
    if(advance)sentCanvasFiles=nextSent;
    return snapshot;
  }
  function scheduleCanvasChange(elements,appState,files){
    if(hydrating){cancelCanvasChange();return;}
    if(automationChangeStamp){var expected=automationChangeStamp;automationChangeStamp="";if(JSON.stringify((elements||[]).map(function(item){return[item.id,item.version,item.versionNonce];}))===expected){cancelCanvasChange();return;}}
    pendingCanvasChange={elements:elements,appState:appState,files:files,token:window.__dshSceneToken||""};
    // At most one lightweight scene update per 160ms; always keep the final position.
    if(!canvasChangeTimer)canvasChangeTimer=setTimeout(flushCanvasChange,160);
  }
  window.__dshSentFilesReset=resetSentCanvasFiles;
  window.__dshCancelPendingChanged=cancelCanvasChange;
  var useState=window.React.useState,useEffect=window.React.useEffect,useLayoutEffect=window.React.useLayoutEffect||useEffect;
  var updateImageEditorState=null;
  // 模块级桥接：Main 挂载后回填。add-image 的捕获阶段监听器在 Main 之外，
  // 之前这个变量被 var 声明在 Main 内部，导致外面永远拿到 undefined，
  // 「加入画布后自动打开编辑器」（图层编辑）从来没生效过。
  var openImageEditorById=null;
  var ExcalidrawView=window.ExcalidrawLib.Excalidraw;
  window.ExcalidrawLib.Excalidraw=function(props){var input=props||{},options=input.UIOptions||{},tools=options.tools||{};return window.React.createElement(ExcalidrawView,Object.assign({},input,{UIOptions:Object.assign({},options,{tools:Object.assign({},tools,{image:false})})}));};
  function baseName2(path){var text=String(path||""),at=-1;for(var i=text.length-1;i>=0;i-=1){var code=text.charCodeAt(i);if(code===47||code===92){at=i;break;}}return at<0?text:text.slice(at+1);}
  function pathComparable2(value){var text=String(value||"").split("\\\\").join("/");while(text.indexOf("//")>=0)text=text.split("//").join("/");while(text.length>1&&text.endsWith("/"))text=text.slice(0,-1);return text;}
  function pathWithin2(parent,child){var base=pathComparable2(parent),target=pathComparable2(child);if(!base||!target)return false;var insensitive=/^[A-Za-z]:/.test(base)||/^[A-Za-z]:/.test(target),left=insensitive?base.toLowerCase():base,right=insensitive?target.toLowerCase():target;return right===left||right.indexOf(left+"/")===0;}
  function cleanImageName(value,dataURL,forcedExt){var raw=Array.from(baseName2(value)).map(function(ch){var code=ch.charCodeAt(0);return code<32||[34,42,47,58,60,62,63,92,124].indexOf(code)>=0?"-":ch;}).join("").trim().slice(0,120);var mime=(String(dataURL||"").match(/^data:([^;]+)/i)||[])[1]||"image/png";var fallback=forcedExt||(mime==="image/jpeg"?"jpg":((mime.split("/")[1]||"png").replace("svg+xml","svg")));var dot=raw.lastIndexOf("."),base=(dot>0?raw.slice(0,dot):raw).replace(/[. ]+$/g,"").trim()||"画布图片";return base+"."+fallback;}
  function uniqueImageName(value,dataURL,exceptId,forcedExt){var wanted=cleanImageName(value,dataURL,forcedExt),dot=wanted.lastIndexOf("."),base=dot>0?wanted.slice(0,dot):wanted,ext=dot>0?wanted.slice(dot):"";var used={};(api&&api.getSceneElements?api.getSceneElements():[]).forEach(function(item){if(item&&item.type==="image"&&!item.isDeleted&&item.id!==exceptId){var n=item.customData&&item.customData.dshFileName;if(n)used[String(n).toLowerCase()]=true;}});var out=wanted,index=2;while(used[out.toLowerCase()])out=base+"-"+(index++)+ext;return out;}
  // 元素真正进入场景后再打开编辑器：updateScene 之后 getSceneElements 可能还看不到它，
  // 固定 160ms 定时器不可靠（旧实现就是这么写的，而且因为作用域问题连执行机会都没有）。
  function openEditorWhenReady(id,mode){
    var tries=0;
    var timer=setInterval(function(){
      tries+=1;
      var scene=(api&&typeof api.getSceneElements==="function")?(api.getSceneElements()||[]):[];
      var present=scene.some(function(item){return item&&item.id===id&&!item.isDeleted;});
      if(typeof openImageEditorById==="function"&&present){clearInterval(timer);openImageEditorById(mode,id);return;}
      if(tries>25)clearInterval(timer);
    },120);
  }

function imageInView(item,state){
  var z=state.zoom&&state.zoom.value||1,x=(item.x+state.scrollX)*z,y=(item.y+state.scrollY)*z;
  return x>=12&&y>=62&&x+item.width*z<=state.width-12&&y+item.height*z<=state.height-(state.width<=581?114:76);
}
var importGrid=null;
function importOrigin(state,baseX,baseY,width,height){
  var zoom=state.zoom&&state.zoom.value||1;
  var scene=api.getSceneElements().filter(function(el){return !el.isDeleted;}).map(function(el){
    var cos=Math.abs(Math.cos(el.angle||0)),sin=Math.abs(Math.sin(el.angle||0));
    var dx=(cos*el.width+sin*el.height)/2,dy=(sin*el.width+cos*el.height)/2;
    var cx=el.x+el.width/2,cy=el.y+el.height/2;
    return {left:cx-dx,top:cy-dy,right:cx+dx,bottom:cy+dy};
  });
  var right=-state.scrollX+(state.width-18)/zoom, bottom=-state.scrollY+(state.height-82)/zoom;
  var left=baseX,top=baseY;
  if(!scene.length&&Number.isFinite(state.width)&&Number.isFinite(state.height)){
    left=-state.scrollX+Math.max(16/zoom,(state.width/zoom-width)/2);
    top=-state.scrollY+Math.max(90/zoom,(state.height/zoom-height)/2);
  }
  if(left+width>right)left=-state.scrollX+Math.max(16/zoom,(state.width/zoom-width)/2);
  var free=function(x,y){return !scene.some(function(b){
    return x+width+24>b.left&&x<b.right+24&&y+height+40>b.top&&y<b.bottom+40;
  });};
  if(free(left,top))return {x:left,y:top};
  // Bound the search at extreme zoom levels. Existing documents may have thousands of objects.
  for(var row=0;row<12&&top+height+row*320<=bottom;row++){
    for(var col=0;col<12&&left+width+col*300<=right;col++){
      if(free(left+col*300,top+row*320))return {x:left+col*300,y:top+row*320};
    }
  }
  var edge=left;
  scene.filter(function(b){return b.bottom+40>top&&b.top<top+height+40;})
    .sort(function(a,b){return a.left-b.left;}).forEach(function(b){
      if(edge+width+24>b.left&&edge<b.right+24)edge=b.right+60;
    });
  return {x:edge,y:top};
}
function addImageDataURL(dataURL,dm,meta,resultSource){if(!api)throw new Error("画布尚未就绪");if(typeof api.addFiles!=="function")throw new Error("当前 Excalidraw 不支持 addFiles");var now=Date.now();var token=now.toString(36)+"_"+Math.random().toString(36).slice(2,10);var fileId="f_"+token;var ratio=(dm&&dm.w&&dm.h&&dm.h>0)?dm.w/dm.h:1.6;var maxW=240,maxH=240,w,h;if(ratio>=1){w=maxW;h=Math.max(1,Math.round(maxW/ratio));}else{h=maxH;w=Math.max(1,Math.round(maxH*ratio));}var mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/png";var appState=api.getAppState()||empty;var zoom=appState.zoom&&appState.zoom.value?appState.zoom.value:1;var baseX=(-Number(appState.scrollX||0))+80/zoom,baseY=(-Number(appState.scrollY||0))+90/zoom;var total=Number(meta&&meta.batchTotal||1),index=Number(meta&&meta.batchIndex);if(!(index>=0)){index=0;total=1;}
  var columns=total>1?Number(meta.batchColumns||Math.min(5,Math.ceil(Math.sqrt(total*1.35)))):1;
  var hasDrop=meta&&Number.isFinite(meta.dropClientX)&&Number.isFinite(meta.dropClientY);
  var hasPos=meta&&meta.atX!=null&&meta.atY!=null&&Number.isFinite(Number(meta.atX))&&Number.isFinite(Number(meta.atY));
  var x,y;
  if(resultSource){
    var factor=Math.max(1,Math.abs(resultSource.width),Math.abs(resultSource.height))/240;
    w=Math.max(1,w*factor);h=Math.max(1,h*factor);
    var slot=automationResultPosition(resultSource,w,h,api.getSceneElements());
    x=slot.x;y=slot.y;hasPos=true;
  }else if(hasPos){x=Number(meta.atX);y=Number(meta.atY);}
  else if(!hasDrop&&meta&&meta.customData&&meta.customData.dshChatGen===true){
    // Reopening during generation loses the pending slot. Continue the same row.
    var recovered=chatPlaceholderAnchor(0);
    x=recovered.x;y=recovered.y;
  }
  else if(hasDrop){
    x=(meta.dropClientX-Number(appState.offsetLeft||0))/zoom-Number(appState.scrollX||0)-w/2;
    y=(meta.dropClientY-Number(appState.offsetTop||0))/zoom-Number(appState.scrollY||0)-h/2;
  }else{
    if(index===0||!importGrid||importGrid.token!==window.__dshSceneToken||importGrid.total!==total){
      importGrid=importOrigin(appState,baseX,baseY,(columns-1)*300+(total>1?maxW:w),(Math.ceil(total/columns)-1)*320+(total>1?maxH:h));
      importGrid.token=window.__dshSceneToken;importGrid.total=total;
    }
    x=importGrid.x+index%columns*300+(total>1?(maxW-w)/2:0);
    y=importGrid.y+Math.floor(index/columns)*320;
  }
  var sourceExt=meta&&["psd","svg","pdf","ai"].indexOf(meta.kind)>=0?meta.kind:"";var fileName=uniqueImageName(meta&&meta.name,dataURL,null,sourceExt);var el=Object.assign({type:"image",id:"e_"+token,fileId:fileId,x:x,y:y,width:w,height:h,angle:0,strokeColor:"transparent",backgroundColor:"transparent",fillStyle:"solid",strokeWidth:1,strokeStyle:"solid",roughness:0,opacity:100,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:Math.floor(Math.random()*1e9),isDeleted:false,groupIds:[],frameId:null,boundElements:null,updated:now,link:null,locked:false,customData:Object.assign({dshFileName:fileName,dshSourcePath:String(meta&&meta.path||""),dshSourceMtime:Number(meta&&meta.mtime||0),dshSourceSize:Number(meta&&meta.size||0),dshSourceKind:String(meta&&meta.kind||"image"),dshManaged:!(meta&&meta.managed===false)},(meta&&meta.customData&&typeof meta.customData==="object")?meta.customData:null),roundness:null,status:"saved",scale:[1,1]});api.addFiles([{id:fileId,dataURL:dataURL,mimeType:mime,created:now,lastRetrieved:now}]);var nextScene={elements:(api.getSceneElements()||[]).concat([el])};
  // Carry the original inbound filename across SVG renames. A derivative is not a new inbound item.
  if(sourceExt==="svg" && resultSource && resultSource.customData && resultSource.customData.dshBridge){
    var original=resultSource.customData, bridge=original.dshBridge;
    el.customData.dshBridge=Object.assign({},bridge,{file:bridge.file||original.dshFileName,derived:true});
  }
  if(resultSource)nextScene.commitToHistory=true;else nextScene.appState=Object.assign({},appState);
  api.updateScene(nextScene);
  if(resultSource)return el;
  if(meta&&meta.importBatch)return el;
  if(!hasDrop&&!hasPos&&index===total-1){
    var batchToken=window.__dshSceneToken;
    setTimeout(function(){
      if(!api||hydrating||batchToken!==window.__dshSceneToken||typeof api.scrollToContent!=="function")return;
      var scene=api.getSceneElements()||[],end=scene.findIndex(function(item){return item.id===el.id;});
      if(end<0)return;
      var batch=scene.slice(Math.max(0,end+1-total),end+1),view=api.getAppState();
      if(batch.every(function(item){return imageInView(item,view);}))return;
      api.scrollToContent(batch,{fitToContent:total>1,animate:!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches),duration:185});
    },80);
  }
  if(index===total-1&&!(meta&&meta.customData&&meta.customData.dshVideoRequest))post({type:"added",name:total>1?total+" 张图片":fileName});
  if(meta&&meta.openEditor===true){openEditorWhenReady(el.id,String(meta.editorMode||"edit"));}}

// Agent results use the normal image constructor without modifying selection or viewport.
function automationBounds(el){
  var w=Number(el.width)||0,h=Number(el.height)||0,cx=(Number(el.x)||0)+w/2,cy=(Number(el.y)||0)+h/2;
  var cos=Math.abs(Math.cos(el.angle||0)),sin=Math.abs(Math.sin(el.angle||0));
  var rx=(Math.abs(w)*cos+Math.abs(h)*sin)/2,ry=(Math.abs(w)*sin+Math.abs(h)*cos)/2;
  return {left:cx-rx,right:cx+rx,top:cy-ry,bottom:cy+ry};
}
  // Respect manual zoom. When the scene was framed, keep it framed as the
  // divider or the native composer moves. Otherwise keep the same world centre.
  function resizedViewport(elements,state,oldWidth,oldHeight,width,height){
    var z=state.zoom&&state.zoom.value||1,x=state.scrollX||0,y=state.scrollY||0;
    var left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    elements.forEach(function(el){
      if(el.isDeleted)return;
      var box=automationBounds(el);
      left=Math.min(left,box.left);right=Math.max(right,box.right);
      top=Math.min(top,box.top);bottom=Math.max(bottom,box.bottom);
    });
    if(!isFinite(left)||!width||!height)return null;
    if(isFinite(oldWidth)&&((left+x)*z < -4||(top+y)*z < -4||(right+x)*z>oldWidth+4||(bottom+y)*z>oldHeight+4)){
      return {scrollX:x+(width-oldWidth)/(2*z),scrollY:y+(height-oldHeight)/(2*z)};
    }
    var padTop=width<=412?138:104,padBottom=width<=581?118:78;
    var fit=Math.min(width*.88/Math.max(1,right-left),Math.max(60,height-padTop-padBottom)/Math.max(1,bottom-top));
    var zoom=Math.max(.1,Math.min(1,Math.floor(fit*100)/100));
    return {zoom:{value:zoom},scrollX:width/(2*zoom)-(left+right)/2,scrollY:(height+padTop-padBottom)/(2*zoom)-(top+bottom)/2};
  }
function automationResultPosition(source,w,h,scene){
  var origin=automationBounds(source),x=(origin.left+origin.right-w)/2,y=origin.bottom+82;
  var overlaps=scene.filter(function(el){return el&&!el.isDeleted&&el.id!==source.id;})
    .map(automationBounds).filter(function(b){return b.right+18>x&&b.left<x+w+18&&b.bottom+64>y;})
    .sort(function(a,b){return a.top-b.top;});
  for(var i=0;i<overlaps.length;i++){
    var b=overlaps[i];
    if(y+h+64<=b.top)break;
    y=Math.max(y,b.bottom+64);
  }
  return {x:x,y:y};
}
function automationPathKey(path){
  var key=pathComparable2(path);
  return /^[a-z]:/i.test(key)?key.toLowerCase():key;
}
function automationTarget(d){
  if(!api||hydrating||!d.token||d.token!==window.__dshSceneToken)throw new Error("画布项目已切换或仍在加载");
  var scene=api.getSceneElements(),key=automationPathKey(d.path),source;
  for(var i=0;i<scene.length;i++){
    var el=scene[i];if(!el||el.isDeleted||el.type!=="image")continue;
    var data=el.customData||{};
    if(data.dshAutomationOutputId===d.id||automationPathKey(data.dshSourcePath)===key)return {existing:el};
    if(el.id===d.sourceId)source=el;
  }
  if(!source)throw new Error("找不到批处理原图，结果仍保留在输出目录");
  return {source:source};
}
// Coalesce polling retries while an expensive Adobe preview is decoding. The
// token is part of each key so a new project never inherits a previous promise.
var automationPreviews=new Map();
async function requestAutomationOutput(d){
  var idKey=JSON.stringify([d.token,"id",d.id]);
  var pathKey=JSON.stringify([d.token,"path",automationPathKey(d.path)]);
  var existing=automationPreviews.get(idKey)||automationPreviews.get(pathKey);
  if(existing)return existing;
  var task=appendAutomationOutput(d);
  automationPreviews.set(idKey,task);automationPreviews.set(pathKey,task);
  try{return await task;}
  finally{automationPreviews.delete(idKey);automationPreviews.delete(pathKey);}
}
async function appendAutomationOutput(d){
  if(!d.id||!d.path||!d.sourceId)throw new Error("缺少结果或原图信息");
  var target=automationTarget(d);
  if(target.existing)return target.existing.id;
  if(typeof d.url!=="string"||!(d.url.startsWith("/dsh-canvas/preview?")||d.url.startsWith("/dsh-canvas/image?")))throw new Error("结果预览地址无效");
  var result=await fetch(d.url,{cache:"no-store"});
  if(!result.ok)throw new Error("读取批处理结果失败 (HTTP "+result.status+")");
  var data=await toDataURLBlob(await result.blob()),dm=await dims2(data,true);
  // Re-read after I/O. Another job may already have inserted this path or moved its source.
  target=automationTarget(d);
  if(target.existing)return target.existing.id;
  var ext=/[.](psd|ai|svg|pdf)$/i.exec(d.path),kind=ext?ext[1].toLowerCase():String(d.kind||"image").toLowerCase();
  var element=addImageDataURL(data,dm,{path:d.path,kind:kind,name:d.name||baseName2(d.path),mtime:d.mtime,size:d.size,managed:false,
    customData:{dshAutomationOutputId:d.id,dshAutomationSourceId:d.sourceId}},target.source);
  return element.id;
}
function dims2(d,strict){return new Promise(function(res,rej){var i=new Image();i.onload=function(){res({w:i.naturalWidth,h:i.naturalHeight})};i.onerror=function(){if(strict)rej(new Error("图片预览暂时无法解码"));else res({w:200,h:130})};i.src=d});}
  function aspectCorrectedSize(item,dm){var actual=dm&&dm.w&&dm.h?dm.w/dm.h:0,current=Number(item&&item.width||1)/Math.max(1,Number(item&&item.height||1));if(!actual||Math.abs(current/actual-1)<.01)return null;var edge=Math.max(1,Number(item.width||240),Number(item.height||240));return actual>=1?{width:edge,height:Math.max(1,Math.round(edge/actual))}:{width:Math.max(1,Math.round(edge*actual)),height:edge};}
  // Keep file reads and extra aspect probes bounded on large projects. Do
  // not dispatch any more work after the user has switched to a new board.
  async function runSceneJobs(jobs,token,limit){
    var next=0;
    async function worker(){
      while(token===window.__dshSceneToken&&next<jobs.length)await jobs[next++]();
    }
    await Promise.all(Array.from({length:Math.min(limit,jobs.length)},worker));
  }
  async function repairPsdAspectRatios(){
    if(!api)return 0;
    var token=window.__dshSceneToken,files=fileObject(api.getFiles?api.getFiles():{});
    var targets=new Map(),sizes=new Map(),jobs=[];
    (api.getSceneElements()||[]).forEach(function(item){
      if(!item||item.isDeleted||item.type!=="image"||!item.customData||item.customData.dshSourceKind!=="psd")return;
      var id=item.fileId,file=files[id];
      if(!file||!file.dataURL)return;
      targets.set(item.id,{fileId:id,width:item.width,height:item.height});
      if(sizes.has(id))return;
      sizes.set(id,null);
      jobs.push(async function(){
        try{sizes.set(id,await dims2(file.dataURL,true));}catch(err){/* A broken preview must not resize the original. */}
      });
    });
    if(!jobs.length)return 0;
    await runSceneJobs(jobs,token,3);
    if(!api||token!==window.__dshSceneToken)return 0;
    var count=0,now=Date.now();
    var updated=(api.getSceneElements()||[]).map(function(item){
      var before=item&&targets.get(item.id);
      if(!before||item.isDeleted||item.fileId!==before.fileId||item.width!==before.width||item.height!==before.height)return item;
      var size=aspectCorrectedSize(item,sizes.get(item.fileId));
      if(!size)return item;
      count++;
      return Object.assign({},item,size,{version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});
    });
    if(count){
      api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:false});
      post({type:"aspect-ratio-repaired",count:count});
    }
    return count;
  }
  function toDataURLBlob(b){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(fr.result)};fr.onerror=rej;fr.readAsDataURL(b)});}
  function displayImageName(value){var text=String(value||"");return text.replace(/[.](?:png|jpe?g|webp|gif|avif|bmp|svg|pdf|ai|psd)$/i,"")||text;}
  // Progress is UI state only. The scene, undo history and exported document
  // contain the original images and verified outputs, never these status cards.
  var automationItems=[],syncAutomationCards=null;
  function setAutomationProgress(rows){
    automationItems=Array.isArray(rows)?rows.filter(function(row){return row&&row.id&&row.sourceId;}):[];
    if(syncAutomationCards)syncAutomationCards(api&&api.getSceneElements()||[],api&&api.getAppState()||empty);
  }
  function automationCards(items,elements,state){
    if(!items.length)return [];
    var sources=new Map(),offsets=new Map(),cards=[];
    for(var i=0;i<elements.length;i++){
      var el=elements[i];if(el&&el.type==="image"&&!el.isDeleted)sources.set(el.id,el);
    }
    var z=Number(state.zoom&&state.zoom.value)||1,dx=(Number(state.scrollX)||0)*z+(Number(state.offsetLeft)||0),dy=(Number(state.scrollY)||0)*z+(Number(state.offsetTop)||0);
    var vw=window.innerWidth,vh=window.innerHeight;
    items.forEach(function(row){
      var el=sources.get(row.sourceId);if(!el)return;
      var box=automationBounds(el),bottom=box.bottom*z+dy,top=box.top*z+dy;
      if(bottom<0||top>vh||box.left*z+dx>vw||box.right*z+dx<0)return;
      var label=String(row.label||"批处理"),detail=String(row.detail||""),status=String(row.status||"running");
      var pct=row.percent==null||row.percent===""||!Number.isFinite(Number(row.percent))?null:Math.max(0,Math.min(100,Math.round(Number(row.percent))));
      var tone="active",badge=pct===null?"处理中":pct+"%";
      if(status==="failed"||status==="error"){tone="error";badge="失败";}
      else if(status==="needs_review"||status==="review"||status==="partial"){tone="review";badge="待核对";}
      else if(status==="interrupted"||status==="cancelled"||status==="paused"){tone="quiet";badge=status==="cancelled"?"已取消":"已暂停";}
      else if(status==="completed"||status==="done"){tone="success";badge="已完成";}
      else if(status==="queued"){tone="quiet";badge="排队中";}
      var width=Math.min(246,vw-16,Math.max(112,Math.round((box.right-box.left)*z)));
      var left=Math.max(8,Math.min(vw-width-8,Math.round((box.left+box.right)*z/2+dx-width/2)));
      var compact=width<135||!detail,height=compact?33:50;
      var offset=offsets.get(el.id)||0;
      var below=bottom+10;
      if(state.selectedElementIds&&state.selectedElementIds[el.id]&&top<160&&bottom+56<=vh-78)below+=48;
      var y=below+offset;
      // When rows are close, keep the title of the following image readable.
      var crowded=false;
      if(state.selectedElementIds){
        for(var selectedId in state.selectedElementIds){
          if(!state.selectedElementIds[selectedId]||selectedId===el.id||!sources.has(selectedId))continue;
          var neighbour=automationBounds(sources.get(selectedId)),labelTop=neighbour.top*z+dy-45;
          if(neighbour.right*z+dx>left&&neighbour.left*z+dx<left+width&&labelTop<y+height+3&&labelTop+22>y){crowded=true;break;}
        }
      }
      var safeEdge=vh-(vw<=581?108:58);
      if(crowded||y+height>safeEdge)y=Math.min(bottom,safeEdge)-height-8-offset;
      offsets.set(el.id,offset+height+5);
      cards.push({id:row.id,status:status,label:label,detail:detail,compact:compact,badge:badge,tone:tone,
        percent:pct,left:left,top:Math.max(6,Math.round(y)),width:width});
    });
    return cards;
  }
  function renderAutomationCard(card){
    var h=window.React.createElement;
    var waiting=card.tone==="active"&&card.percent===null;
    var lineWidth=waiting?35:card.tone==="active"?card.percent:100;
    return h("div",{className:"dsh-automation-card",key:card.id,"data-tone":card.tone,"data-status":card.status,
      role:"status","aria-label":[card.label,card.badge,card.detail].filter(Boolean).join("，"),
      style:{left:card.left+"px",top:card.top+"px",width:card.width+"px",pointerEvents:"none"}},
      h("strong",null,card.label),h("b",null,card.badge),
      card.compact?null:h("small",null,card.detail),
      h("i",{"aria-hidden":true,className:waiting?"is-busy":"",style:{width:lineWidth+"%"}}));
  }
  ${workspacePendingBody.toString()}
  function renderPending(p){
    var prog=pendingProgress[p.id],pct=prog&&prog.percent;
    var seconds=p.startedAt?Math.max(0,Math.floor((Date.now()-p.startedAt)/1000)):0;
    var time=p.queued?"":Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    var label=p.queued?"排队中":p.title;
    return window.React.createElement("div",{key:"pend_"+p.id,className:"dsh-pending","data-queued":p.queued,style:{
      left:p.left+"px",top:p.top+"px",width:p.width+"px",height:p.height+"px",transform:p.angle?"rotate("+p.angle+"rad)":undefined
    }},workspacePendingBody(window.React.createElement,label,prog&&prog.message||p.subtitle,time,pct));
  }
  var pendingProgress={},bumpPending=null;
  function pendingOverlays(elements,appState){var state=appState||empty,zoom=state.zoom&&state.zoom.value?Number(state.zoom.value):1,scrollX=Number(state.scrollX||0),scrollY=Number(state.scrollY||0),offsetLeft=Number(state.offsetLeft||0),offsetTop=Number(state.offsetTop||0);return (elements||[]).filter(function(item){return item&&item.type==="image"&&!item.isDeleted&&item.customData&&item.customData.dshEditState==="processing";}).map(function(item){var c=item.customData;return {id:item.id,left:Math.round(((Number(item.x||0)+scrollX)*zoom+offsetLeft)*10)/10,top:Math.round(((Number(item.y||0)+scrollY)*zoom+offsetTop)*10)/10,width:Math.round(Number(item.width||160)*zoom*10)/10,height:Math.round(Number(item.height||160)*zoom*10)/10,angle:item.angle||0,queued:!!c.dshQueued,title:c.dshChatGen?"正在生成图片":String(c.dshEditTitle||"正在修改图片").replace(/…+$/,""),subtitle:String(c.dshEditSubtitle||""),startedAt:Number(c.dshEditStartedAt||0)};});}
  // Inspect each element once. Ordinary unselected photos need no label geometry
  // or React node. Keep rotation-aware extents for a shared image selection.
  function imageNameLabels(elements,state,editingId){
    state=state||empty;
    var selected=state.selectedElementIds||{},zoom=Number(state.zoom&&state.zoom.value)||1;
    var dx=Number(state.scrollX||0)*zoom+Number(state.offsetLeft||0),dy=Number(state.scrollY||0)*zoom+Number(state.offsetTop||0);
    var labels=[],pending=[],ids=[],objectCount=0,singleName="",singleKind="",singleBridge=null,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(var i=0;i<elements.length;i++){
      var item=elements[i];
      if(!item||item.isDeleted||item.id==="dsh_theme_backdrop")continue;
      if(selected[item.id])objectCount++;
      if(item.type!=="image")continue;
      var data=item.customData||{},active=!!selected[item.id],tag=data.dshTagColor||"";
      if(data.dshEditState==="processing")pending.push(item);
      if(!active&&!tag&&item.id!==editingId&&data.dshSourceKind==="image")continue;
      var fmt=docFormatTagOfElement(item);
      if(!active&&!tag&&!fmt&&item.id!==editingId)continue;
      var w=Number(item.width||0)*zoom,h=Number(item.height||0)*zoom;
      var cx=Number(item.x||0)*zoom+dx+w/2,cy=Number(item.y||0)*zoom+dy+h/2;
      var cos=item.angle?Math.abs(Math.cos(item.angle)):1,sin=item.angle?Math.abs(Math.sin(item.angle)):0;
      var bw=Math.abs(w)*cos+Math.abs(h)*sin,bh=Math.abs(h)*cos+Math.abs(w)*sin;
      var left=Math.round(cx-bw/2),top=Math.round(cy-bh/2);
      var name=data.dshFileName||("画布图片-"+String(item.id||"").slice(-6)+".png");
      if(active){
        ids.push(item.id);singleName=name;singleKind=data.dshSourceKind||"";singleBridge=data.dshBridge||null;
        x0=Math.min(x0,left);x1=Math.max(x1,left+bw);y0=Math.min(y0,top);y1=Math.max(y1,top+bh);
      }
      if(item.id!==editingId&&(left>window.innerWidth||top>window.innerHeight+36||left+bw<0||top+bh<0))continue;
      labels.push({id:item.id,left:left,top:top,name:name,displayName:(fmt?fmt.toUpperCase()+' · ':'')+(data.dshBridge&&data.dshBridge.layer||displayImageName(name).replace(/-(?:普通转换|拆层|分层)-[0-9]{12,}$/,'').replace(/^(?:ai|ps)-[0-9]{8}-[0-9]{6}-[a-z0-9]+-[0-9]+-/i,'')),fmt:fmt,tag:tag,
        selected:active,width:Math.round(Math.max(64,Math.min(270,bw))),minWidth:64,maxWidth:270,
        fontSize:11,height:22,paddingX:6,offsetY:45,
        dotSize:Math.max(2,Math.round(8*zoom*10)/10),dotBorder:Math.max(1,Math.round(1.5*zoom*10)/10),
        cornerSize:Math.max(3,Math.round(13*zoom*10)/10),cornerBorder:Math.max(1,Math.round(2*zoom*10)/10)});
    }
    var toolbar=ids.length?{ids:ids,count:ids.length,left:Math.round((x0+x1)/2),top:y0-52,bottom:Math.round(y1)+14,
      bridge:ids.length===1?singleBridge:null,singleName:ids.length===1?singleName:"",singleKind:ids.length===1?singleKind:""}:null;
    return {labels:labels,pending:pending.length?pendingOverlays(pending,state):[],toolbar:toolbar,objectCount:objectCount};
  }
  function selectionPlacement(anchor,width,height,barWidth,barHeight){
    var left=Math.max(8,Math.min(width-barWidth-8,Math.round(anchor.left-barWidth/2)));
    var top=anchor.top-barHeight,safeTop=width<=412?98:64,safeBottom=width<=581?112:62;
    if(top<safeTop)top=anchor.bottom>=safeTop&&anchor.bottom+barHeight<=height-safeBottom?anchor.bottom:safeTop;
    top=Math.max(8,Math.min(height-barHeight-safeBottom,top));
    var above=top-16,below=height-top-barHeight-safeBottom;
    return {left:left,top:top,above:below<375&&above>below,space:Math.max(0,below<375?Math.max(above,below):below)};
  }
  var dshActionPaths={
    batch:"M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Zm12 0 6 3.5-6 3.5Z",
    chat:"M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-6 4V5a1 1 0 0 1 1-1ZM8 10.5h8M12 7v7",
    edit:"M14 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9M18 3l3 3-10 10-4 1 1-4Z",
    cut:"M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM5 19 19 5",
    text:"M4 8V5h16v3M12 5v14M8 19h8",
    erase:"m3 14 11-11 7 7-10 10H9Zm4-4 7 7M10 20h11",
    layers:"m2 8 10-5 10 5-10 5Zm0 4 10 5 10-5M2 16l10 5 10-5",
    more:"M5 12h.1M12 12h.1M19 12h.1",
    settings:"M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
    materials:"M3 6h6l2 2h10v11H3ZM12 11v5M9.5 13.5h5",
    vector:"M4 4l16 5-4 7-7 4Zm0 0 8 8m-1 1a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0Zm5 3 5 5",
    duplicate:"M8 8h12v12H8ZM4 15V4h11",
    trash:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
    return:"M9 5l-6 6 6 6M3 11h12q5 0 5 6v2"
  };
  function selectionButton(icon,label,props){
    var h=window.React.createElement;
    var art=icon==="Ps"||icon==="Ai"?h("span",{className:"dsh-adobe-icon "+icon.toLowerCase(),"aria-hidden":true},icon):
      h("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:icon==="more"?4:1.75,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},h("path",{d:dshActionPaths[icon]}));
    var caption=label==="Ps 编辑"?"在 Photoshop 中打开":label==="Ai 编辑"?"在 Illustrator 中打开":label;
    return h("button",Object.assign({type:"button","aria-label":label},props),art,h("span",{className:"dsh-action-label"},caption));
  }
  function duplicateSelectedImages(ids){if(!api||!Array.isArray(ids)||!ids.length)return;var selected={};ids.forEach(function(id){selected[id]=true;});var all=api.getSceneElements()||[],files=fileObject(api.getFiles?api.getFiles():{}),now=Date.now(),nextSelected={},copies=[];all.forEach(function(item,index){if(!item||item.type!=="image"||item.isDeleted||!selected[item.id])return;var token=now.toString(36)+"_"+index+"_"+Math.random().toString(36).slice(2,8),nextId="e_copy_"+token,source=files[item.fileId],nextFileId=source?("f_copy_"+token):item.fileId;if(source&&typeof api.addFiles==="function")api.addFiles([{id:nextFileId,dataURL:source.dataURL,mimeType:source.mimeType||"image/png",created:now,lastRetrieved:now}]);copies.push(Object.assign({},item,{id:nextId,fileId:nextFileId,x:Number(item.x||0)+36,y:Number(item.y||0)+36,index:undefined,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:Math.floor(Math.random()*1e9),updated:now,isDeleted:false,customData:Object.assign({},item.customData||{})}));nextSelected[nextId]=true;});if(!copies.length)return;api.updateScene({elements:all.concat(copies),appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:nextSelected}),commitToHistory:true});post({type:"duplicated",count:copies.length});}
  var recentRemoval=null,removalId=0;
  function focusArtboard(){
    var board=document.querySelector&&document.querySelector("#ex-root .excalidraw");
    if(board&&board.focus)board.focus({preventScroll:true});
  }
  function removalStamp(elements){
    return JSON.stringify(elements.filter(function(v){return !v.isDeleted;})
      .map(function(v){return [v.id,v.versionNonce];}));
  }
  function deleteSelectedImages(ids){
    if(!api||!Array.isArray(ids)||!ids.length)return;
    var selected=new Set(ids),now=Date.now();
    var updated=(api.getSceneElements()||[]).map(function(item){
      if(!item||!selected.has(item.id))return item;
      return Object.assign({},item,{isDeleted:true,version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});
    });
    var view=Object.assign({},api.getAppState()||empty,{selectedElementIds:{}});
    cancelCanvasChange();
    api.updateScene({elements:updated,appState:view,commitToHistory:true});
    // The menu button is unmounted with the selection. Give keyboard shortcuts
    // back to the native editor instead of leaving focus on the iframe body.
    focusArtboard();
    recentRemoval={id:++removalId,stamp:removalStamp(updated),ids:ids};
    // Drop the removed file from the baseline now, so even an immediate Undo
    // sends it back without copying every other PSD into the delete message.
    var snapshot=serialize(updated,view,api.getFiles()||{});
    post({type:"deleted-selection",token:window.__dshSceneToken||"",count:ids.length,removalId:removalId,
      snapshot:canvasFileDelta(snapshot,sentCanvasFiles,true)});
  }
  function svgText(value){return String(value||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;");}
  function editStatusDataURL(title,subtitle,state,ratio){var width=800,height=Math.max(360,Math.min(1200,Math.round(width/Math.max(.35,Math.min(2.4,Number(ratio)||1.6))))),failed=state==="failed",accent=failed?"#fb7185":"#60a5fa",safeTitle=svgText(title),safeSub=svgText(subtitle).slice(0,120),svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#111827"/><stop offset="1" stop-color="#1e293b"/></linearGradient><pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M0 28L28 0" stroke="#ffffff" stroke-opacity=".035" stroke-width="8"/></pattern></defs><rect width="100%" height="100%" rx="28" fill="url(#g)"/><rect width="100%" height="100%" rx="28" fill="url(#p)"/><rect x="3" y="3" width="794" height="'+(height-6)+'" rx="26" fill="none" stroke="'+accent+'" stroke-opacity=".65" stroke-width="6" stroke-dasharray="16 14"/>'+(failed?'<path d="M370 '+(height/2-70)+'l60 60m0-60l-60 60" stroke="'+accent+'" stroke-width="18" stroke-linecap="round"/>':'<circle cx="400" cy="'+(height/2-55)+'" r="42" fill="none" stroke="#334155" stroke-width="14"/><path d="M400 '+(height/2-97)+'a42 42 0 0 1 42 42" fill="none" stroke="'+accent+'" stroke-width="14" stroke-linecap="round"/>')+'<text x="400" y="'+(height/2+40)+'" fill="#f8fafc" font-family="PingFang SC, sans-serif" font-size="38" font-weight="700" text-anchor="middle">'+safeTitle+'</text><text x="400" y="'+(height/2+88)+'" fill="#94a3b8" font-family="PingFang SC, sans-serif" font-size="21" text-anchor="middle">'+safeSub+'</text></svg>';return "data:image/svg+xml;base64,"+btoa(unescape(encodeURIComponent(svg)));}
  function createEditPlaceholder(item,subtitle){if(!api||!item)throw new Error("画布尚未就绪");var source=(api.getSceneElements()||[]).find(function(el){return el&&el.id===item.id&&el.type==="image"&&!el.isDeleted;});if(!source)throw new Error("原图片已不在画布中");var now=Date.now(),token=now.toString(36)+"_"+Math.random().toString(36).slice(2,9),requestId="edit_"+token,id="e_edit_pending_"+token,fileId="f_edit_pending_"+token,ratio=Number(source.width||1)/Math.max(1,Number(source.height||1)),dataURL=editStatusDataURL("图片修改中…",subtitle||"处理中 · 完成后自动替换", "processing",ratio),selected={};selected[id]=true;api.addFiles([{id:fileId,dataURL:dataURL,mimeType:"image/svg+xml",created:now,lastRetrieved:now}]);var placeholder=Object.assign({},source,{id:id,fileId:fileId,x:Number(source.x||0)+Number(source.width||240)+70,y:Number(source.y||0),index:undefined,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:Math.floor(Math.random()*1e9),updated:now,isDeleted:false,customData:Object.assign({},source.customData||{},{dshFileName:"图片修改中…",dshSourcePath:"",dshSourceMtime:0,dshSourceKind:"placeholder",dshManaged:false,dshEditTitle:"图片修改中…",dshEditSubtitle:subtitle||"处理中 · 完成后自动替换",dshEditStartedAt:now,dshEditState:"processing",dshEditRequestId:requestId})});api.updateScene({elements:(api.getSceneElements()||[]).concat([placeholder]),appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:selected}),commitToHistory:true});setTimeout(function(){if(api&&typeof api.scrollToContent==="function")api.scrollToContent([placeholder],{fitToContent:false,animate:true});},60);return {requestId:requestId,placeholderId:id};}
  function findEditPlaceholder(detail){return (api&&api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.type==="image"&&!item.isDeleted&&((detail.placeholderId&&item.id===detail.placeholderId)||(item.customData&&item.customData.dshEditRequestId===detail.requestId));});}
  function markEditPlaceholderFailed(detail){if(!api)return;var placeholder=findEditPlaceholder(detail);if(!placeholder)return;var now=Date.now(),fileId="f_edit_failed_"+now.toString(36)+"_"+Math.random().toString(36).slice(2,7),ratio=Number(placeholder.width||1)/Math.max(1,Number(placeholder.height||1)),message=String(detail.message||"请重新编辑"),dataURL=editStatusDataURL("图片修改失败",message,"failed",ratio);api.addFiles([{id:fileId,dataURL:dataURL,mimeType:"image/svg+xml",created:now,lastRetrieved:now}]);var selected={};selected[placeholder.id]=true;var updated=(api.getSceneElements()||[]).map(function(item){if(!item||item.id!==placeholder.id)return item;return Object.assign({},item,{fileId:fileId,version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,customData:Object.assign({},item.customData||{},{dshFileName:"图片修改失败",dshEditState:"failed",dshManaged:false})});});api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:selected}),commitToHistory:false});post({type:"image-edit-placeholder-failed",message:message});}
  function reopenFailedImageEdit(detail){if(!api||!detail||!detail.retryItem)return false;var placeholder=findEditPlaceholder(detail),retry=detail.retryItem,selected={};if(retry.id)selected[retry.id]=true;var now=Date.now(),updated=(api.getSceneElements()||[]).map(function(item){if(!placeholder||!item||item.id!==placeholder.id)return item;return Object.assign({},item,{isDeleted:true,version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});});api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:selected}),commitToHistory:false});if(typeof updateImageEditorState==="function")updateImageEditorState(Object.assign({},retry,{busy:false,error:String(detail.message||"生成失败，可直接重试")}));return true;}
  // 占位图超时自愈：请求若一直不返回（DSH 重启会把在途请求直接带走、网关也可能悬挂），
  // 「图片修改中…」就会永远转圈；而且占位图已经写进 canvas.json，重启后还会被恢复出来。
  // 这里把超过 25 分钟仍处于 processing 的占位图统一标成失败，用户删掉重来即可。
  // ---- 聊天生图占位(v1.9):与编辑占位同款视觉,完成原位替换 ----
  function chatPlaceholderAnchor(index){
    var els=(api&&api.getSceneElements?api.getSceneElements():[]),right=null;
    els.forEach(function(item){
      if(!item||item.type!=="image"||item.isDeleted)return;
      var c=item.customData||{};
      if(c.dshChatGenState==="failed")return;
      if(!right||Number(item.x||0)+Number(item.width||0)>Number(right.x||0)+Number(right.width||0))right=item;
    });
    var base=right?{x:Number(right.x||0)+Number(right.width||220)+70,y:Number(right.y||0)}:{x:150,y:150};
    // The rightmost image already includes previously placed slots.
    return base;
  }
  function chatPlaceholderSize(size){
    var m=/^([0-9]+)x([0-9]+)$/.exec(String(size||""));
    var x=m?Number(m[1]):0,y=m?Number(m[2]):0;
    if(!x||!y||x>10000||y>10000)return {w:240,h:240,label:""};
    var a=x,b=y;while(b){var t=a%b;a=b;b=t;}
    var label=x===2560&&y===1080?"21:9":x===1080&&y===2560?"9:21":x/a+":"+y/a;
    return {w:Math.max(1,Math.round(240*x/Math.max(x,y))),h:Math.max(1,Math.round(240*y/Math.max(x,y))),label:label};
  }
  function createChatPlaceholder(detail){
    if(!api)throw new Error("画布尚未就绪");
    if(findChatPlaceholder(detail.id))return;
    var now=Date.now(),id=String(detail.id||("e_chat_pending_"+now.toString(36))),fileId="f_"+id;
    var size=chatPlaceholderSize(detail.imageSize),pos=chatPlaceholderAnchor(0),w=size.w,h=size.h;
    var subtitle=detail.total>1?detail.index+" / "+detail.total:size.label;
    var dataURL="data:image/svg+xml;base64,"+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"></svg>');
    api.addFiles([{id:fileId,dataURL:dataURL,mimeType:"image/svg+xml",created:now,lastRetrieved:now}]);
    var el={type:"image",id:id,fileId:fileId,x:pos.x,y:pos.y,width:w,height:h,angle:0,strokeColor:"transparent",backgroundColor:"transparent",fillStyle:"solid",strokeWidth:1,strokeStyle:"solid",roughness:0,opacity:100,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:Math.floor(Math.random()*1e9),isDeleted:false,groupIds:[],frameId:null,boundElements:null,updated:now,created:now,link:null,locked:false,roundness:null,status:"saved",scale:[1,1],mimeType:"image/svg+xml",customData:{dshFileName:"正在生成图片",dshSourceKind:"placeholder",dshManaged:false,dshChatGen:true,dshChatGenState:"processing",dshChatGenStartedAt:now,dshEditState:"processing",dshEditTitle:"正在生成图片",dshEditSubtitle:subtitle,dshQueued:!!detail.queued,dshInitialWidth:w,dshEditStartedAt:detail.startedAt||now}};
    api.updateScene({elements:(api.getSceneElements()||[]).concat([el]),appState:Object.assign({},api.getAppState()||empty)});
    setTimeout(function(){if(api&&typeof api.scrollToContent==="function")api.scrollToContent([el],{fitToContent:false,animate:true});},60);
  }
  function findChatPlaceholder(id){return (api&&api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.type==="image"&&!item.isDeleted&&item.id===id;});}
  function resolveChatPlaceholder(detail){
    if(!api||!detail||!detail.url)return Promise.reject(new Error("生成结果无效"));
    var placeholder=findChatPlaceholder(detail.id);
    if(!placeholder)return Promise.reject(new Error("占位图已不在画布中"));
    return fetch(detail.url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("读取生成结果失败 HTTP "+r.status);return r.blob();}).then(toDataURLBlob).then(function(dataURL){return dims2(dataURL).then(function(dm){
      var now=Date.now(),token=now.toString(36)+"_"+Math.random().toString(36).slice(2,8),fileId="f_chat_"+token,ratio=dm.w/Math.max(1,dm.h),pw=Number(placeholder.width||240),mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/png",w,h;
      // 与 addImageDataURL/扫描导入统一为 240 盒装(同一批生成图视觉尺寸一致);
      // 用户手动改过占位宽度(非默认 220/240)时尊重该宽度按比例出高。
      if(placeholder.customData.dshInitialWidth?Math.abs(pw-placeholder.customData.dshInitialWidth)<.5:Math.abs(pw-220)<.5||Math.abs(pw-240)<.5){if(ratio>=1){w=240;h=Math.max(1,Math.round(240/ratio));}else{h=240;w=Math.max(1,Math.round(240*ratio));}}else{w=pw;h=Math.max(1,Math.round(w/ratio));}
      api.addFiles([{id:fileId,dataURL:dataURL,mimeType:mime,created:now,lastRetrieved:now}]);
      var el=Object.assign({},placeholder,{fileId:fileId,width:w,height:h,version:Number(placeholder.version||0)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,customData:Object.assign({},placeholder.customData||{},{dshFileName:detail.name||"聊天生成.png",dshSourcePath:detail.path||"",dshSourceMtime:Number(detail.mtime||0),dshSourceKind:"image",dshManaged:true,dshQueued:false,dshChatGenState:"complete",dshEditState:"complete"})});
      api.updateScene({elements:(api.getSceneElements()||[]).map(function(item){return item&&item.id===placeholder.id?el:item;}),appState:Object.assign({},api.getAppState()||empty)});
      post({type:"added"});
    });});
  }
  function failChatPlaceholder(detail){
    if(!api)return;
    var placeholder=findChatPlaceholder(detail.id);
    if(!placeholder)return;
    var now=Date.now(),fileId="f_chat_failed_"+now.toString(36)+"_"+Math.random().toString(36).slice(2,7),ratio=Number(placeholder.width||1)/Math.max(1,Number(placeholder.height||1));
    var msg=String(detail.message||"生成中断,请重试");var dataURL="data:image/svg+xml;base64,"+btoa(unescape(encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="100%" height="100%" fill="#f3f4f6"/><rect x="6" y="6" width="788" height="488" fill="none" stroke="#d1d5db" stroke-width="4" rx="18"/><text x="400" y="235" fill="#6b7280" font-family="PingFang SC,sans-serif" font-size="34" font-weight="700" text-anchor="middle">聊天生图失败</text><text x="400" y="285" fill="#9ca3af" font-family="PingFang SC,sans-serif" font-size="20" text-anchor="middle">'+msg.slice(0,60)+'</text></svg>')));
    api.addFiles([{id:fileId,dataURL:dataURL,mimeType:"image/svg+xml",created:now,lastRetrieved:now}]);
    api.updateScene({elements:(api.getSceneElements()||[]).map(function(item){return item&&item.id===placeholder.id?Object.assign({},item,{fileId:fileId,version:Number(item.version||0)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,customData:Object.assign({},item.customData||{},{dshFileName:"聊天生图失败",dshChatGenState:"failed",dshEditState:"failed",dshManaged:false})}):item;}),appState:Object.assign({},api.getAppState()||empty)});
  }
  // 换渠道重试成功后清掉残留的失败占位:新图一旦真正上画布,旧的
  // "生成失败"卡就没有存在意义了(用户实测:失败后换渠道成功,失败卡
  // 一直挂着要手动删)。只清 failed,processing/complete 一律不动。
  function clearFailedChatPlaceholders(){
    if(!api||typeof api.getSceneElements!=="function")return;
    var all=api.getSceneElements()||[],kept=all.filter(function(item){
      if(!item||item.type!=="image"||item.isDeleted)return true;
      var c=item.customData||{};
      return String(c.dshChatGenState||"")!=="failed";
    });
    if(kept.length===all.length)return;
    api.updateScene({elements:kept,appState:Object.assign({},api.getAppState()||empty)});
    post({type:"chat-gen-failed-cleared",count:all.length-kept.length});
  }
  var STALE_EDIT_MS = 25 * 60 * 1000;
  function failStaleEditPlaceholders(){
    if(!api||typeof api.getSceneElements!=="function")return;
    var now=Date.now(),stale=[];
    try{
      (api.getSceneElements()||[]).forEach(function(item){
        if(!item||item.type!=="image"||item.isDeleted)return;
        var c=item.customData||{};
        if(c.dshChatGen&&String(c.dshChatGenState||"")==="processing"){
          var chatStarted=Number(c.dshChatGenStartedAt||0);
          if(!chatStarted||now-chatStarted>STALE_EDIT_MS)failChatPlaceholder({id:item.id,message:"等待超过 "+Math.round(STALE_EDIT_MS/60000)+" 分钟没有响应，已标记失败——删除后重新生成即可"});
          return;
        }
        if(String(c.dshEditState||"")!=="processing")return;
        var started=Number(c.dshEditStartedAt||0);
        if(!started||now-started>STALE_EDIT_MS)stale.push(item.id);
      });
    }catch(eScan){return;}
    for(var i=0;i<stale.length;i++){
      try{ markEditPlaceholderFailed({placeholderId:stale[i],message:"等待超过 "+Math.round(STALE_EDIT_MS/60000)+" 分钟没有响应，已标记失败——删除这张后重新编辑即可"}); }catch(eMark){}
    }
  }
  setInterval(failStaleEditPlaceholders, 15000);
  function addEditedImage(detail){if(!api||!detail||!detail.image||!detail.image.url)return Promise.reject(new Error("图片编辑结果无效"));var placeholder=findEditPlaceholder(detail),source=(api.getSceneElements()||[]).find(function(item){return item&&item.id===detail.elementId&&item.type==="image"&&!item.isDeleted;});if(!placeholder&&!source)return Promise.reject(new Error("原图片和等待图片均已不在画布中"));return fetch(detail.image.url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("读取编辑结果失败 HTTP "+r.status);return r.blob();}).then(toDataURLBlob).then(function(dataURL){return dims2(dataURL).then(function(dm){var now=Date.now(),token=now.toString(36)+"_"+Math.random().toString(36).slice(2,8),fileId="f_edit_"+token,ratio=dm.w/Math.max(1,dm.h),base=placeholder||source,w=Number(base.width||240),h=Math.max(1,Math.round(w/ratio)),mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/png",id=placeholder?placeholder.id:("e_edit_"+token),selected={};selected[id]=true;api.addFiles([{id:fileId,dataURL:dataURL,mimeType:mime,created:now,lastRetrieved:now}]);var customSource=source&&source.customData||{},el=Object.assign({},base,{id:id,fileId:fileId,x:placeholder?Number(placeholder.x||0):Number(source.x||0)+Number(source.width||w)+70,y:placeholder?Number(placeholder.y||0):Number(source.y||0),width:w,height:h,index:placeholder?placeholder.index:undefined,seed:placeholder?placeholder.seed:Math.floor(Math.random()*1e9),version:Number(base.version||0)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,isDeleted:false,customData:Object.assign({},customSource,placeholder&&placeholder.customData||{},{dshFileName:detail.image.name||"编辑结果.png",dshSourcePath:detail.image.path||"",dshSourceMtime:Number(detail.image.mtime||0),dshSourceKind:detail.image.kind||"image",dshManaged:true,dshEditState:"complete",dshEditRootPath:detail.editRootPath||customSource.dshEditRootPath||customSource.dshSourcePath||"",dshEditHistory:Array.isArray(detail.editHistory)?detail.editHistory:[],dshEditDepth:Number(detail.editDepth||1),dshEditEngine:detail.engine||"codex"})}),all=api.getSceneElements()||[],next=placeholder?all.map(function(item){return item&&item.id===placeholder.id?el:item;}):all.concat([el]);api.updateScene({elements:next,appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:selected}),commitToHistory:false});post({type:"image-edit-added",name:detail.image.name||"编辑结果",engine:detail.engine||"codex"});});});}
  function addBackgroundRemovedImage(detail){
    if(!api||!detail||!detail.image||!detail.image.url)return Promise.reject(new Error("去背景结果无效"));
    var placeholder=findEditPlaceholder(detail),source=(api.getSceneElements()||[]).find(function(item){return item&&item.id===detail.elementId&&item.type==="image"&&!item.isDeleted;});
    if(!placeholder&&!source)return Promise.reject(new Error("原图片和等待图片均已不在画布中"));
    return fetch(detail.image.url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("读取去背景结果失败 HTTP "+r.status);return r.blob();}).then(toDataURLBlob).then(function(dataURL){return dims2(dataURL).then(function(dm){var now=Date.now(),token=now.toString(36)+"_"+Math.random().toString(36).slice(2,8),fileId="f_bg_"+token,ratio=dm.w/Math.max(1,dm.h),base=placeholder||source,w=Number(base.width||240),h=Math.max(1,Math.round(w/ratio)),mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/png",id=placeholder?placeholder.id:("e_bg_"+token),selected={};selected[id]=true;api.addFiles([{id:fileId,dataURL:dataURL,mimeType:mime,created:now,lastRetrieved:now}]);var sourceCustom=source&&source.customData||{},el=Object.assign({},base,{id:id,fileId:fileId,x:placeholder?Number(placeholder.x||0):Number(source.x||0)+Number(source.width||w)+70,y:placeholder?Number(placeholder.y||0):Number(source.y||0),width:w,height:h,index:placeholder?placeholder.index:undefined,seed:placeholder?placeholder.seed:Math.floor(Math.random()*1e9),version:Number(base.version||0)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,isDeleted:false,customData:Object.assign({},sourceCustom,placeholder&&placeholder.customData||{},{dshFileName:detail.image.name||"去背景.png",dshSourcePath:detail.image.path||"",dshSourceMtime:Number(detail.image.mtime||0),dshSourceKind:"image",dshManaged:true,dshBackgroundRemoved:true,dshBackgroundModel:detail.model||"birefnet-general-lite",dshEditState:"complete"})}),all=api.getSceneElements()||[],next=placeholder?all.map(function(item){return item&&item.id===placeholder.id?el:item;}):all.concat([el]);api.updateScene({elements:next,appState:Object.assign({},api.getAppState()||empty,{selectedElementIds:selected}),commitToHistory:false});post({type:"image-background-removed",name:detail.image.name||"去背景.png",model:detail.model||"birefnet-general-lite"});});});
  }
  function addVectorizedImage(detail){
    if(!api||!detail||!detail.image||!detail.image.url)return Promise.reject(new Error("矢量化结果无效"));
    var source=(api.getSceneElements()||[]).find(function(item){return item&&item.id===detail.elementId&&item.type==="image"&&!item.isDeleted;});
    return fetch(detail.image.url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("读取矢量化结果失败 HTTP "+r.status);return r.blob();}).then(toDataURLBlob).then(function(dataURL){return dims2(dataURL).then(function(dm){addImageDataURL(dataURL,dm,{name:detail.image.name||"矢量结果.svg",path:detail.image.path||"",mtime:detail.image.mtime||0,kind:"svg",managed:detail.image.managed!==false},source);post({type:"image-vectorized-added",name:detail.image.name||"矢量结果.svg",backend:detail.backend||""});});});
  }
  function ImageEditDialog(props){
    var h=window.React.createElement,ref=window.React.useRef,item=props.item,erase=item.mode==="erase";
    var [prompt,setPrompt]=useState(item.prompt||""),[brush,setBrush]=useState(38),[tool,setTool]=useState("brush");
    var [error,setError]=useState(item.error||""),[ready,setReady]=useState(false),[zoom,setZoom]=useState(1);
    var [counts,setCounts]=useState({undo:0,redo:0,selected:false});
    var root=ref(null),stage=ref(null),media=ref(null),canvas=ref(null),cursor=ref(null),preview=ref(null);
    var gesture=ref(null),space=ref(false),view=ref({x:0,y:0,z:1}),history=ref([]),future=ref([]),keyboard=ref(null);
    var disabled=item.busy||!ready;
    var icons={
      brush:"M9 14 18 4a2 2 0 1 1 3 3L11 17M9 14c-5-2-3 5-7 6 6 2 11-1 9-4z",
      lasso:"M6 17C-2 11 4 4 12 4s13 7 7 12c-2 2-6 3-10 2M9 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M8 19q1 3 5 3",
      rect:"M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M11 4h2m7 7v2m-7 7h-2m-7-7v-2",
      pan:"M7 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-3-5q-1-4 4-1z",
      undo:"M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2",redo:"m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2",
      clear:"M3 7h18M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6",
      close:"m6 6 12 12M18 6 6 18",plus:"M5 12h14M12 5v14",minus:"M5 12h14",
      fit:"M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",send:"M4 12h16m-6-6 6 6-6 6"
    };
    function icon(id){return h("svg",{viewBox:"0 0 24 24",width:16,height:16,fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true},h("path",{d:icons[id]}));}
    function button(id,label,fn,off){return h("button",{type:"button",title:label,"aria-label":label,disabled:!!off,onClick:fn},icon(id));}
    function hide(){if(cursor.current)cursor.current.style.display="none";}
    function position(x,y,z){
      var m=media.current,s=stage.current;
      var maxX=(m.offsetWidth*z+s.clientWidth)/2-32,maxY=(m.offsetHeight*z+s.clientHeight)/2-32;
      x=Math.max(-maxX,Math.min(maxX,x));y=Math.max(-maxY,Math.min(maxY,y));
      view.current={x:x,y:y,z:z};
      m.style.transform="translate("+x+"px,"+y+"px) scale("+z+")";
      hide();setZoom(z);
    }
    function scale(factor,e){
      if(disabled||gesture.current)return;
      var v=view.current,z=Math.min(8,Math.max(.25,v.z*factor)),rect=stage.current.getBoundingClientRect();
      var x=e?e.clientX-rect.left-rect.width/2:0,y=e?e.clientY-rect.top-rect.height/2:0;
      position(x-(x-v.x)*z/v.z,y-(y-v.y)*z/v.z,z);
    }
    function fit(){position(0,0,1);}
    function size(){
      var s=stage.current,c=canvas.current,m=media.current,v=view.current;
      var ratio=Math.min(Math.max(1,s.clientWidth-32)/c.width,Math.max(1,s.clientHeight-32)/c.height,1);
      m.style.width=(c.width*ratio)+"px";m.style.height=(c.height*ratio)+"px";
      position(v.x,v.y,v.z);
    }
    // Keep the mask at source resolution. Only the current segment is painted during a brush drag.
    function paint(op){
      var c=canvas.current,ctx=c.getContext("2d");
      ctx.fillStyle=ctx.strokeStyle="#ff315d";ctx.lineCap=ctx.lineJoin="round";
      if(op.kind==="clear"){ctx.clearRect(0,0,c.width,c.height);return;}
      if(op.kind==="retry"){
        ctx.fillRect(0,0,c.width,c.height);ctx.globalCompositeOperation="destination-out";
        ctx.drawImage(op.image,0,0,c.width,c.height);ctx.globalCompositeOperation="source-over";return;
      }
      if(op.kind==="brush"){ctx.lineWidth=op.width;ctx.stroke(op.path);}else ctx.fill(op.path);
    }
    function sync(redraw){
      var c=canvas.current,ops=history.current;
      if(redraw){c.getContext("2d").clearRect(0,0,c.width,c.height);ops.forEach(paint);}
      setCounts({undo:ops.length,redo:future.current.length,selected:!!ops.length&&ops[ops.length-1].kind!=="clear"});
      setError("");
    }
    function commit(op){history.current.push(op);future.current=[];sync(false);}
    function undo(){if(!disabled&&!gesture.current&&history.current.length){future.current.push(history.current.pop());sync(true);}}
    function redo(){if(!disabled&&!gesture.current&&future.current.length){history.current.push(future.current.pop());sync(true);}}
    function clear(){if(!disabled&&!gesture.current&&counts.selected){var op={kind:"clear"};paint(op);commit(op);}}
    useEffect(function(){
      var c=canvas.current,img=media.current.querySelector("img"),alive=true;
      history.current=[];future.current=[];gesture.current=null;setReady(false);setPrompt(item.prompt||"");setTool("brush");fit();
      var observer=new ResizeObserver(size);observer.observe(stage.current);
      function loaded(){
        if(!alive)return;
        c.width=img.naturalWidth;c.height=img.naturalHeight;
        preview.current.parentNode.setAttribute("viewBox","0 0 "+c.width+" "+c.height);
        size();
        function finish(){sync(true);setError(item.error||"");setReady(true);}
        if(!item.maskData){finish();return;}
        var saved=new Image();
        saved.onload=function(){if(alive){history.current.push({kind:"retry",image:saved});finish();}};
        saved.onerror=function(){if(alive){finish();setError("无法恢复上次的选区，请重新标记");}};
        saved.src=item.maskData;
      }
      img.onerror=function(){if(alive)setError("图片加载失败，请重新打开");};
      if(img.complete&&img.naturalWidth)loaded();else img.onload=loaded;
      return function(){alive=false;observer.disconnect();img.onload=img.onerror=null;};
    },[item.id,item.mode,item.retryToken,item.dataURL,item.maskData]);
    useEffect(function(){
      post({type:"image-editor-visible",visible:true});
      return function(){post({type:"image-editor-visible",visible:false});};
    },[]);
    useEffect(function(){if(item.error)setError(item.error);},[item.error]);
    function point(e,g){
      return {x:Math.max(0,Math.min(canvas.current.width,(e.clientX-g.rect.left)*g.sx)),y:Math.max(0,Math.min(canvas.current.height,(e.clientY-g.rect.top)*g.sy))};
    }
    function pointerDown(e){
      if(disabled||gesture.current||!e.isPrimary)return;
      e.preventDefault();e.stopPropagation();stage.current.focus({preventScroll:true});
      stage.current.setPointerCapture(e.pointerId);
      var pan=tool==="pan"||space.current||e.button===1||e.button===2||e.target!==canvas.current;
      var g=gesture.current={id:e.pointerId,kind:pan?"pan":tool,startX:e.clientX,startY:e.clientY,v:view.current};
      if(pan){hide();stage.current.classList.add("is-drag");return;}
      var c=canvas.current;
      g.rect=c.getBoundingClientRect();g.sx=c.width/g.rect.width;g.sy=c.height/g.rect.height;
      g.start=g.last=point(e,g);g.width=brush*g.sx;g.path=new Path2D();g.path.moveTo(g.start.x,g.start.y);
      if(tool==="brush"){g.path.lineTo(g.start.x+.001,g.start.y);paint(g);}
      else g.outline="M"+g.start.x+" "+g.start.y;
    }
    function pointerMove(e){
      var g=gesture.current;
      if(disabled||(g&&g.id!==e.pointerId))return;
      if(g&&g.kind==="pan"){position(g.v.x+e.clientX-g.startX,g.v.y+e.clientY-g.startY,g.v.z);return;}
      if(tool==="brush"&&!space.current&&(g||e.target===canvas.current)){
        var rect=stage.current.getBoundingClientRect();
        cursor.current.style.display="block";
        cursor.current.style.transform="translate("+(e.clientX-rect.left-brush/2)+"px,"+(e.clientY-rect.top-brush/2)+"px)";
      }else hide();
      if(!g)return;
      var p=point(e,g),a=g.start,b=g.last;
      if(p.x===b.x&&p.y===b.y)return;
      if(g.kind==="brush"){
        var line=new Path2D();line.moveTo(b.x,b.y);line.lineTo(p.x,p.y);
        paint({kind:"brush",width:g.width,path:line});g.path.lineTo(p.x,p.y);
      }else{
        if(g.kind==="rect")g.outline="M"+a.x+" "+a.y+"H"+p.x+"V"+p.y+"H"+a.x+"Z";
        else g.outline+="L"+p.x+" "+p.y;
        preview.current.setAttribute("d",g.outline);
      }
      g.last=p;
    }
    function pointerUp(e){
      var g=gesture.current;if(!g||g.id!==e.pointerId)return;
      if(e.type==="pointerup")pointerMove(e);
      gesture.current=null;stage.current.classList.remove("is-drag");preview.current.removeAttribute("d");
      if(g.kind==="pan")return;
      if(e.type!=="pointerup"){sync(true);return;}
      if(g.kind!=="brush"){
        var a=g.start,b=g.last;
        if(g.kind==="rect"&&(a.x===b.x||a.y===b.y)||g.kind==="lasso"&&g.outline.split("L").length<3)return;
        g.path=new Path2D(g.outline);g.path.closePath();paint(g);
      }
      commit({kind:g.kind,path:g.path,width:g.width});
    }
    function submit(){
      if(disabled||gesture.current)return;
      var text=prompt.trim(),maskData="";
      if(!erase&&!text){setError("请输入修改需求");return;}
      if(erase&&!counts.selected){setError("请先标出要擦除的区域");return;}
      if(counts.selected){
        var source=canvas.current,mask=document.createElement("canvas");
        mask.width=source.width;mask.height=source.height;
        var ctx=mask.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,mask.width,mask.height);
        ctx.globalCompositeOperation="destination-out";ctx.drawImage(source,0,0);
        maskData=mask.toDataURL("image/png");
        if(!maskData.startsWith("data:image/png")){setError("选区导出失败，请缩小原图后重试");return;}
      }
      props.onSubmit({prompt:text,maskData:maskData});
    }
    // Intercept before Excalidraw's document shortcuts. Leave native textarea editing and IME intact.
    keyboard.current=function(e){
      e.stopImmediatePropagation();
      if(e.type==="keyup"){if(e.key===" "){space.current=false;stage.current.classList.remove("is-pan");}return;}
      if(e.isComposing||e.keyCode===229)return;
      var mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
      if(key==="tab"){
        var nodes=Array.from(root.current.querySelectorAll("button:enabled,input:enabled,textarea:enabled"));
        var i=nodes.indexOf(e.target);
        if(nodes.length&&(i<0||e.shiftKey&&i===0||!e.shiftKey&&i===nodes.length-1)){
          e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus();
        }
      }else if(key==="escape"){e.preventDefault();if(!item.busy)props.onClose();}
      else if(mod&&key==="enter"){e.preventDefault();if(!e.repeat)submit();}
      else if(e.target.tagName==="TEXTAREA")return;
      else if(key==="backspace"||key==="delete"){e.preventDefault();}
      else if(mod&&key==="z"){e.preventDefault();e.shiftKey?redo():undo();}
      else if(key===" "&&e.target.tagName!=="BUTTON"){e.preventDefault();space.current=true;hide();stage.current.classList.add("is-pan");}
      else if(!mod&&!e.altKey&&!gesture.current&&["b","l","r","h"].includes(key)){
        e.preventDefault();hide();setTool(({b:"brush",l:"lasso",r:"rect",h:"pan"})[key]);
      }
    };
    useEffect(function(){
      var listener=function(e){keyboard.current(e);};
      var reset=function(){space.current=false;stage.current.classList.remove("is-pan");};
      window.addEventListener("keydown",listener,true);window.addEventListener("keyup",listener,true);window.addEventListener("blur",reset);
      return function(){window.removeEventListener("keydown",listener,true);window.removeEventListener("keyup",listener,true);window.removeEventListener("blur",reset);};
    },[]);
    var title=erase?"智能擦除":"编辑图片";
    var note=counts.selected?(erase?"擦除红色选区并补全背景":"仅修改红色选区"):(erase?"标出要擦除的区域":"当前编辑整张图，可涂抹限定范围");
    return h("div",{className:"dsh-image-editor",role:"dialog","aria-modal":true,"aria-label":title,ref:root,onPointerDown:function(e){e.stopPropagation();}},
      h("div",{className:"dsh-image-editor-panel"},
        h("div",{className:"dsh-image-editor-head"},
          h("strong",{className:"dsh-image-editor-title"},title),
          h("span",{className:"dsh-image-editor-sub",title:item.name},item.name),
          button("undo","撤销选择 (⌘/Ctrl Z)",undo,disabled||!counts.undo),
          button("redo","重做选择 (⌘/Ctrl Shift Z)",redo,disabled||!counts.redo),
          button("clear","清空遮罩",clear,disabled||!counts.selected),
          button("close","关闭 (Esc)",props.onClose,item.busy)),
        h("div",{className:"dsh-mask-toolbar"},
          h("div",{className:"dsh-mask-tools",role:"group","aria-label":"遮罩选择工具"},
            [["brush","画笔","B"],["lasso","套索","L"],["rect","框选","R"],["pan","平移","H"]].map(function(row){
              var id=row[0],selected=tool===id;
              return h("button",{type:"button",key:id,title:row[1]+" ("+row[2]+")","aria-label":row[1],"aria-pressed":selected,
                className:"dsh-mask-tool"+(selected?" is-active":""),disabled:disabled,
                onClick:function(){setTool(id);hide();stage.current.focus({preventScroll:true});}},icon(id),h("span",null,row[1]));
            })),
          tool==="brush"?h("label",{className:"dsh-brush-label"},h("span",null,"直径"),
            h("input",{type:"range",min:2,max:120,"aria-label":"画笔直径",value:brush,disabled:disabled,onChange:function(e){setBrush(Number(e.target.value));}}),
            h("output",null,brush+" px")):null),
        h("div",{className:"dsh-image-editor-stage"+(tool==="pan"?" is-pan-tool":""),ref:stage,tabIndex:-1,
            onWheel:function(e){e.stopPropagation();if(e.deltaY)scale(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.003),e);},
            onPointerDown:pointerDown,onPointerMove:pointerMove,onPointerUp:pointerUp,onPointerCancel:pointerUp,onLostPointerCapture:pointerUp,
            onPointerLeave:hide,onContextMenu:function(e){e.preventDefault();}},
          h("div",{className:"dsh-image-editor-media",ref:media},
            h("img",{className:"dsh-image-editor-image",src:item.dataURL,alt:item.name,draggable:false}),
            h("canvas",{ref:canvas,className:"dsh-image-editor-mask"+(tool==="brush"?"":" dsh-select-cursor")}),
            h("svg",{className:"dsh-image-editor-preview","aria-hidden":true},h("path",{ref:preview,vectorEffect:"non-scaling-stroke"}))),
          h("div",{className:"dsh-mask-cursor",ref:cursor,style:{width:brush,height:brush}}),
          item.busy?h("div",{className:"dsh-image-editor-busy"},"正在处理图片…"):null),
        h("div",{className:"dsh-image-editor-status"},
          h("span",null,ready?canvas.current.width+" × "+canvas.current.height+" px":"正在读取图片"),
          h("span",{className:"dsh-image-editor-hint"},"滚轮缩放 · 空格拖动平移"),
          h("div",{className:"dsh-image-editor-zoom",role:"group","aria-label":"画布缩放"},
            button("minus","缩小",function(){scale(1/1.2);},disabled||zoom<=.25),
            h("span",{title:"相对于适应视图的缩放比例"},Math.round(zoom*100)+"%"),
            button("plus","放大",function(){scale(1.2);},disabled||zoom>=8),
            button("fit","适应视图",fit,disabled))),
        h("div",{className:"dsh-image-editor-foot"},
          h("textarea",{className:"dsh-image-editor-input",value:prompt,disabled:item.busy,"aria-label":"修改需求",autoFocus:true,
            placeholder:erase?"可选，描述想要的填充效果，留空自动补全":"描述修改需求，例如将背景改成浅灰色",
            onChange:function(e){setPrompt(e.target.value);setError("");}}),
          h("div",{className:"dsh-image-editor-actions"},
            h("div",{className:"dsh-image-editor-note"+(error?" dsh-error":""),role:error?"alert":"status"},error||note),
            h("button",{type:"button",className:"dsh-image-editor-send",title:"提交 (⌘/Ctrl Enter)",disabled:disabled,onClick:submit},
              item.busy?"处理中…":erase?"擦除并补全":"生成修改图",icon("send"))))
      ));
  }
  function renameCanvasImage(id,value){if(!api)return "";var elements=api.getSceneElements()||[],target=elements.find(function(item){return item&&item.id===id&&item.type==="image";});if(!target)return "";var files=fileObject(api.getFiles?api.getFiles():{}),file=files[target.fileId]||{},oldName=target.customData&&target.customData.dshFileName||("画布图片-"+String(target.id).slice(-6)+".png"),sourceKind=target.customData&&target.customData.dshSourceKind||"",forcedExt=["psd","svg","pdf","ai"].indexOf(sourceKind)>=0?sourceKind:"",newName=uniqueImageName(value,file.dataURL||"",id,forcedExt);var now=Date.now();var updated=elements.map(function(item){if(!item||item.id!==id)return item;return Object.assign({},item,{customData:Object.assign({},item.customData||{},{dshFileName:newName}),version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});});api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:true});post({type:"rename-image",id:id,fileId:target.fileId,oldName:oldName,newName:newName,sourcePath:target.customData&&target.customData.dshSourcePath||""});return newName;}
  // A single Photoshop batch save can span several filesystem polls. Keep the
  // latest outstanding edit per element and limit concurrent preview renders.
  var refreshQueue;
  function queueSourceRefresh(detail){
    if(!detail.elementId||!detail.url||hydrating)return;
    var token=window.__dshSceneToken,id=detail.elementId;
    if(!refreshQueue||refreshQueue.token!==token)refreshQueue={token:token,waiting:new Map(),running:new Map()};
    var queue=refreshQueue;
    var current=queue.running.get(id);
    if(current&&current.url===detail.url&&current.mtime===detail.mtime&&current.size===detail.size&&current.path===detail.path)return;
    queue.waiting.set(id,detail);
    function drain(){
      if(queue!==refreshQueue||token!==window.__dshSceneToken||hydrating)return;
      for(const [key,job] of queue.waiting){
        if(queue.running.size>=3)break;
        if(queue.running.has(key))continue;
        queue.waiting.delete(key);
        queue.running.set(key,job);
        refreshSourceImage(job).catch(function(err){
          if(token===window.__dshSceneToken)post({type:"error",token:token,message:"源图片刷新失败: "+String(err&&err.message||err)});
        }).finally(function(){queue.running.delete(key);drain();});
      }
    }
    drain();
  }
  // Preview fetches may span user edits, concurrent refreshes and even a project switch.
  // Merge a verified preview into the live scene only while the original link survives.
  async function refreshSourceImage(detail){
    if(!api||hydrating||!detail||!detail.elementId||!detail.url)return;
    var sceneToken=window.__dshSceneToken;
    var matches=function(item){return item&&item.id===detail.elementId&&item.type==="image"&&!item.isDeleted;};
    var initial=(api.getSceneElements()||[]).find(matches);
    if(!initial)return;
    var fileId=initial.fileId,initialCustom=initial.customData||{};
    var path=initialCustom.dshSourcePath,name=initialCustom.dshFileName;
    if(detail.expectedPath!==undefined&&path!==detail.expectedPath)return;
    var separator=detail.url.indexOf("?")>=0?"&":"?",dataURL,dm;
    for(var attempt=1;attempt<=4;attempt++){
      if(sceneToken!==window.__dshSceneToken)return;
      try{
        dataURL=await toDataURL(detail.url+separator+"refreshAttempt="+attempt+"&t="+Date.now());
        dm=await dims2(dataURL,true);
        break;
      }catch(err){
        if(sceneToken!==window.__dshSceneToken)return;
        if(attempt===4)throw err;
        await new Promise(function(resolve){setTimeout(resolve,450*attempt);});
      }
    }
    if(sceneToken!==window.__dshSceneToken||!api||hydrating)return;
    var elements=api.getSceneElements()||[],target=elements.find(matches);
    if(!target||target.fileId!==fileId)return;
    var current=target.customData||{};
    if(current.dshSourcePath!==path||current.dshFileName!==name)return;
    var mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/jpeg",now=Date.now();
    var nextFileId="f_refresh_"+now.toString(36)+"_"+Math.random().toString(36).slice(2,8);
    var updated=Object.assign({},target,aspectCorrectedSize(target,dm)||{},{
      fileId:nextFileId,version:Number(target.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,status:"saved",
      customData:Object.assign({},current,{
        dshFileName:detail.name||name,dshSourcePath:detail.path||path,dshSourceMtime:Number(detail.mtime||0),
        dshSourceSize:Number(detail.size||0),dshSourceKind:detail.kind||current.dshSourceKind||"image"
      })
    });
    api.addFiles([{id:nextFileId,dataURL:dataURL,mimeType:mime,created:now,lastRetrieved:now}]);
    api.updateScene({elements:elements.map(function(item){return item===target?updated:item;}),commitToHistory:false});
    post({type:"source-refreshed",token:sceneToken,elementId:target.id,path:detail.path||"",mtime:Number(detail.mtime||0),size:Number(detail.size||0),name:detail.name||name||"图片"});
  }
  function bindManagedImage(detail){if(!api||!detail||!detail.elementId)return;var elements=api.getSceneElements()||[],target=elements.find(function(item){return item&&item.id===detail.elementId&&item.type==="image"&&!item.isDeleted;});if(!target)return;var files=fileObject(api.getFiles?api.getFiles():{}),oldFile=files[target.fileId],nextFileId=detail.newFileId||target.fileId,now=Date.now();if(oldFile&&nextFileId!==target.fileId)api.addFiles([{id:nextFileId,dataURL:oldFile.dataURL,mimeType:oldFile.mimeType||"image/png",created:now,lastRetrieved:now}]);var updated=elements.map(function(item){if(!item||item.id!==target.id)return item;return Object.assign({},item,{fileId:nextFileId,customData:Object.assign({},item.customData||{},{dshFileName:detail.name,dshSourcePath:detail.path,dshSourceMtime:Number(detail.mtime||0),dshSourceSize:Number(detail.size||0),dshSourceKind:detail.kind||"image",dshManaged:detail.managed!==false}),version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now,status:"saved"});});api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:false});}
  function removeSourceElements(ids,expectedPaths){
    if(!api||!Array.isArray(ids)||!ids.length)return;
    var selected=new Set(ids),now=Date.now(),changed=false;
    var updated=(api.getSceneElements()||[]).map(function(item){
      if(!item||!selected.has(item.id)||item.isDeleted)return item;
      if(expectedPaths&&expectedPaths[item.id]!==((item.customData||{}).dshSourcePath))return item;
      changed=true;
      return Object.assign({},item,{isDeleted:true,version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});
    });
    if(changed)api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:false});
  }
  // Mac 式七色标记（与素材库/Finder 颜色一致），存放在元素 customData.dshTagColor。
  var DSH_TAG_HEX={red:"#ff5f57",orange:"#ff9f0a",yellow:"#ffd60a",green:"#28c840",blue:"#0a84ff",purple:"#bf5af2",gray:"#8e8e93"};
  /* 文档格式默认标记(品牌色,方点区分用户圆点):PS 蓝 / AI 橙 / PDF 红 / SVG 紫。
     存元素 customData.dshTagColor,渲染与用户标记同一套(屏幕空间,不随画布缩放)。 */
  var DSH_FORMAT_TAG_HEX={psd:"#31A8FF",ai:"#FF9A00",pdf:"#E5322D",svg:"#8B5CF6"};
  function docFormatTagOf(kind){var k=String(kind||"").toLowerCase();return DSH_FORMAT_TAG_HEX[k]?k:null;}
  /* 旧元素可能没存 dshSourceKind:按源路径/文件名扩展名推断格式(.psd/.ai/.pdf/.svg)。 */
  function docFormatTagOfElement(item){var cd=item&&item.customData||{};var path=String(cd.dshSourcePath||cd.dshFileName||"");var m=/[.](psd|ai|pdf|svg)$/i.exec(path.trim());if(m)return m[1].toLowerCase();return docFormatTagOf(cd.dshSourceKind);}
  function setCanvasImageTag(ids,color){if(!api||!Array.isArray(ids)||!ids.length)return 0;var all=api.getSceneElements()||[],wanted=Object.create(null);ids.forEach(function(id){wanted[id]=true;});var count=0,now=Date.now();var updated=all.map(function(item){if(!item||item.type!=="image"||!wanted[item.id]||item.isDeleted)return item;var custom=Object.assign({},item.customData||{});if(color)custom.dshTagColor=color;else delete custom.dshTagColor;count++;return Object.assign({},item,{customData:custom,version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});});if(!count)return 0;api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:true});post({type:"tag-images",ids:ids,color:color||"",count:count});return count;}
  function arrangeCanvasImages(detail){if(!api||hydrating)return;
    var sceneToken=window.__dshSceneToken;var order=String(detail&&detail.order||"name"),tag=detail&&detail.tag===undefined?"":String(detail.tag||"");
    var collect=(api.getSceneElements()||[]).filter(function(item){return item&&item.type==="image"&&!item.isDeleted;});
    var images=collect.filter(function(item){var c=item.customData&&item.customData.dshTagColor||"";return tag===""?true:(tag==="none"?!c:c===tag);});
    if(!images.length){post({type:"arranged",count:0,order:order,tag:tag,controlId:detail.controlId,token:sceneToken});return;}
    var files=fileObject(api.getFiles?api.getFiles():{});
    var extOf=function(name){var m=/\.([a-z0-9]+)$/i.exec(String(name||""));return m?m[1].toLowerCase():"";};
    var nameOf=function(item){return item.customData&&item.customData.dshFileName||("画布图片-"+String(item.id||"").slice(-6)+".png");};
    var timeOf=function(item){return Number(item.customData&&item.customData.dshSourceMtime||0);};
    var bytesOf=function(item){return Number(item.customData&&item.customData.dshSourceSize||0);};
    var layout=function(pixelMap){
      if(!api||hydrating||sceneToken!==window.__dshSceneToken)return;
      if(detail.controlId&&Date.now()>detail.deadline)return;
      // 解码像素期间允许编辑。用最新场景写回，保留文本、绘图、层序和新增元素。
      var scene=api.getSceneElements()||[],live=new Map(scene.map(function(item){return [item.id,item];}));
      if(images.some(function(before){
        var item=live.get(before.id);
        return !item||item.isDeleted||item.fileId!==before.fileId||item.versionNonce!==before.versionNonce||item.version!==before.version;
      })){post({type:"error",message:"图片已变动，请重新整理",error:"图片已变动，请重新整理",controlId:detail.controlId,token:sceneToken});return;}
      var sorted=images.slice().sort(order==="time"?function(a,b){return timeOf(b)-timeOf(a);}
        :order==="bytes"?function(a,b){return bytesOf(b)-bytesOf(a)||timeOf(b)-timeOf(a);}
        :order==="type"?function(a,b){var ea=extOf(nameOf(a)),eb=extOf(nameOf(b));return ea===eb?(timeOf(b)-timeOf(a)):(ea<eb?-1:1);}
        :order==="pixels"?function(a,b){return (pixelMap[b.fileId]||0)-(pixelMap[a.fileId]||0)||timeOf(b)-timeOf(a);}
        :function(a,b){return String(nameOf(a)).localeCompare(String(nameOf(b)),"zh-CN",{numeric:true,sensitivity:"base"});});
      var minX=Math.min.apply(null,sorted.map(function(item){return Number(item.x||0);})),bandY=Math.min.apply(null,sorted.map(function(item){return Number(item.y||0);})),positions={};
      // 文件类型排序按扩展名分块：每种格式一个独立网格带，块间留大间隔
      //（约 1.5 行空白），避免不同格式混排在同一片网格里看不出来。
      var groups=[sorted];
      if(order==="type"){
        groups=[];var byExt={},extOrder=[];
        sorted.forEach(function(item){var ext=extOf(nameOf(item));if(!byExt[ext]){byExt[ext]=[];extOrder.push(ext);}byExt[ext].push(item);});
        extOrder.forEach(function(ext){groups.push(byExt[ext]);});
      }
      groups.forEach(function(group){
        var columns=Math.min(5,Math.max(2,Math.ceil(Math.sqrt(group.length*1.35)))),rows=Math.ceil(group.length/columns);
        group.forEach(function(item,index){var ratio=Number(item.width||1)/Math.max(1,Number(item.height||1)),w,h;if(ratio>=1){w=240;h=Math.max(1,Math.round(240/ratio));}else{h=240;w=Math.max(1,Math.round(240*ratio));}var col=index%columns,row=Math.floor(index/columns);positions[item.id]={x:minX+col*300+(240-w)/2,y:bandY+row*320,width:w,height:h};});
        bandY+=rows*320+460;
      });
      var now=Date.now(),updated=scene.map(function(item){var p=item&&positions[item.id];if(!p)return item;return Object.assign({},item,p,{version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:now});});
      api.updateScene({elements:updated,appState:Object.assign({},api.getAppState()||empty),commitToHistory:true});
      setTimeout(function(){if(api&&!hydrating&&sceneToken===window.__dshSceneToken&&typeof api.scrollToContent==="function")api.scrollToContent(updated.filter(function(item){return item&&positions[item.id];}),{fitToContent:true,animate:!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches),duration:185});},80);
      post({type:"arranged",count:sorted.length,order:order,tag:tag,groups:groups.length,controlId:detail.controlId,token:sceneToken});
    };
    if(order!=="pixels"){layout(null);return;}
    // 图片尺寸排序需要真实像素：按 fileId 去重解码一次 dataURL（结果只进局部 map，不写回场景）。
    var unique={},pending=[];
    images.forEach(function(item){if(item.fileId&&!unique[item.fileId]){unique[item.fileId]=true;pending.push(item.fileId);}});
    var pixelMap={},done=0;
    if(!pending.length){layout(pixelMap);return;}
    pending.forEach(function(fid){
      var file=files[fid],apply=function(w,h){pixelMap[fid]=(w||0)*(h||0);if(++done===pending.length)layout(pixelMap);};
      if(!file||!file.dataURL){apply(0,0);return;}
      var probe=new Image();
      probe.onload=function(){apply(probe.naturalWidth,probe.naturalHeight);};
      probe.onerror=function(){apply(0,0);};
      probe.src=file.dataURL;
    });
  }

    var sendSelectionToChat=function(ids){if(!api)return;var wanted=new Set(Array.isArray(ids)?ids:[]),files=fileObject(api.getFiles?api.getFiles():{}),images=(api.getSceneElements?api.getSceneElements():[]).filter(function(item){return item&&item.type==="image"&&!item.isDeleted&&wanted.has(item.id);}).map(function(item,index){var file=files[item.fileId],custom=item.customData||{};return file&&file.dataURL?{dataURL:file.dataURL,name:custom.dshFileName||("canvas-selection-"+(index+1)+"-"+String(item.id).slice(-6)+".png"),width:Math.max(1,Number(item.width||0)),height:Math.max(1,Number(item.height||0)),sourceKind:String(custom.dshSourceKind||"image")} : null;}).filter(Boolean);if(!images.length){post({type:"error",message:"所选图片暂时无法读取，请稍后重试"});return;}var sourceToken=window.__dshSceneToken;var batchId="chat_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);images.forEach(function(image,index){setTimeout(function(){if(sourceToken!==window.__dshSceneToken)return;post({type:"request-send-selection-item",token:sourceToken,batchId:batchId,index:index+1,total:images.length,image:image});},index*90);});};
function Main(){
    var l=useState([]),labels=l[0],setLabels=l[1];
    var cardsState=useState([]),cards=cardsState[0],setCards=cardsState[1],cardsStamp=window.React.useRef("[]");
    syncAutomationCards=function(elements,state){
      var next=automationCards(automationItems,elements,state),stamp=JSON.stringify(next);
      if(cardsStamp.current!==stamp){cardsStamp.current=stamp;setCards(next);}
    };
    var pd=useState([]),pending=pd[0],setPending=pd[1];var pr=window.React.useRef("");
    var tk=useState(0),tick=tk[0],setTick=tk[1];bumpPending=function(){setTick(Date.now());};
    window.React.useEffect(function(){if(!pending.length)return undefined;var t=setInterval(function(){setTick(Date.now());},1000);return function(){clearInterval(t);};},[pending.length]);
    var ed=useState(null),editing=ed[0],setEditing=ed[1];
    var tb=useState(null),toolbar=tb[0],setToolbar=tb[1];
    var ie=useState(null),imageEditor=ie[0],setImageEditor=ie[1];
    updateImageEditorState=setImageEditor;openImageEditorById=function(mode,id){openImageEditor(mode,id);};
    var mo=useState(false),moreOpen=mo[0],setMoreOpen=mo[1];
    /* 选区变化/移动时自动收起"更多"菜单 */
    window.React.useEffect(function(){setMoreOpen(false);},[toolbar]);
    var barRef=window.React.useRef(null),sceneRef=window.React.useRef(null);
    var viewport=useState({width:window.innerWidth,height:window.innerHeight}),view=viewport[0],setView=viewport[1];
    var roomy=view.width>=630;
    var blank=useState(false),showBlank=blank[0],setBlank=blank[1];
    var propState=useState(""),propertiesFor=propState[0],setPropertiesFor=propState[1];
    var selectionKey=toolbar?toolbar.ids.join("|"):"";
    useEffect(function(){setPropertiesFor("");},[selectionKey]);
    var showProperties=!!selectionKey&&propertiesFor===selectionKey;
    var toggleProperties=function(){setPropertiesFor(showProperties?"":selectionKey);};
    useEffect(function(){
      var previous={width:window.innerWidth,height:window.innerHeight},frame=0;
      var resize=function(){
        if(frame)return;
        frame=window.requestAnimationFrame(function(){
          frame=0;
          var next={width:window.innerWidth,height:window.innerHeight};
          if(!next.width||!next.height||next.width===previous.width&&next.height===previous.height)return;
          var state=api&&api.getAppState();
          if(previous.width&&previous.height&&!hydrating&&state&&!state.draggingElement&&!state.editingElement&&!state.isResizing){
            var viewport=resizedViewport(api.getSceneElements(),state,previous.width,previous.height,next.width,next.height);
            if(viewport)api.updateScene({appState:viewport,commitToHistory:false});
          }
          previous=next;setView(next);
        });
      };
      window.addEventListener("resize",resize);
      return function(){if(frame)window.cancelAnimationFrame(frame);if(window.removeEventListener)window.removeEventListener("resize",resize);};
    },[]);
    useLayoutEffect(function(){
      var bar=barRef.current;if(!toolbar||!bar)return;
      var pos=selectionPlacement(toolbar,view.width,view.height,bar.offsetWidth,bar.offsetHeight);
      bar.style.left=pos.left+"px";bar.style.top=pos.top+"px";
      bar.style.setProperty("--menu-space",pos.space+"px");
      bar.style.setProperty("--menu-inset",Math.min(0,pos.left+bar.offsetWidth-Math.min(264,view.width-18)-9)+"px");
      bar.toggleAttribute("data-above",pos.above);
    },[toolbar,view]);
    useLayoutEffect(function(){
      if(!moreOpen)return;
      post({type:'selection-menu-open',token:window.__dshSceneToken});
      var dismiss=function(e){
        if(e.type==="keydown"){
          if(e.key!=="Escape"||e.isComposing)return;
          e.preventDefault();e.stopImmediatePropagation();
          var toggle=barRef.current&&barRef.current.querySelector(".dsh-more-toggle");
          if(toggle)toggle.focus({preventScroll:true});
        }else if(e.target.closest&&e.target.closest(".dsh-selection-more"))return;
        setMoreOpen(false);
      };
      window.addEventListener("keydown",dismiss,true);window.addEventListener("pointerdown",dismiss,true);
      return function(){window.removeEventListener("keydown",dismiss,true);window.removeEventListener("pointerdown",dismiss,true);};
    },[moreOpen]);
    var lr=window.React.useRef("");
    var tr=window.React.useRef(""),lastSelection=window.React.useRef("");
    var canvasNodeRef=window.React.useRef(null);
    var canvasChangeHandlerRef=window.React.useRef(null);
    var updateLabels=function(elements,appState){
      var data=imageNameLabels(elements,appState,editing&&editing.id);
      updateToolbar(data.toolbar,data.objectCount);
      var next=data.labels,signature=next.map(function(item){return [item.id,item.name,item.displayName,item.left,item.top,item.width,item.fontSize,item.height,item.selected,item.tag,item.fmt].join(":");}).join("|");if(signature!==lr.current){lr.current=signature;setLabels(next);}var pn=data.pending,ps=pn.map(function(p){return [p.id,p.left,p.top,p.width,p.height,p.title,p.subtitle,p.queued,p.startedAt,p.angle].join(":");}).join("|");if(ps!==pr.current){pr.current=ps;setPending(pn);}};
    var updateToolbar=function(next,objectCount){
      var key=next?next.ids.join("|"):"";
      var ids=next?next.ids:[],selection=objectCount!==ids.length?key+"#"+objectCount:key;
      if(selection!==lastSelection.current){
        lastSelection.current=selection;
        var message={type:"image-selection",ids:ids,token:window.__dshSceneToken||""};
        if(objectCount!==ids.length)message.objectCount=objectCount;
        if(!hydrating)post(message);
      }
      var signature=next?[key,next.left,next.top,next.bottom,next.singleName,next.singleKind,next.bridge&&next.bridge.jobId].join(":"):"";
      if(signature!==tr.current){tr.current=signature;setToolbar(next);}
    };
    requestSceneLoad=function(saved,sceneToken,initialFiles){
      if(sceneToken!==window.__dshSceneToken)return;
      setBlank(false);
      var elements=(saved.elements||[]).filter(function(item){return item&&item.id!=="dsh_theme_backdrop"&&!(item.customData&&item.customData.dshChatGen&&item.customData.dshChatGenState==="processing");}).map(function(item,itemIndex){var normalized=Object.assign({},item,{index:item.index||("a"+itemIndex)});if(item.type!=="image")return normalized;return Object.assign({strokeColor:"transparent",backgroundColor:"transparent",fillStyle:"solid",strokeWidth:1,strokeStyle:"solid",roughness:0,opacity:100,frameId:null,status:"saved",scale:[1,1]},normalized,{status:item.status||"saved",scale:Array.isArray(item.scale)?item.scale:[1,1],frameId:item.frameId||null});});
      var now=Date.now(),files={},usedFileIds={};
      elements.forEach(function(item){if(item&&item.type==="image"&&!item.isDeleted&&item.fileId)usedFileIds[item.fileId]=true;});
      if(saved.files)Object.keys(saved.files).forEach(function(k){if(!usedFileIds[k])return;var v=saved.files[k]||{};if(v.dataURL)files[k]={id:v.id||k,dataURL:v.dataURL,mimeType:v.mimeType||"image/png",created:v.created||now,lastRetrieved:now};});
      var targetAppState=Object.assign({},empty,saved.appState||{});
      if(window.ExcalidrawLib&&typeof window.ExcalidrawLib.convertToExcalidrawElements==="function")elements=window.ExcalidrawLib.convertToExcalidrawElements(elements,{regenerateIds:false});
      if(window.ExcalidrawLib&&typeof window.ExcalidrawLib.restore==="function"){
        var restored=window.ExcalidrawLib.restore({elements:elements,appState:targetAppState,files:files},api&&api.getAppState?api.getAppState():null,null);
        elements=restored.elements||elements;targetAppState=restored.appState||targetAppState;files=fileObject(restored.files||files);
      }
      savedPaper=saved.appState&&saved.appState.viewBackgroundColor||"#ffffff";
      targetAppState.viewBackgroundColor=canvasDefaultBackground;
      targetAppState.theme=systemDark?"dark":"light";
      // Excalidraw fills missing appState fields from the previous project.
      // Only retain explicitly saved selections that still exist in this scene.
      var savedSelection=saved.appState&&saved.appState.selectedElementIds||{};
      targetAppState.selectedElementIds={};
      elements.forEach(function(item){
        if(!item.isDeleted&&savedSelection[item.id])targetAppState.selectedElementIds[item.id]=true;
      });
      targetAppState.selectedGroupIds={};
      targetAppState.editingGroupId=null;
      if(!elements.length){
        targetAppState.scrollX=0;targetAppState.scrollY=0;targetAppState.zoom={value:1};
      }
      importGrid=null;
      targetAppState.openMenu=null;
      targetAppState.openPopup=null;
      targetAppState.openSidebar=null;
      targetAppState.openDialog=null;
      targetAppState.contextMenu=null;
      targetAppState.showWelcomeScreen=false;
      // Tool/pan modes are transient interaction state, not project content.
      targetAppState.activeTool={type:"selection",customType:null,locked:false,lastActiveTool:null};
      targetAppState.viewModeEnabled=false;
      targetAppState.collaborators=new Map();
      cancelCanvasChange();
      hydrating=true;expectedElements=elements.filter(function(item){return item&&!item.isDeleted;}).length;
      if(!api)throw new Error("画布尚未就绪");
      if(typeof api.resetScene==="function")api.resetScene();else api.updateScene({elements:[],appState:empty});
      setTimeout(function(){
        if(sceneToken!==window.__dshSceneToken)return;
        if(Object.keys(files).length&&typeof api.addFiles==="function")api.addFiles(Object.keys(files).map(function(k){return files[k];}));
        setTimeout(function(){
          if(sceneToken!==window.__dshSceneToken)return;
          // resetScene clears undo history but does not resume its recorder.
          // Start at this restored scene, never the transient empty canvas.
          if(api.history&&typeof api.history.clear==="function")api.history.clear();
          api.updateScene({elements:elements,appState:targetAppState,commitToHistory:true});
          updateLabels(elements,targetAppState);
          setTimeout(function(){if(sceneToken!==window.__dshSceneToken)return;repairPsdAspectRatios().catch(function(err){if(sceneToken===window.__dshSceneToken)post({type:"error",message:"PSD 比例修复失败: "+String(err&&err.message||err)});});},120);
          setTimeout(function(){
            if(sceneToken!==window.__dshSceneToken)return;
            var sceneElements=api&&api.getSceneElements?api.getSceneElements():[];var sceneFiles=api&&api.getFiles?fileObject(api.getFiles()):{};
            if(sceneElements.length===expectedElements&&sceneElements.length&&typeof api.scrollToContent==="function"){
              var initialView=resizedViewport(sceneElements,{zoom:{value:1},scrollX:0,scrollY:0},Infinity,Infinity,window.innerWidth,window.innerHeight);
              if(initialView)api.updateScene({appState:initialView,commitToHistory:false});
              else api.scrollToContent(sceneElements,{fitToContent:true,animate:false});
            }
            var diagRoot=document.getElementById("ex-root"),diagCanvas=diagRoot?diagRoot.querySelectorAll("canvas").length:0,diagButtons=diagRoot?diagRoot.querySelectorAll("button").length:0;
            if(sceneElements.length===expectedElements){
              hydrating=false;
              setBlank(!sceneElements.length);
              var loaded=serialize(sceneElements,api.getAppState?api.getAppState():saved.appState,sceneFiles);
              resetSentCanvasFiles(loaded.files);
              post({type:"loaded",token:sceneToken,snapshot:initialFiles?canvasFileDelta(loaded,initialFiles,false):loaded});
            }
            if(lastRuntimeError||sceneElements.length!==expectedElements)post({type:"diagnostic",token:sceneToken,elements:sceneElements.length,files:Object.keys(sceneFiles).length,expected:expectedElements,dom:(diagRoot&&diagRoot.querySelectorAll("*").length||0),canvas:diagCanvas,buttons:diagButtons,error:lastRuntimeError});
          },250);
        },80);
      },0);
    };
    // Install once per mount. Registering inside the render body accumulated a
    // capture handler on every label/selection update and slowed all later clicks.
    useEffect(function(){
    var onMaterialMenuClick=function(e){
      try{
        if(onObjectPngMenuClick(e))return;
        var node=e.target,hit=null;
        // Never read body/html textContent: srcdoc contains the vendor scripts.
        while(node&&node!==document&&node!==document.body&&node!==document.documentElement){var t=(node.textContent||'').trim();if(t==='添加到素材库中'||t==='添加到素材库'){hit=node;break;}node=node.parentNode;}
        if(!hit)return;
        e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==='function')e.stopImmediatePropagation();
        var sel=(api&&api.getSceneElements?api.getSceneElements():[]).filter(function(x){return x&&x.type==='image'&&!x.isDeleted&&api.getAppState&&api.getAppState().selectedElementIds&&api.getAppState().selectedElementIds[x.id];});
        var files=fileObject(api.getFiles?api.getFiles():{});
        var payload=sel.map(function(x){var f=files[x.fileId];return f&&f.dataURL?{name:(x.customData&&x.customData.dshFileName)||('素材-'+String(x.id).slice(-6)+'.png'),dataURL:f.dataURL}:null;}).filter(Boolean);
        if(payload.length){post({type:'save-to-materials',items:payload,source:'context-menu'});if(api&&api.updateScene)api.updateScene({appState:Object.assign({},api.getAppState()||empty,{openMenu:null,contextMenu:null})});}
      }catch(err){}
    };
    document.addEventListener('click',onMaterialMenuClick,true);
    return function(){document.removeEventListener('click',onMaterialMenuClick,true);};
    },[]);
    // During a pan all visible badges move by the same offset. Translate
    // the overlay once per frame and reconcile visible items after settling.
    var labelLayer=window.React.useRef(null),labelView=window.React.useRef(null);
    var labelTimer=window.React.useRef(0);
    useEffect(function(){return function(){clearTimeout(labelTimer.current);};},[]);
    function positionLabels(el,st,moving){
      var layer=labelLayer.current,board=sceneRef.current,last=labelView.current;
      var x=Number(st.scrollX)||0,y=Number(st.scrollY)||0,z=Number(st.zoom&&st.zoom.value)||1;
      var token=window.__dshSceneToken;
      var shifting=last&&last.token===token&&(x!==last.x||y!==last.y||z!==last.z);
      if(labelTimer.current){clearTimeout(labelTimer.current);labelTimer.current=0;}
      function settle(){
        if(layer&&layer.style.transform){layer.style.transform="";layer.style.overflow="";}
        labelView.current={x:x,y:y,z:z,token:token};
        if(board)board.classList.toggle("dsh-moving",!!moving);
        if(!moving)updateLabels(el,st);
      }
      if(!layer||!board||!shifting||moving||hydrating||editing||automationItems.length||pending.length||!lr.current){
        settle();return;
      }
      var zooming=z!==last.z;
      board.classList.toggle("dsh-moving",zooming);
      if(!zooming){
        layer.style.overflow="visible";
        layer.style.transform="translate3d("+Math.round((x-last.x)*z)+"px,"+Math.round((y-last.y)*z)+"px,0)";
      }
      labelTimer.current=setTimeout(function(){
        labelTimer.current=0;
        if(token===window.__dshSceneToken&&!hydrating)settle();
      },96);
    }
    var onCanvasChange=function(el,st,fl){
      if(showBlank&&!hydrating&&(el.length||st&&st.activeTool&&st.activeTool.type!=="selection"))setBlank(false);
      var moving=st&&(st.selectedElementsAreBeingDragged||st.isResizing||st.isRotating||st.selectionElement||st.shouldCacheIgnoreZoom);
      if(sceneRef.current)updateCanvasDots(sceneRef.current,st);
      if(automationItems.length)syncAutomationCards(el,st||empty);
      positionLabels(el,st||empty,moving);
      // requestSceneLoad emits loaded only after the complete scene has been restored.
      // Never serialize or publish a partial scene from an intermediate onChange.
      scheduleCanvasChange(el,st,fl);
    };
    var commitName=function(){if(!editing)return;var next=renameCanvasImage(editing.id,editing.value);setEditing(null);if(next)post({type:"name-edited",name:next});};
    var openImageEditor=function(mode,id){if(!api)return;var target=(api.getSceneElements()||[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId];if(!target||!file||!file.dataURL){post({type:"error",message:"当前图片数据不可用"});return;}var custom=target.customData||{},item={mode:mode,id:id,fileId:target.fileId,name:custom.dshFileName||("画布图片-"+String(id).slice(-6)+".png"),dataURL:file.dataURL,width:0,height:0,sourcePath:custom.dshSourcePath||"",editRootPath:custom.dshEditRootPath||"",editHistory:Array.isArray(custom.dshEditHistory)?custom.dshEditHistory:[],editDepth:Number(custom.dshEditDepth||0),busy:false,error:""};setImageEditor(item);var probe=new Image();probe.onload=function(){setImageEditor(function(current){return current&&current.id===id?Object.assign({},current,{width:probe.naturalWidth||1,height:probe.naturalHeight||1}):current;});};probe.src=file.dataURL;};

    var openInPhotoshop=function(id){if(!api)return;var target=(api.getSceneElements()||[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId];if(!target||!file||!file.dataURL){post({type:"error",message:"当前图片数据不可用"});return;}var custom=target.customData||{};post({type:"request-photoshop-edit",elementId:id,fileId:target.fileId,name:custom.dshFileName||("画布图片-"+String(id).slice(-6)+".png"),sourcePath:custom.dshSourcePath||"",sourceKind:custom.dshSourceKind||"image",dataURL:file.dataURL});};
    var openInIllustrator=function(id){if(!api)return;var target=(api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),custom=target&&target.customData||{},kind=String(custom.dshSourceKind||"");if(!target||!custom.dshSourcePath){post({type:"error",message:"Illustrator 编辑需要源文件（该图片没有关联的磁盘源，如为粘贴图请先归档）"});return;}post({type:"request-illustrator-edit",elementId:id,name:custom.dshFileName||("画布文件-"+String(id).slice(-6)),sourcePath:custom.dshSourcePath,sourceKind:kind});};
    /* Adobe 桥接「返回 Ps/Ai」：把所选图片交给父页面写入项目 ADOBE桥接/发件箱（有源文件传路径，无源文件传 dataURL 先落盘）。
       customData.dshBridge 是收件时打的印（jobId/app/layer），host 据此解析出处并让 PS/AI 面板原位置入。协议：adobe-bridge/PROTOCOL.md */
    var requestBridgeReturn=function(ids,app){if(!api||!Array.isArray(ids)||!ids.length)return;var wanted={};ids.forEach(function(id){wanted[id]=true;});var files=fileObject(api.getFiles?api.getFiles():{}),items=[];(api.getSceneElements()||[]).forEach(function(item){if(!item||item.type!=="image"||item.isDeleted||!wanted[item.id])return;var custom=item.customData||{},file=files[item.fileId],sourcePath=String(custom.dshSourcePath||"");if(!sourcePath&&!(file&&file.dataURL))return;items.push({elementId:item.id,fileId:item.fileId,name:custom.dshFileName||("画布图片-"+String(item.id).slice(-6)+".png"),sourcePath:sourcePath,sourceKind:custom.dshSourceKind||"image",dataURL:sourcePath?"":file.dataURL,bridge:custom.dshBridge||null});});if(!items.length){post({type:"error",message:"所选图片没有可返回的数据"});return;}post({type:"request-bridge-return",app:app,items:items});};
    var requestVectorize=function(id,vectorMode){if(!api)return;var target=(api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId],custom=target&&target.customData||{},kind=String(custom.dshSourceKind||"image"),mimeMatch=String(file&&file.dataURL||"").match(/^data:([^;]+);base64,/i),mime=mimeMatch?String(mimeMatch[1]).toLowerCase():"",rasterMime=["image/png","image/jpeg","image/jpg","image/webp","image/gif","image/avif","image/bmp"].indexOf(mime)>=0;if(!target||!file||!file.dataURL||["image","psd"].indexOf(kind)<0||!rasterMime){post({type:"error",message:"当前图片不适合转矢量，请选择 PNG/JPG/WebP 等栅格图片"});return;}post({type:"request-vectorize",elementId:id,fileId:target.fileId,name:custom.dshFileName||("画布图片-"+String(id).slice(-6)+".png"),sourcePath:custom.dshSourcePath||"",imageData:file.dataURL,vectorMode:vectorMode||"flat"});};
    var requestTextRebuild=function(id){if(!api)return;var target=(api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId];if(!target||!file||!file.dataURL){post({type:"error",message:"当前图片数据不可用"});return;}var custom=target.customData||{};post({type:"request-text-rebuild",elementId:id,fileId:target.fileId,name:custom.dshFileName||("画布图片-"+String(id).slice(-6)+".png"),sourcePath:custom.dshSourcePath||"",imageData:file.dataURL});};
    var materialPayloadForSelection=function(ids){if(!api)return[];var wanted=new Set(Array.isArray(ids)?ids:[]),files=fileObject(api.getFiles?api.getFiles():{});return (api.getSceneElements?api.getSceneElements():[]).filter(function(item){return item&&item.type==="image"&&!item.isDeleted&&wanted.has(item.id);}).map(function(item,index){var file=files[item.fileId],custom=item.customData||{};return file&&file.dataURL?{dataURL:file.dataURL,name:custom.dshFileName||("画布素材-"+(index+1)+"-"+String(item.id).slice(-6)+".png")}:null;}).filter(Boolean);};
    var saveSelectionToMaterials=function(ids){var items=materialPayloadForSelection(ids);if(items.length)post({type:"save-to-materials",items:items,source:"selection-toolbar"});else post({type:"error",message:"所选图片暂时无法读取"});};
    var beginMaterialDrag=function(ids,event){var items=materialPayloadForSelection(ids);if(!items.length)return;if(event&&event.dataTransfer){event.dataTransfer.effectAllowed="copy";event.dataTransfer.setData("application/x-dsh-canvas-image",JSON.stringify({count:items.length}));event.dataTransfer.setData("text/plain",items.length===1?items[0].name:(items.length+" 张画布图片"));}post({type:"material-drag-start",items:items});};
    var requestLayeredImage=function(id){if(!api)return;var target=(api.getSceneElements()||[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId],custom=target&&target.customData||{};if(!target||!file||!file.dataURL){post({type:"error",message:"当前图片数据不可用"});return;}post({type:"request-layered-image",elementId:id,name:custom.dshFileName||"画布图片.png",imageData:file.dataURL,sourcePath:custom.dshSourcePath||""});};
    var requestBackgroundRemoval=function(id){if(!api)return;var target=(api.getSceneElements()||[]).find(function(item){return item&&item.id===id&&item.type==="image"&&!item.isDeleted;}),files=fileObject(api.getFiles?api.getFiles():{}),file=target&&files[target.fileId];if(!target||!file||!file.dataURL){post({type:"error",message:"当前图片数据不可用"});return;}try{var custom=target.customData||{},job=createEditPlaceholder({id:id},"本地 rembg · birefnet-general-lite · 首次使用自动准备"),name=custom.dshFileName||("画布图片-"+String(id).slice(-6)+".png");post({type:"request-remove-background",requestId:job.requestId,placeholderId:job.placeholderId,elementId:id,fileId:target.fileId,name:name,imageData:file.dataURL,imagePath:custom.dshSourcePath||""});}catch(err){post({type:"error",message:String(err&&err.message||err)});}};
    var submitImageEdit=function(payload){if(!imageEditor||imageEditor.busy)return;try{var job=createEditPlaceholder(imageEditor),request=Object.assign({},imageEditor);setImageEditor(null);var posEl=(api&&api.getSceneElements?api.getSceneElements():[]).find(function(item){return item&&item.id===request.id;})||null;post({type:"request-image-edit",requestId:job.requestId,placeholderId:job.placeholderId,elementId:request.id,fileId:request.fileId,name:request.name,imageData:request.dataURL,imagePath:request.sourcePath,editRootPath:request.editRootPath,editHistory:request.editHistory,editDepth:request.editDepth,mode:request.mode,prompt:payload.prompt,maskData:payload.maskData,width:request.width,height:request.height,atX:posEl?posEl.x:undefined,atY:posEl?posEl.y:undefined});}catch(err){setImageEditor(Object.assign({},imageEditor,{busy:false,error:String(err&&err.message||err)}));}};
    var eraseAction=toolbar&&toolbar.count===1?selectionButton('erase','擦除',{'aria-label':'智能擦除',className:'dsh-selection-action',title:'画笔涂抹后智能擦除',onClick:function(){openImageEditor('erase',toolbar.ids[0]);}}):null;
    var original=toolbar&&toolbar.bridge;
    var originalPs=original&&original.jobId&&original.app==='photoshop'&&/[.]psd$/i.test(original.document);
    var originalAi=original&&original.jobId&&original.app==='illustrator'&&/[.]ai$/i.test(original.document);
    function sourceAction(ps){
      return selectionButton(ps?'Ps':'Ai','源稿',{'aria-label':ps?'打开源 PSD':'打开源 AI',
        className:'dsh-selection-action '+(ps?'dsh-photoshop':'dsh-illustrator'),title:'打开源稿 '+original.document+'，修改后可重新取图',
        onClick:function(){if(!hydrating)post({type:'open-adobe-original',token:window.__dshSceneToken||'',app:original.app,jobId:original.jobId});}});
    }
    var layersAction=toolbar&&toolbar.count===1&&(toolbar.singleKind||"image")==="image"?selectionButton('layers','拆层',{'aria-label':'图片拆层',className:'dsh-selection-action dsh-layered-image-action',title:'拆分图片为独立图层，导出 AI、PSD 或 SVG',onClick:function(){requestLayeredImage(toolbar.ids[0]);}}):null;
    var batchAction=toolbar?selectionButton('batch','批处理',{className:'dsh-selection-action dsh-batch',title:'批处理所选图片',onClick:function(){if(!hydrating)post({type:'open-batch',token:window.__dshSceneToken||'',ids:toolbar.ids});}}):null;
    var chatAction=toolbar?selectionButton('chat','附到聊天',{'aria-label':'附到聊天输入框',className:'dsh-selection-action',title:'先添加到聊天输入框，确认后再发送',onClick:function(){sendSelectionToChat(toolbar.ids);}}):null;
    var psAction=toolbar&&(originalPs?sourceAction(true):toolbar.count===1?selectionButton('Ps',toolbar.singleKind==='psd'?'打开 PSD':'Ps 编辑',{'aria-label':toolbar.singleKind==='psd'?'打开 PSD':'Ps 编辑',className:'dsh-selection-action dsh-photoshop',title:toolbar.singleKind==='psd'?'在 Photoshop 中打开 PSD 原文件':'在 Photoshop 中打开链接文件；保存后自动刷新画布',onClick:function(){openInPhotoshop(toolbar.ids[0]);}}):null);
    var aiAction=toolbar&&(originalAi?sourceAction(false):toolbar.count===1?selectionButton('Ai','Ai 编辑',{'aria-label':'AI 编辑',className:'dsh-selection-action dsh-illustrator',title:'在 Adobe Illustrator 中打开原文件，保存后刷新画布',onClick:function(){openInIllustrator(toolbar.ids[0]);}}):null);
    var directChat=view.width>=525||toolbar&&toolbar.count>1;
    var directAdobe=view.width>=312;

    canvasChangeHandlerRef.current=onCanvasChange;
    if(!canvasNodeRef.current)canvasNodeRef.current=window.React.createElement(window.ExcalidrawLib.Excalidraw,{excalidrawAPI:function(a){api=a;if(!ready){ready=true;post({type:"ready"})}},initialData:{elements:[],appState:empty,files:{}},onChange:function(el,st,fl){if(canvasChangeHandlerRef.current)canvasChangeHandlerRef.current(el,st,fl);},viewModeEnabled:false,zenModeEnabled:false,langCode:"zh-CN"});
    return window.React.createElement('div',{className:toolbar&&!showProperties?'dsh-photo-mode':'',style:{position:'absolute',inset:0}},
      window.React.createElement('div',{ref:sceneRef,style:{position:'absolute',inset:0}},canvasNodeRef.current),
      showBlank&&!hydrating?window.React.createElement("section",{className:"dsh-blank-guide","aria-label":"开始编辑"},
        window.React.createElement("svg",{viewBox:"0 0 24 24",width:26,height:26,fill:"none",stroke:"currentColor",strokeWidth:1.6,strokeLinejoin:"round",strokeLinecap:"round","aria-hidden":true},
          window.React.createElement("path",{d:"M13 4H5Q3 4 3 6V18Q3 20 5 20H19Q21 20 21 18V11M3 17L9 11L13 15L16 12L21 17M16 5H22M19 2V8M9 8h.1"})),
        window.React.createElement("strong",null,"拖入或粘贴设计稿"),
        window.React.createElement("p",null,"也可以用上方工具直接绘制"),
        window.React.createElement("button",{type:"button",onClick:function(){post({type:"choose-design-file",token:window.__dshSceneToken});}},"选择文件"),
        window.React.createElement("button",{type:"button",onClick:function(){setBlank(false);api.setActiveTool({type:"text"});post({type:"hint",message:"点击画布放置文字，按 Esc 结束编辑",token:window.__dshSceneToken});}},"添加文字"),
        window.React.createElement("button",{type:"button","aria-label":"隐藏起步提示",onClick:function(){setBlank(false);}},"×")
      ):null,
      window.React.createElement('div',{className:'dsh-name-layer',ref:labelLayer},cards.map(renderAutomationCard),pending.map(renderPending),labels.filter(function(item){return (editing&&editing.id===item.id)||item.selected||item.tag||item.fmt;}).map(function(item){var inputWidth=Math.max(190,item.width);var labelStyle={left:Math.max(6,Math.min(window.innerWidth-inputWidth-12,item.left))+'px',top:Math.max(102,Math.min(window.innerHeight-6,item.top))+'px',width:inputWidth+'px',minWidth:item.minWidth+'px',maxWidth:item.maxWidth+'px',height:item.height+'px',padding:'3px '+item.paddingX+'px',fontSize:item.fontSize+'px',lineHeight:Math.max(10,item.height-6)+'px',borderRadius:Math.max(4,Math.round(6*item.fontSize/11))+'px',transform:'translateY(-'+item.offsetY+'px)'};return editing&&editing.id===item.id
        ?window.React.createElement('input',{key:item.id,className:'dsh-image-name-input',style:labelStyle,autoFocus:true,value:editing.value,spellCheck:false,onPointerDown:function(e){e.stopPropagation()},onChange:function(e){setEditing({id:item.id,value:e.target.value})},onBlur:commitName,onKeyDown:function(e){e.stopPropagation();if(e.nativeEvent&&e.nativeEvent.isComposing)return;if(e.key==='Enter')commitName();else if(e.key==='Escape')setEditing(null)}})
        :item.selected
        ?window.React.createElement('div',{key:item.id,className:'dsh-image-name-plain',draggable:true,style:{left:Math.max(5,item.left)+'px',top:item.top+'px',transform:'translateY(-'+item.offsetY+'px)',maxWidth:Math.min(item.width,Math.max(54,window.innerWidth-item.left-18))+'px'},tabIndex:0,onKeyDown:function(e){if(e.key==='Enter'||e.key==='F2'){e.preventDefault();e.stopPropagation();setEditing({id:item.id,value:item.displayName});}},title:'拖到右侧素材库；双击修改文件名：'+item.name,onDragStart:function(e){e.stopPropagation();beginMaterialDrag((api&&api.getAppState&&Object.keys(api.getAppState().selectedElementIds||{}))||[item.id],e);},onDragEnd:function(){post({type:'material-drag-end'});},onDoubleClick:function(e){e.preventDefault();e.stopPropagation();setEditing({id:item.id,value:displayImageName(item.name)})}},(item.fmt?window.React.createElement('span',{className:'dsh-image-tag-dot',style:{background:DSH_FORMAT_TAG_HEX[item.fmt],borderRadius:'2px',width:item.dotSize+'px',height:item.dotSize+'px',borderWidth:item.dotBorder+'px'}}):null),
            (item.tag?window.React.createElement('span',{className:'dsh-image-tag-dot',style:{background:DSH_TAG_HEX[item.tag]||'#888',borderRadius:'50%',width:item.dotSize+'px',height:item.dotSize+'px',borderWidth:item.dotBorder+'px'}}):null),item.displayName)
        :(function(){var csz=item.cornerSize,cbd=item.cornerBorder,ctop=(item.top-Math.round(csz*1.4))+'px';return window.React.createElement(window.React.Fragment,{key:item.id},
            item.fmt?window.React.createElement('span',{className:'dsh-image-tag-corner dsh-format-badge',style:{left:item.left+'px',top:(item.top-22)+'px'}},item.fmt.toUpperCase()):null,
            item.tag?window.React.createElement('span',{className:'dsh-image-tag-corner',style:{left:(item.left+(item.fmt?39:0))+'px',top:ctop,width:csz+'px',height:csz+'px',borderWidth:cbd+'px',borderRadius:'50%',background:DSH_TAG_HEX[item.tag]||'#888'}}):null);})();}),toolbar?window.React.createElement('div',{ref:barRef,className:'dsh-selection-toolbar',role:'group','aria-label':'图片操作',onPointerDown:function(e){e.stopPropagation();},onClick:function(e){e.stopPropagation();}},
        toolbar.count>1?window.React.createElement('span',{className:'dsh-selection-count'},'已选 '+toolbar.count+' 张'):null,
        toolbar.count>1?window.React.createElement('span',{className:'dsh-selection-divider'}):null,
        toolbar.count>1?batchAction:null,
        toolbar.count===1?selectionButton('edit','AI 改图',{'aria-label':'编辑图片',className:'dsh-selection-action dsh-primary',title:'描述修改需求，使用已设置的图像模型生成新图',onClick:function(){openImageEditor('edit',toolbar.ids[0]);}}):null,
        toolbar.count===1?selectionButton('cut','去背景',{'aria-label':'去除背景',className:'dsh-selection-action',title:'本地 rembg birefnet-general-lite 去除背景；首次使用自动准备环境和模型',onClick:function(){requestBackgroundRemoval(toolbar.ids[0]);}}):null,
        toolbar.count===1&&["image","psd"].indexOf(toolbar.singleKind||"image")>=0?selectionButton('text','改文字',{'aria-label':'编辑文字',className:'dsh-selection-action dsh-text-rebuild-action',title:'框选后由当前聊天模型理解文字，并生成可在 Photoshop 中继续编辑的 PSD',onClick:function(){requestTextRebuild(toolbar.ids[0]);}}):null,
        roomy?eraseAction:null,
        roomy?layersAction:null,
        directChat?chatAction:null,
        toolbar.count===1&&directAdobe?window.React.createElement('span',{className:'dsh-selection-divider'}):null,
        directAdobe?psAction:null,
        directAdobe?aiAction:null,
        window.React.createElement('div',{className:'dsh-selection-more'},
          selectionButton('more','更多',{'aria-label':'更多',className:'dsh-selection-action dsh-more-toggle',title:'更多操作','aria-expanded':moreOpen,'aria-controls':moreOpen?'dsh-selection-menu':undefined,onClick:function(e){e.stopPropagation();setMoreOpen(!moreOpen);}}),
          moreOpen?window.React.createElement('div',{className:'dsh-selection-menu',id:'dsh-selection-menu',role:'group','aria-label':'更多操作',onWheel:function(e){e.stopPropagation();},onClick:function(e){e.stopPropagation();setMoreOpen(false);}},
            !directChat?chatAction:null,
            toolbar.count===1?batchAction:null,
            !directAdobe?psAction:null,
            !directAdobe?aiAction:null,
            originalPs||originalAi?selectionButton(originalPs?'Ps':'Ai','编辑提取图',{className:'dsh-selection-action',title:'单独编辑画布中的 PNG，保存后刷新预览',onClick:function(){(originalPs?openInPhotoshop:openInIllustrator)(toolbar.ids[0]);}}):null,
            window.React.createElement('div',{className:'dsh-tag-palette',title:'Mac 式颜色标记：整理画布时可按颜色筛选',onClick:function(e){e.stopPropagation();}},
              window.React.createElement('span',{style:{color:'var(--dsh-fg-muted,#94a3b8)',font:'600 11px/1 ui-rounded,"SF Pro Rounded",sans-serif',whiteSpace:'nowrap'}},'标记'),
              Object.keys(DSH_TAG_HEX).map(function(color){return window.React.createElement('button',{key:color,className:'dsh-tag-dot-btn',style:{background:DSH_TAG_HEX[color]},title:'标记为'+({red:'红色',orange:'橙色',yellow:'黄色',green:'绿色',blue:'蓝色',purple:'紫色',gray:'灰色'})[color],onClick:function(e){e.stopPropagation();setCanvasImageTag(toolbar.ids,color);setMoreOpen(false);}});}),
              window.React.createElement('button',{className:'dsh-selection-action',style:{height:'22px',fontSize:'11px',lineHeight:'22px'},title:'清除选中图片的颜色标记',onClick:function(e){e.stopPropagation();setCanvasImageTag(toolbar.ids,'');setMoreOpen(false);}},'清除')
            ),
            !roomy?eraseAction:null,
            !roomy?layersAction:null,
            selectionButton('materials','加入素材库',{'aria-label':'加入素材库',className:'dsh-selection-action dsh-material-drag-action',draggable:true,title:'点击保存；也可按住拖到右侧素材库',onDragStart:function(e){e.stopPropagation();beginMaterialDrag(toolbar.ids,e);},onDragEnd:function(){post({type:'material-drag-end'});},onClick:function(){saveSelectionToMaterials(toolbar.ids);}}),
            toolbar.count===1&&["image","psd"].indexOf(toolbar.singleKind||"image")>=0?selectionButton('vector','结构矢量',{'aria-label':'结构矢量',className:'dsh-selection-action',title:'扁平稿专用：限色、去毛刺后生成结构化 SVG，原图不会被覆盖',onClick:function(){requestVectorize(toolbar.ids[0],"flat");}}):null,
            selectionButton("settings",showProperties?"收起属性":"图片属性",{className:"dsh-selection-action",onClick:toggleProperties}),
            window.React.createElement('div',{className:'dsh-selection-adobe',role:'group','aria-label':'Adobe 编辑与回传'},
              selectionButton('return','返回 Ps',{'aria-label':'返回 Ps',className:'dsh-selection-action dsh-bridge-ps',title:'返回 Photoshop：直接送回正在运行的 PS——PSD 按图层并入当前文档（文字层可编辑）、其它格式作为图片置入，来自 PS 的内容回到原位；PS 没开时先留在项目 ADOBE桥接/发件箱，打开后在「DSH画布桥接」面板点「并入图层」',onClick:function(){requestBridgeReturn(toolbar.ids,"photoshop");}}),
              selectionButton('return','返回 Ai',{'aria-label':'返回 Ai',className:'dsh-selection-action dsh-bridge-ai',title:'返回 Illustrator：直接送回正在运行的 AI——.ai/.svg 按对象并入当前文档（文字可编辑）、其它格式作为图片置入，来自 AI 的内容回到原位；AI 没开时先留在项目 ADOBE桥接/发件箱',onClick:function(){requestBridgeReturn(toolbar.ids,"illustrator");}})
            ),
            selectionButton('duplicate','复制',{'aria-label':'复制',className:'dsh-selection-action',title:'在画布中创建副本',onClick:function(){duplicateSelectedImages(toolbar.ids);}}),
            toolbar.count===1?selectionButton('edit','重命名',{'aria-label':'重命名',className:'dsh-selection-action',title:'修改图片文件名（不显示扩展名）',onClick:function(){setEditing({id:toolbar.ids[0],value:displayImageName(toolbar.singleName)});}}):null,
            selectionButton('trash','删除',{'aria-label':'删除',className:'dsh-selection-action dsh-danger',title:'从画布移除，可用 ⌘ Z 或 Ctrl Z 撤销',onClick:function(){deleteSelectedImages(toolbar.ids);}}),
          ):null
        ),
      ):null),
      imageEditor?window.React.createElement(ImageEditDialog,{item:imageEditor,onClose:function(){if(!imageEditor.busy)setImageEditor(null);},onSubmit:submitImageEdit}):null
    );
  }
  root.render(window.React.createElement(Main));
  function hideImageInsertionTool(){document.querySelectorAll('[data-testid="toolbar-image"],[aria-label="插入图像"],[aria-label="Insert image"],[title^="插入图像"]').forEach(function(node){node.style.display='none';node.setAttribute('aria-hidden','true');var parent=node.parentElement;if(parent&&parent.children.length<=2&&String(parent.textContent||'').indexOf('插入图像')>=0){parent.style.display='none';}});}
  hideImageInsertionTool();
  if(window.MutationObserver) new MutationObserver(hideImageInsertionTool).observe(document.body,{childList:true,subtree:true});
// 外部拖入是用户明确操作，允许加入；agent 扫描/目录轮询不会触发这里。
// 栅格图自动等比压缩后上板，SVG/PDF/AI 交给宿主复制到项目 assets。
function blobToDataURL(blob){return new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result)};reader.onerror=reject;reader.readAsDataURL(blob);});}
function canvasBlob(canvas,quality){return new Promise(function(resolve,reject){canvas.toBlob(function(blob){if(blob)resolve(blob);else reject(new Error("图片压缩失败"));},"image/webp",quality);});}
function prepareExternalImage(file){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=async function(){
      try{
        var originalW=img.naturalWidth||1,originalH=img.naturalHeight||1,maxSide=3200;
        if(file.size<=1887436&&Math.max(originalW,originalH)<=maxSide){resolve({dataURL:await blobToDataURL(file),dm:{w:originalW,h:originalH},before:file.size,after:file.size});return;}
        var scale=Math.min(1,maxSide/Math.max(originalW,originalH)),w=Math.max(1,Math.round(originalW*scale)),h=Math.max(1,Math.round(originalH*scale));
        var blob=null,quality=.9;
        for(var attempt=0;attempt<8;attempt+=1){
          var canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
          var context=canvas.getContext("2d",{alpha:true});context.drawImage(img,0,0,w,h);
          blob=await canvasBlob(canvas,quality);
          if(blob.size<=1887436)break;
          if(quality>.58)quality-=.1;else{w=Math.max(1,Math.round(w*.82));h=Math.max(1,Math.round(h*.82));}
        }
        if(!blob||blob.size>2097152)throw new Error("图片压缩后仍超过 2MB，请先缩小像素尺寸");
        resolve({dataURL:await blobToDataURL(blob),dm:{w:w,h:h},before:file.size,after:blob.size});
      }catch(err){reject(err)}finally{URL.revokeObjectURL(url)}
    };
    img.onerror=function(){URL.revokeObjectURL(url);reject(new Error("无法读取拖入的图片"));};img.src=url;
  });
}
function uniqueExternalFiles(list){var seen=new Set();return list.filter(function(file){var key=[file.name||"",file.size||0,file.lastModified||0,file.type||""].join("|");if(seen.has(key))return false;seen.add(key);return true;});}
function externalFileKind(file){var name=String(file&&file.name||"");if(!name||name.charAt(0)==="."||name.slice(0,2)==="._")return"";var m=/\.([a-z0-9]+)$/i.exec(name),ext=m?m[1].toLowerCase():"",mime=String(file&&file.type||"").toLowerCase();if(ext==="psd"||mime==="image/vnd.adobe.photoshop")return"psd";if(ext==="svg")return"svg";if(ext==="pdf")return"pdf";if(ext==="ai")return"ai";if(["png","jpg","jpeg","webp","gif","avif","bmp"].indexOf(ext)>=0||(mime.indexOf("image/")===0&&mime!=="image/vnd.adobe.photoshop"))return"image";return"";}
function isSupportedExternalFile(file){return !!externalFileKind(file);}
function transferHas(dt,type){return Array.prototype.indexOf.call(dt&&dt.types||[],type)>=0;}
// Keep a single host upload in flight. Once it has a receipt, rendering the
// preview can overlap the next PSD upload without changing insertion order.
var sourceReceipt=null,activeImport=null,importSerial=0;
function requestDesignPreview(file,kind,token,dataURL,sourcePath,binary){
  return new Promise(function(resolve,reject){
    var requestId="design-"+Date.now()+"-"+Math.random().toString(36).slice(2);
    var timer=setTimeout(function(){finish(null,"读取预览超时，请检查文件或重试");},120000);
    function finish(image,error){
      clearTimeout(timer);
      if(sourceReceipt&&sourceReceipt.requestId===requestId)sourceReceipt=null;
      if(!image||error)reject(new Error(error||"没有收到文件预览"));else resolve(image);
    }
    sourceReceipt={requestId:requestId,token:token,finish:finish};
    // A structured-cloned File shares its backing store, without base64 PSD bytes.
    try{window.parent.postMessage({type:"import-external-file",requestId:requestId,token:token,explicit:true,
      sourcePath:sourcePath,name:file.name,kind:kind,file:binary?file:null,dataURL:dataURL},"*");}
    catch(error){finish(null,error.message);}
  });
}
async function importCanvasFiles(files,token,px,py,ignored){
  var valid=function(){return token&&token===window.__dshSceneToken&&!hydrating&&api;};
  if(!valid())return;
  var total=files.length,failures=[],inserted=[];
  if(!total){post({type:"error",token:token,message:"请选择图片、PSD、AI、SVG 或 PDF 文件"});return;}
  var start=api.getAppState(),job=activeImport={id:++importSerial,token:token,stopped:false};
  var columns=Math.min(5,Math.ceil(Math.sqrt(total*(start.width>start.height?1.6:.72))));
  var pending=null;
  function progress(index,through){
    post({type:"import-progress",token:token,jobId:job.id,index:index+1,through:through+1,total:total,
      name:files[index].name||"图片"});
  }
  function readPsd(file){
    var path=typeof file.path==="string"?file.path:"";
    // A host error can arrive before the previous preview has finished.
    return requestDesignPreview(file,"psd",token,"",path,!path)
      .then(function(image){return {image:image};},function(error){return {error:error};});
  }
  try{
    // A stopped batch drains only files already being processed. Never leave
    // an uploaded PSD unaccounted for, or start a new upload after Stop.
    for(var i=0;i<total&&(!job.stopped||pending);i++){
      if(!valid())return;
      var file=files[i],kind=externalFileKind(file),name=file.name||"图片";
      var meta={name:name,path:"",externalDrop:true};
      progress(i,i);
      try{
        var prepared;
        if(kind==="image")prepared=await prepareExternalImage(file);
        else{
          var image;
          if(kind==="psd"){
            var receipt=await (pending||readPsd(file));
            pending=null;
            if(!valid())return;
            if(receipt.error)throw receipt.error;
            image=receipt.image;
            if(!job.stopped&&i+1<total&&externalFileKind(files[i+1])==="psd"){
              progress(i,i+1);
              pending=readPsd(files[i+1]);
            }
          }else{
            var sourcePath=typeof file.path==="string"?file.path:"";
            var dataURL=sourcePath?"":await blobToDataURL(file);
            if(!valid())return;
            image=await requestDesignPreview(file,kind,token,dataURL,sourcePath,false);
          }
          if(!valid())return;
          if(image.path&&api.getSceneElements().some(function(el){return el.type==="image"&&!el.isDeleted&&el.customData&&automationPathKey(el.customData.dshSourcePath)===automationPathKey(image.path);}))
            throw new Error("文件已在画布上");
          var preview=await toDataURL(image.url);
          prepared={dataURL:preview,dm:await dims2(preview,true)};
          meta={name:image.name,path:image.path,kind:image.kind||kind,mtime:image.mtime,size:image.size,managed:image.managed};
        }
        if(!valid())return;
        var el=addImageDataURL(prepared.dataURL,prepared.dm,Object.assign(meta,{importBatch:true,
          batchIndex:inserted.length,batchTotal:total,batchColumns:columns,
          dropClientX:total===1?px:undefined,dropClientY:total===1?py:undefined}));
        inserted.push(el);
      }catch(error){failures.push(name+"（"+String(error.message||error).slice(0,100)+"）");}
    }
    if(!valid())return;
    // One completed import (including a stopped batch) is a single undo step.
    if(inserted.length)api.updateScene({appState:{},commitToHistory:true});
    var end=api.getAppState();
    if(inserted.length&&api.scrollToContent&&start.scrollX===end.scrollX&&start.scrollY===end.scrollY&&
       (start.zoom||{}).value===(end.zoom||{}).value&&!inserted.every(function(item){return imageInView(item,end);})&&
       !(total===1&&Number.isFinite(px))){
      api.scrollToContent(inserted,{fitToContent:true,fitToViewport:true,viewportZoomFactor:.76,animate:false});
    }
  }finally{
    if(job===activeImport)activeImport=null;
    if(valid())post({type:"import-finished",token:token,jobId:job.id,count:inserted.length,total:total,stopped:job.stopped,
      ignored:ignored||0,failed:failures.length,examples:failures.slice(0,3)});
  }
}
window.addEventListener("dragover",function(e){
  // Browsers can hide FileList until the actual drop event.
  var dt=e.dataTransfer;
  if(transferHas(dt,"Files")||transferHas(dt,"application/x-dsh-material")||(dt&&dt.files&&Array.prototype.some.call(dt.files,isSupportedExternalFile))){
    e.preventDefault();e.stopImmediatePropagation();dt.dropEffect="copy";
  }
},true);
window.addEventListener("drop",function(e){
  var materialRaw=e.dataTransfer&&e.dataTransfer.getData("application/x-dsh-material");
  var files=e.dataTransfer&&e.dataTransfer.files?uniqueExternalFiles(Array.from(e.dataTransfer.files).filter(isSupportedExternalFile)):[];
  if(!materialRaw&&!files.length&&!transferHas(e.dataTransfer,"Files"))return;
  e.preventDefault();e.stopImmediatePropagation();
  var token=window.__dshSceneToken,px=e.clientX,py=e.clientY,ignored=Math.max(0,(e.dataTransfer.files||[]).length-files.length);
  if(!api||hydrating||!token)return;
  insertChain=insertChain.catch(function(){}).then(async function(){
    if(token!==window.__dshSceneToken)return;
    if(materialRaw){
      var material=JSON.parse(materialRaw);
      if(!material||!material.url)throw new Error("素材数据无效");
      var response=await fetch(material.url,{cache:"no-store"});
      if(!response.ok)throw new Error("读取素材失败 HTTP "+response.status);
      var data=await blobToDataURL(await response.blob()),dm=await dims2(data);
      if(token!==window.__dshSceneToken||hydrating)return;
      addImageDataURL(data,dm,{name:material.name||"素材.png",path:material.path||"",size:Number(material.size||0),managed:true,dropClientX:px,dropClientY:py});
      return;
    }
    await importCanvasFiles(files,token,px,py,ignored);
  }).catch(function(err){if(token===window.__dshSceneToken)post({type:"error",token:token,message:"拖入文件失败: "+String(err&&err.message||err)});});
},true);
window.addEventListener("paste",function(e){
  if(e.target&&(e.target.isContentEditable||/^(INPUT|TEXTAREA)$/.test(e.target.tagName)))return;
  var items=e.clipboardData&&e.clipboardData.items?Array.from(e.clipboardData.items):[];
  var files=uniqueExternalFiles(items.map(function(item){return item&&typeof item.getAsFile==="function"?item.getAsFile():null;}).filter(function(file){return file&&String(file.type||"").indexOf("image/")===0;}));
  if(!files.length)return;e.preventDefault();e.stopImmediatePropagation();
  var token=window.__dshSceneToken;
  if(!api||hydrating||!token)return;
  insertChain=insertChain.catch(function(){}).then(async function(){
    for(var i=0;i<files.length;i+=1){
      var file=files[i],prepared=await prepareExternalImage(file);
      if(token!==window.__dshSceneToken||hydrating)return;
      addImageDataURL(prepared.dataURL,prepared.dm,{name:file.name||("剪贴板图片-"+(i+1)+".png"),path:"",externalDrop:true,batchIndex:i,batchTotal:files.length});
    }
  }).catch(function(err){if(token===window.__dshSceneToken)post({type:"error",token:token,message:"粘贴图片失败: "+String(err&&err.message||err)});});
},true);
// ---- Object PNG: shared by selected export and clipboard ----
function selectedPngObjects(){
  if(!api)return [];
  var ids=(api.getAppState()||{}).selectedElementIds||{};
  return (api.getSceneElements()||[]).filter(function(el){return el&&!el.isDeleted&&el.id!=="dsh_theme_backdrop"&&ids[el.id];});
}
function pngBlobDataURL(blob){
  return new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result);};reader.onerror=function(){reject(new Error("读取 PNG 失败"));};reader.readAsDataURL(blob);});
}
function svgLengthPixels(value){
  var match=String(value||"").trim().match(/^([+]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)(?:e[+-]?[0-9]+)?)(px|pt|pc|mm|cm|in|q)?$/i);
  if(!match)return 0;
  var units={px:1,pt:96/72,pc:16,mm:96/25.4,cm:96/2.54,in:96,q:96/101.6};
  return Number(match[1])*(units[String(match[2]||"px").toLowerCase()]||1);
}
async function prepareSvgPng(blob){
  var doc=new DOMParser().parseFromString(await blob.text(),"image/svg+xml"),root=doc.documentElement;
  if(!root||root.localName!=="svg"||doc.querySelector("parsererror"))throw new Error("SVG 文件解析失败");
  var box=String(root.getAttribute("viewBox")||"").trim().split(/[\\s,]+/).map(Number);
  var hasBox=box.length===4&&box.every(Number.isFinite)&&box[2]>0&&box[3]>0;
  var w=svgLengthPixels(root.getAttribute("width")),h=svgLengthPixels(root.getAttribute("height"));
  var ratio=hasBox?box[2]/box[3]:2;
  if(!(w>0))w=h>0?h*ratio:(hasBox?box[2]:300);
  if(!(h>0))h=hasBox?w/ratio:150;
  // Render vector geometry directly at the target resolution. Resizing a PNG
  // decoded from a viewBox-only SVG would just enlarge its 64x150 thumbnail.
  var width=Math.max(1,Math.round(w)),height=Math.max(1,Math.round(h));
  if(!Number.isFinite(width)||!Number.isFinite(height)||width>8192||height>8192||width*height>32000000)throw new Error("SVG 原始画板尺寸超过 PNG 处理上限，请分区导出");
  if(!hasBox)root.setAttribute("viewBox","0 0 "+w+" "+h);
  root.setAttribute("width",String(width));root.setAttribute("height",String(height));
  root.style.setProperty("width",width+"px","important");root.style.setProperty("height",height+"px","important");
  return {blob:new Blob([new XMLSerializer().serializeToString(doc)],{type:"image/svg+xml"}),width:width,height:height};
}
function blobToPngBlob(blob,size){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(blob),img=new Image();
    img.onload=function(){
      try{
        var canvas=document.createElement("canvas");
        canvas.width=size?size.width:Math.max(1,img.naturalWidth||1);canvas.height=size?size.height:Math.max(1,img.naturalHeight||1);
        canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
        canvas.toBlob(function(png){URL.revokeObjectURL(url);png?resolve(png):reject(new Error("PNG 转换失败"));},"image/png");
      }catch(err){URL.revokeObjectURL(url);reject(err);}
    };
    img.onerror=function(){URL.revokeObjectURL(url);reject(new Error("对象预览解码失败"));};
    img.src=url;
  });
}
function renderObjectsPng(elements){
  var exporter=window.ExcalidrawLib&&window.ExcalidrawLib.exportToBlob;
  if(typeof exporter!=="function")return Promise.reject(new Error("当前画布没有 PNG 导出器"));
  var ids={};elements.forEach(function(el){ids[el.id]=true;});
  var withText=elements.concat((api.getSceneElements()||[]).filter(function(el){return el&&!el.isDeleted&&el.type==="text"&&el.containerId&&ids[el.containerId]&&!ids[el.id];}));
  return Promise.resolve(exporter({elements:withText,appState:Object.assign({},api.getAppState()||empty,{exportBackground:false,exportWithDarkMode:false,exportScale:1}),files:fileObject(api.getFiles()),mimeType:"image/png",exportPadding:0}));
}
async function objectPngBlob(el){
  if(el.type!=="image")return renderObjectsPng([el]);
  var path=String((el.customData||{}).dshSourcePath||""),file=fileObject(api.getFiles())[el.fileId],blob;
  var read=async function(url){var r=await fetch(url,{cache:"no-store"});if(!r.ok)throw new Error("读取对象预览失败 HTTP "+r.status);return r.blob();};
  if(path){try{blob=await read("/dsh-canvas/preview?path="+encodeURIComponent(path));}catch(err){if(!file||!file.dataURL)throw err;}}
  if(!blob&&file&&file.dataURL)blob=await read(file.dataURL);
  if(!blob)throw new Error("选中对象没有可用的原图或预览");
  var isSvg=String(blob.type||"").split(";")[0].toLowerCase()==="image/svg+xml";
  if(isSvg){var svg=await prepareSvgPng(blob);return blobToPngBlob(svg.blob,svg);}
  // Preserve PNG bytes and alpha; decode other formats at their natural size.
  var bytes=new Uint8Array(await blob.slice(0,8).arrayBuffer());
  var png=bytes.length===8&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10;
  return png?new Blob([blob],{type:"image/png"}):blobToPngBlob(blob);
}
async function exportSelectedObjectsPng(){
  var elements=selectedPngObjects();
  var usedNames={};
  if(!elements.length){post({type:"error",message:"请先选中需要导出的对象"});return;}
  for(var i=0;i<elements.length;i++){
    try{
      var el=elements[i],blob=await objectPngBlob(el),dataURL=await pngBlobDataURL(blob);
      var name=cleanImageName((el.customData||{}).dshFileName||("对象-"+(i+1)),dataURL,"png");
      var base=name.slice(0,-4),suffix=1;
      while(usedNames[name])name=base+"-"+(++suffix)+".png";
      usedNames[name]=true;
      post({type:"exported",dataUrl:dataURL,name:name,index:i,total:elements.length});
    }catch(err){post({type:"error",message:"对象导出失败: "+String(err&&err.message||err)});}
  }
}
var objectPngCopyChain=Promise.resolve();
function copySelectedObjectsPng(elements){
  elements=elements||selectedPngObjects();
  if(!elements.length)return;
  objectPngCopyChain=objectPngCopyChain.catch(function(){}).then(async function(){
    var blob=elements.length===1?await objectPngBlob(elements[0]):await renderObjectsPng(elements);
    var imageData=await pngBlobDataURL(blob);
    var response=await fetch("/dsh-canvas/clipboard-image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({imageData:imageData})});
    var result=await response.json();
    if(!response.ok||!result.ok)throw new Error(result.error||"系统剪贴板写入失败");
    post({type:"object-png-copied",message:"已复制对象 PNG 原图"});
  }).catch(function(err){post({type:"chat-gen-soft-error",message:"复制 PNG 失败: "+String(err&&err.message||err)});});
}
function copyingText(target){return !!(target&&typeof target.closest==="function"&&target.closest('input,textarea,[contenteditable="true"]'));}
// Normal copy also keeps Excalidraw's internal element clipboard. Explicit
// copy-as-PNG bypasses its padded render and writes the same object PNG.
document.addEventListener("copy",function(e){
  if(copyingText(e.target))return;
  var elements=selectedPngObjects();
  if(elements.length===1&&elements[0].type==="image")copySelectedObjectsPng(elements);
},true);
function onObjectPngMenuClick(e){
  var item=e.target&&typeof e.target.closest==="function"?e.target.closest('[data-testid="copyAsPng"]'):null;
  if(!item||!selectedPngObjects().length)return false;
  e.preventDefault();e.stopImmediatePropagation();
  var elements=selectedPngObjects();
  api.updateScene({appState:{contextMenu:null}});
  copySelectedObjectsPng(elements);
  return true;
}
document.addEventListener("keydown",function(e){
  if((e.ctrlKey||e.metaKey)&&e.shiftKey&&String(e.key||"").toLowerCase()==="c"&&!copyingText(e.target)&&selectedPngObjects().length){
    e.preventDefault();e.stopImmediatePropagation();copySelectedObjectsPng();
  }
},true);
// Disk snapshots store source references, not necessarily standalone images.
// SVG links must pass through preview so local background images are inlined.
async function restoreCanvasSourceFile(file,sourcePath){
  var path=String(file.dshPath||sourcePath||""),svg=/[.]svg$/i.test(path);
  if(!path||(file.dataURL&&!svg))return;
  var preview=/[.](svg|psd|ai|pdf)$/i.test(path);
  var response=await fetch((preview?"/dsh-canvas/preview?path=":"/dsh-canvas/image?path=")+encodeURIComponent(path),{cache:"no-store"});
  if(!response.ok)throw new Error("fetch "+response.status);
  var blob=await response.blob();
  var url=await new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result);};reader.onerror=function(){reject(new Error("读取源文件预览失败"));};reader.readAsDataURL(blob);});
  file.dataURL=url;
  var mime=String(url).match(/^data:([^;]+)/i);if(mime)file.mimeType=mime[1];
}
// 聊天/工具结果回板必须复用统一的 Excalidraw 0.17 图片创建逻辑。
// capture + stopImmediatePropagation 用于拦截下方遗留的旧 add-image 分支，
// 避免缺少 status/scale/created 等字段的元素进入场景后触发持续重绘。
window.addEventListener("message",function(e){
  if(e.source!==window.parent)return;
  var d=e.data||{};
  if(d.type==="undo-removal"){
    e.stopImmediatePropagation();
    if(!api||hydrating||d.token!==window.__dshSceneToken||!recentRemoval||recentRemoval.id!==d.removalId)return;
    var last=recentRemoval;
    recentRemoval=null;
    var undo=document.querySelector&&document.querySelector("#ex-root .undo-button-container button");
    if(!undo||undo.disabled||removalStamp(api.getSceneElements())!==last.stamp){
      post({type:"hint",token:d.token,message:"画布已变化，请用左下角的撤销按钮逐步恢复"});
      return;
    }
    undo.click();focusArtboard();
    setTimeout(function(){
      if(d.token!==window.__dshSceneToken||!api||hydrating)return;
      var visible=new Set(api.getSceneElements().filter(function(v){return !v.isDeleted;}).map(function(v){return v.id;}));
      if(last.ids.every(function(id){return visible.has(id);}))post({type:"hint",token:d.token,message:"✓ 已恢复图片"});
      else post({type:"hint",token:d.token,message:"请检查画布，必要时用左下角的撤销按钮恢复"});
    },100);
    return;
  }
  if(d.type==="design-preview"){
    e.stopImmediatePropagation();
    if(sourceReceipt&&sourceReceipt.token===d.token&&sourceReceipt.requestId===d.requestId)
      sourceReceipt.finish(d.image,d.error);
    return;
  }
  if(d.type==="stop-import"){
    e.stopImmediatePropagation();
    if(activeImport&&activeImport.token===d.token&&activeImport.id===d.jobId)activeImport.stopped=true;
    return;
  }
  if(d.type==="automation-progress"){
    e.stopImmediatePropagation();
    if(d.token&&d.token===window.__dshSceneToken)setAutomationProgress(d.items);
    return;
  }
  if(d.type==="automation-output"){
    e.stopImmediatePropagation();
    requestAutomationOutput(d).then(function(elementId){
      post({type:"automation-output-result",token:d.token,id:d.id,ok:true,elementId:elementId});
    }).catch(function(err){
      post({type:"automation-output-result",token:d.token,id:d.id,ok:false,error:String(err&&err.message||err)});
    });
    return;
  }
  if(d.type==="automation-context-request"){
    e.stopImmediatePropagation();if(!api||hydrating||d.token&&d.token!==window.__dshSceneToken)return;
    var state=api.getAppState()||{},rows=(api.getSceneElements()||[]).filter(function(item){return item&&!item.isDeleted;}).slice(0,5000).map(function(item){var cd=item.customData||{};return{id:item.id,type:item.type,x:item.x,y:item.y,width:item.width,height:item.height,angle:item.angle||0,opacity:item.opacity==null?100:item.opacity,name:cd.dshFileName||"",path:cd.dshSourcePath||""};});
    var stamp=JSON.stringify((api.getSceneElements()||[]).map(function(item){return[item.id,item.version,item.versionNonce];}));
    post({type:"automation-context",token:window.__dshSceneToken,selectedIds:Object.keys(state.selectedElementIds||{}),elements:rows,sceneStamp:stamp});return;
  }
  if(d.type==="automation-patch"){
    e.stopImmediatePropagation();
    try{
      if(!api||hydrating||d.token!==window.__dshSceneToken||Date.now()>Number(d.deadline||0))throw new Error("画布场景已切换或请求过期");
      if(!Array.isArray(d.patches)||!d.patches.length||d.patches.length>500)throw new Error("对象清单无效");
      var elements=api.getSceneElements(),changes=new Map(),allowed=["x","y","width","height","angle","opacity"];
      if(d.sceneStamp&&JSON.stringify(elements.map(function(item){return[item.id,item.version,item.versionNonce];}))!==d.sceneStamp)throw new Error("画布内容已变化，请重新读取对象");
      d.patches.forEach(function(p){if(!p||changes.has(p.id))throw new Error("对象ID无效或重复");var row=elements.find(function(item){return item.id===p.id&&!item.isDeleted;});if(!row)throw new Error("指定对象已不存在");var patch={};allowed.forEach(function(key){if(p[key]===undefined)return;var n=p[key];if(typeof n!=="number"||!Number.isFinite(n)||Math.abs(n)>1e7||((key==="width"||key==="height")&&n<=0)||(key==="opacity"&&(n<0||n>100)))throw new Error("对象位置或尺寸无效");patch[key]=n;});changes.set(p.id,patch);});
      var adjusted=elements.map(function(item){var patch=changes.get(item.id);return patch?Object.assign({},item,patch,{version:(Number(item.version)||0)+1,versionNonce:Math.floor(Math.random()*2147483647),updated:Date.now()}):item;});
      automationChangeStamp=JSON.stringify(adjusted.map(function(item){return[item.id,item.version,item.versionNonce];}));
      api.updateScene({elements:adjusted});
      post({type:"automation-patch-result",commandId:d.commandId,sceneStamp:JSON.stringify(api.getSceneElements().map(function(item){return[item.id,item.version,item.versionNonce];})),snapshot:serialize(api.getSceneElements(),api.getAppState(),api.getFiles())});
    }catch(error){post({type:"automation-patch-result",commandId:d.commandId,error:String(error.message||error)});}return;
  }
  if(d.type==="attach-selection"){
    e.stopImmediatePropagation();
    if(!api||hydrating||!d.token||d.token!==window.__dshSceneToken||!Array.isArray(d.ids))return;
    var currentSelection=api.getAppState().selectedElementIds||{};
    sendSelectionToChat(d.ids.filter(function(id){return currentSelection[id];}));
    return;
  }
  if(d.type==="import-images"){
    e.stopImmediatePropagation();
    if(!api||hydrating||!d.token||d.token!==window.__dshSceneToken||!Array.isArray(d.files))return;
    var chosenFiles=uniqueExternalFiles(d.files.filter(isSupportedExternalFile));
    insertChain=insertChain.catch(function(){}).then(function(){return importCanvasFiles(chosenFiles,d.token,undefined,undefined,(d.ignored||0)+d.files.length-chosenFiles.length);})
      .catch(function(err){if(d.token===window.__dshSceneToken)post({type:"error",token:d.token,message:"导入失败 "+String(err&&err.message||err)});});
    return;
  }
  if(d.type==="focus-image"||d.type==="fit-artboard"){
    if(!api||hydrating||!d.token||d.token!==window.__dshSceneToken)return;
    var all=api.getSceneElements().filter(function(el){return !el.isDeleted;});
    var motion=!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var reveal={animate:motion,duration:185};
    if(d.type==="fit-artboard"){
      if(all.length)api.scrollToContent(all,Object.assign({fitToContent:true,fitToViewport:true,viewportZoomFactor:0.76},reveal));
      return;
    }
    var targets=Array.isArray(d.ids)?all.filter(function(el){return el.type==="image"&&d.ids.indexOf(el.id)>=0;}):null;
    var target=targets?targets[0]:all.find(function(el){return el.type==="image"&&el.id===d.id;});
    if(!target)return;
    var state=api.getAppState(),selected=d.additive?Object.assign({},state.selectedElementIds):{};
    if(targets)targets.forEach(function(t){if(!t.locked)selected[t.id]=true;});
    else if(selected[target.id])delete selected[target.id];else selected[target.id]=true;
    if(!target.locked||targets){
      if(state.activeTool&&state.activeTool.type!=="selection"&&api.setActiveTool)api.setActiveTool({type:"selection"});
      api.updateScene({appState:{selectedElementIds:selected,selectedGroupIds:{},editingGroupId:null},commitToHistory:false});
    }
    if(d.fit||(!d.additive&&!imageInView(target,state)))api.scrollToContent(targets||[target],Object.assign({fitToViewport:!!d.fit,viewportZoomFactor:Math.max(.3,Math.min(.81,1-305/state.height))},reveal));
    return;
  }
  if(d.type==="snapshot-request"){
    flushCanvasChange();
    e.stopImmediatePropagation();
    try{
      var live=api&&!hydrating?serialize(api.getSceneElements()||[],api.getAppState()||empty,api.getFiles()||new Map()):null;
      post({type:"snapshot-response",requestId:d.requestId,token:window.__dshSceneToken,
        snapshot:live&&d.deltaFiles?canvasFileDelta(live,sentCanvasFiles,false):live});
    }
    catch(err){post({type:"snapshot-response",requestId:d.requestId,token:window.__dshSceneToken,snapshot:null});}
    return;
  }
  if(d.type==="load"){
    e.stopImmediatePropagation();
    var hydrateFromDisk=async function(){
      try{
        /* 场景令牌：换场景时先取消防抖中迟到 changed 并刷新令牌，
           上一个项目的挂起 changed 即使已触发也会因 token 不匹配被父层丢弃 */
        var sceneToken=window.__dshSceneToken=(typeof d.token==="string"&&d.token)?d.token:("t"+Date.now()+"_"+Math.random().toString(36).slice(2,8));
        if(sourceReceipt)sourceReceipt.finish(null,"已切换项目");
        recentRemoval=null;
        if(window.__dshCancelPendingChanged)window.__dshCancelPendingChanged();
        setAutomationProgress([]);
        hydrating=true;
        var saved=typeof d.snapshot==="string"?JSON.parse(d.snapshot):d.snapshot;
        if(!saved||!Array.isArray(saved.elements)||typeof requestSceneLoad!=="function")throw new Error("缺少有效的画布场景");
        /* 性能 v3：磁盘快照的 files 只带 dshPath 引用（无 dataURL），这里
           并发还原为 dataURL 后再进 requestSceneLoad；单文件失败静默跳过，
           画布上表现为占位，不影响其余图片与场景结构。 */
        var jobs=[],sourcePaths={},initialFiles=d.deltaFiles?{}:null;
        saved.elements.forEach(function(item){if(item&&item.type==="image"&&!item.isDeleted&&item.fileId&&item.customData&&item.customData.dshSourcePath)sourcePaths[item.fileId]=item.customData.dshSourcePath;});
        if(saved.files)Object.keys(saved.files).forEach(function(k){
          var v=saved.files[k];
          if(initialFiles&&v&&v.dataURL)initialFiles[k]={dataURL:v.dataURL,mimeType:v.mimeType};
          var path=v&&String(v.dshPath||sourcePaths[k]||"");
          if(v&&path&&(!v.dataURL||/[.]svg$/i.test(path))){
            jobs.push(function(){return restoreCanvasSourceFile(v,sourcePaths[k]).catch(function(err){if(sceneToken===window.__dshSceneToken)post({type:"error",token:sceneToken,message:"画布图片还原失败("+String((err&&err.message)||err).slice(0,80)+")，已保留占位"});});});
          }
        });
        if(jobs.length)await runSceneJobs(jobs,sceneToken,4);
        if(sceneToken===window.__dshSceneToken)requestSceneLoad(saved,sceneToken,initialFiles);
      }catch(err){if(sceneToken===window.__dshSceneToken)post({type:"error",token:sceneToken,message:"恢复画布失败: "+String(err&&err.message||err)});}
    };
    hydrateFromDisk();
    return;
  }
  if(d.type==="refresh-source"){
    e.stopImmediatePropagation();
    queueSourceRefresh(d);
    return;
  }
  if(d.type==="rename-result"){
    e.stopImmediatePropagation();
    if(api&&d.id){var renamed=(api.getSceneElements()||[]).map(function(item){if(!item||item.id!==d.id)return item;return Object.assign({},item,{customData:Object.assign({},item.customData||{},{dshFileName:d.name||item.customData&&item.customData.dshFileName,dshSourcePath:d.sourcePath||item.customData&&item.customData.dshSourcePath}),version:Number(item.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:Date.now()});});api.updateScene({elements:renamed,appState:Object.assign({},api.getAppState()||empty),commitToHistory:false});}
    return;
  }
  if(d.type==="bind-managed"){
    e.stopImmediatePropagation();bindManagedImage(d);return;
  }
  if(d.type==="remove-sources"){
    e.stopImmediatePropagation();removeSourceElements(d.ids||[],d.expectedPaths);return;
  }
  if(d.type==="placeholder-progress"){
    e.stopImmediatePropagation();var pid=String(d.placeholderId||"");if(pid){pendingProgress[pid]={percent:d.percent,stage:d.stage,message:d.message};if(typeof bumpPending==="function")bumpPending();}return;
  }
  if(d.type==="control-organize"){
    if(!api||hydrating||!d.token||d.token!==window.__dshSceneToken||Date.now()>d.deadline)return;
    e.stopImmediatePropagation();
    if(d.op==="sort_images")arrangeCanvasImages(d);
    if(d.op==="tag_images"&&Array.isArray(d.ids)&&(d.tag==="none"||Object.prototype.hasOwnProperty.call(DSH_TAG_HEX,d.tag))){
      var tagged=setCanvasImageTag(d.ids,d.tag==="none"?"":d.tag);
      post({type:"control-organized",controlId:d.controlId,token:d.token,count:tagged});
    }
    return;
  }
  if(d.type==="arrange-images"){
    e.stopImmediatePropagation();arrangeCanvasImages(d);return;
  }
  if(d.type==="set-theme-background"){
    e.stopImmediatePropagation();
    // DSH 主题推送：画布背景与 Excalidraw 内部 UI 主题跟随 DSH（而非系统外观）。
    var nextColor=String(d.color||"");
    if(!/^(#[0-9a-f]{3,8}|rgb)/i.test(nextColor))return;
    systemDark=!!d.dark;
    empty.theme=systemDark?"dark":"light";
    // srcdoc 的 html/body/.excalidraw-container 链式背景用 --dsh-bg 变量渲染，
    // 只改 viewBackgroundColor 不够——那些 CSS 背景会把整个 iframe 涂黑。
    // fg/surface/line/hover 同时供给选区工具栏等 iframe 内 UI 跟随 DSH 主题；
    // 空值不设置，让 CSS 兜底值生效。
    try{
      var rootStyle=document.documentElement.style;
      rootStyle.setProperty("--dsh-bg",nextColor);
      var fgColor=String(d.fg||"");
      if(!fgColor)fgColor=d.dark?"#f8fafc":"#1f2937";
      rootStyle.setProperty("--dsh-fg",fgColor);
      rootStyle.setProperty("--dsh-fg-muted",d.dark?"#b0b2bf":"#586479");
      if(d.surface)rootStyle.setProperty("--dsh-surface",String(d.surface));
      if(d.line)rootStyle.setProperty("--dsh-line",String(d.line));
      if(d.hover)rootStyle.setProperty("--dsh-hover",String(d.hover));
      rootStyle.colorScheme=d.dark?"dark":"light";
    }catch(cssErr){}
    if(api&&typeof api.updateScene==="function"){
      try{api.updateScene({appState:Object.assign({},api.getAppState()||empty,{viewBackgroundColor:canvasDefaultBackground,theme:d.dark?"dark":"light"}),commitToHistory:false});}catch(themeErr){}
    }
    return;
  }
  if(d.type==="image-edit-result"){
    e.stopImmediatePropagation();addEditedImage(d).catch(function(err){markEditPlaceholderFailed({requestId:d.requestId,placeholderId:d.placeholderId,message:String(err&&err.message||err)});});return;
  }
  if(d.type==="image-remove-bg-result"){
    e.stopImmediatePropagation();addBackgroundRemovedImage(d).catch(function(err){markEditPlaceholderFailed({requestId:d.requestId,placeholderId:d.placeholderId,message:String(err&&err.message||err)});});return;
  }
  if(d.type==="image-vectorized-result"){
    e.stopImmediatePropagation();addVectorizedImage(d).catch(function(err){post({type:"error",message:"加入矢量结果失败: "+String(err&&err.message||err)});});return;
  }
  if(d.type==="image-edit-error"){
    e.stopImmediatePropagation();if(!reopenFailedImageEdit(d))markEditPlaceholderFailed(d);return;
  }
  if(d.type==="image-remove-bg-error"){
    e.stopImmediatePropagation();markEditPlaceholderFailed(d);return;
  }
  if(d.type!=="add-image"||!d.url)return;
  e.stopImmediatePropagation();
  if(d.explicit!==true){post({type:"error",message:"已忽略非用户发起的图片加入请求"});return;}
  if(!api){post({type:"error",message:"添加图片失败: 画布尚未就绪"});return;}
  var insertToken=window.__dshSceneToken;
  insertChain=insertChain.catch(function(){}).then(function(){
    if(insertToken!==window.__dshSceneToken)return;
    // Discovery and an import receipt may race. Check inside the insertion
    // queue, after previous preview decodes have committed to the scene.
    if(d.uniqueSource&&d.path&&api.getSceneElements().some(function(el){
      return el.type==="image"&&!el.isDeleted&&el.customData&&automationPathKey(el.customData.dshSourcePath)===automationPathKey(d.path);
    }))return;
    return toDataURL(d.url).then(function(dataURL){
    return dims2(dataURL).then(function(dm){if(insertToken!==window.__dshSceneToken)return;
      var origin=d.sourceElementId&&(api.getSceneElements()||[]).find(function(el){return el.id===d.sourceElementId&&el.type==="image"&&!el.isDeleted;});
      addImageDataURL(dataURL,dm,{name:d.name||baseName2(d.path||""),path:d.path||"",mtime:d.mtime||0,size:d.size||0,kind:d.kind||"image",managed:d.managed,atX:d.atX,atY:d.atY,batchIndex:d.batchIndex,batchTotal:d.batchTotal,batchColumns:d.batchColumns,customData:d.customData||null,openEditor:d.openEditor===true,editorMode:"edit"},origin);});
  });}).catch(function(err){if(insertToken===window.__dshSceneToken)post({type:"error",message:"添加图片失败: "+String(err&&err.message||err)});});
},true);
var toDataURL=function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error("读取图片失败 (HTTP "+r.status+")");return r.blob()}).then(function(b){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(fr.result)};fr.onerror=rej;fr.readAsDataURL(b)})})};var dims=function(d){return new Promise(function(res){var i=new Image();i.onload=function(){res({w:i.naturalWidth,h:i.naturalHeight})};i.onerror=function(){res({w:200,h:130})};i.src=d})};window.addEventListener("message",function(e){if(e.source!==window.parent)return;var d=e.data||{};try{if(d.type==="chat-gen-start"&&d.id&&api){
    var entry=findChatPlaceholder(d.id);
    if(entry&&entry.customData&&entry.customData.dshQueued)api.updateScene({elements:api.getSceneElements().map(function(el){
      return el.id===entry.id?Object.assign({},el,{version:Number(el.version||1)+1,versionNonce:Math.floor(Math.random()*1e9),updated:Date.now(),customData:Object.assign({},el.customData,{dshQueued:false,dshEditStartedAt:d.startedAt||Date.now()})}):el;
    }),commitToHistory:false});
    return;
  }
  if(d.type==="chat-gen-placeholder"&&d.id){if(!api){post({type:"chat-gen-placeholder-deferred",id:d.id});return}try{createChatPlaceholder(d)}catch(err){post({type:"chat-gen-soft-error",message:"生成占位未创建: "+String(err&&err.message||err)})}return}if(d.type==="chat-gen-resolve"&&d.id&&d.url&&api){resolveChatPlaceholder(d).catch(function(err){post({type:"chat-gen-resolve-failed",id:d.id,url:d.url,path:d.path||"",name:d.name||"",message:String(err&&err.message||err)});post({type:"chat-gen-soft-error",message:"生成图未上画布: "+String(err&&err.message||err)})});return}if(d.type==="chat-gen-fail"&&d.id&&api){try{failChatPlaceholder(d)}catch(err){}return}if(d.type==="chat-gen-clear-failed"&&api){try{clearFailedChatPlaceholders()}catch(err){}return}if(d.type==="add-image"&&d.url&&api){toDataURL(d.url).then(function(dataURL){return dims(dataURL).then(function(dm){var fileId="f_"+Math.random().toString(36).slice(2,9);var ratio=(dm.w&&dm.h&&dm.h>0)?dm.w/dm.h:1.6;var w=220,h=Math.round(w/ratio);var mime=(String(dataURL).match(/^data:([^;]+)/i)||[])[1]||"image/png";var el={type:"image",id:"e_"+Math.random().toString(36).slice(2,9),fileId:fileId,x:150,y:150,width:w,height:h,angle:0,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:Math.floor(Math.random()*1e9),isDeleted:false,groupIds:[],boundElements:null,updated:Date.now(),link:null,locked:false,customData:d.customData||null,roundness:null,mimeType:mime};var files=(function(){var m=new Map();var b=api.getFiles()||{};if(typeof b.forEach==="function"){b.forEach(function(v,k){m.set(k,v)});}else if(typeof b==="object"){Object.keys(b).forEach(function(k){m.set(k,b[k])});}return m;})();if(typeof api.addFiles==="function"){try{api.addFiles([{id:fileId,dataURL:dataURL,mimeType:mime}])}catch(e){}}api.updateScene({elements:(api.getSceneElements()||[]).concat([el]),appState:Object.assign({},api.getAppState()||empty)});post({type:"added"});if(d.openEditor&&d.customData&&d.customData.dshLayerEdit&&typeof openImageEditorById==="function"){setTimeout(function(){openImageEditorById("edit",el.id);},160);}})}).catch(function(err){post({type:"error",message:"添加图片失败: "+String(err&&err.message||err)})})}else if(d.type==="load"&&api){var s=typeof d.snapshot==="string"?JSON.parse(d.snapshot):d.snapshot;if(s&&s.elements){var files=new Map();if(s.files)Object.keys(s.files).forEach(function(k){var v=s.files[k];files.set(k,{id:k,dataURL:v.dataURL,mimeType:v.mimeType})});api.updateScene({elements:s.elements,appState:Object.assign({},s.appState||empty),files:files})}}else if((d.type==="export"||d.type==="export-selected")&&api){exportSelectedObjectsPng();}else if(d.type==="clear"&&api){api.updateScene({elements:[],appState:empty,files:new Map()});post({type:"changed",snapshot:serialize([],empty,new Map()),token:window.__dshSceneToken||""})}}catch(err){post({type:"error",message:String(err&&err.message||err)})}});})();</script></body></html>`;
