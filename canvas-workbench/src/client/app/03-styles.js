    // ---- styles ----
    const CSS = [
      WORKBENCH_PENDING_STYLE,
      '.dsh-layers-panel{position:absolute;top:68px;right:12px;bottom:12px;z-index:38;width:min(420px,calc(100% - 24px));display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#d7dce2);border-radius:16px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#20252c);box-shadow:0 12px 40px rgba(0,0,0,.16);font-size:12px;line-height:1.55}.dsh-layers-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l2,#e4e7eb)}.dsh-layers-head strong{display:block;font-size:16px}.dsh-layers-head small{display:block;opacity:.65}.dsh-layers-panel button,.dsh-layers-panel select{border:1px solid var(--dsw-alias-border-l2,#d7dce2);border-radius:7px;background:var(--dsw-alias-bg-layer-2,#f5f7f9);color:inherit;font:inherit;padding:5px 8px;cursor:pointer}.dsh-layers-panel button:disabled{opacity:.45;cursor:default}.dsh-layers-head>button{font-size:20px;border:0;background:transparent}.dsh-layers-scroll{overflow:auto;padding:12px 14px;min-height:0;flex:1}.dsh-layers-note{font-size:11px;color:var(--dsw-alias-label-secondary,#687180);margin:7px 0 12px}.dsh-layers-recent{width:100%;margin-bottom:10px}.dsh-layers-preview{position:relative;width:100%;max-height:280px;overflow:hidden;border:1px solid var(--dsw-alias-border-l2,#d7dce2);border-radius:8px;background-color:#eee;background-image:linear-gradient(45deg,#ddd 25%,transparent 25%),linear-gradient(-45deg,#ddd 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ddd 75%),linear-gradient(-45deg,transparent 75%,#ddd 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0}.dsh-layers-preview img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.dsh-layers-preview-tools{display:flex;gap:6px;align-items:center;margin:7px 0 12px}.dsh-layers-preview-tools small{margin-left:auto}.dsh-layers-preview-tools button[aria-pressed=true]{border-color:#5283d6;color:#3575cd}.dsh-layers-row{padding:10px;border:1px solid var(--dsw-alias-border-l2,#d7dce2);border-radius:9px;margin:8px 0;background:var(--dsw-alias-bg-layer-2,#f8f9fb)}.dsh-layers-row-title{display:flex;gap:5px;align-items:center}.dsh-layers-row-title>input:not([type=checkbox]){min-width:0;flex:1}.dsh-layers-row small{font-size:10px;opacity:.65}.dsh-layers-panel input:not([type=checkbox]),.dsh-layers-panel textarea{box-sizing:border-box;max-width:100%;padding:5px 7px;border:1px solid var(--dsw-alias-border-l2,#d7dce2);border-radius:5px;background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;font:inherit}.dsh-layers-row textarea{display:block;resize:vertical;width:100%;min-height:42px;margin-top:6px}.dsh-layers-text label{display:flex;align-items:center;gap:5px;font-size:11px;margin:6px 0}.dsh-layers-text select{max-width:100%;width:100%}.dsh-layers-inline{display:flex;gap:12px;align-items:center}.dsh-layers-inline input[type=number]{width:70px}.dsh-layers-inline input[type=color]{width:38px;height:30px;padding:2px}.dsh-layers-error{font-size:11px;color:#d65244;white-space:pre-wrap;overflow-wrap:anywhere}.dsh-layers-warnings{font-size:11px;margin-bottom:10px;color:var(--dsw-alias-label-secondary,#687180)}.dsh-layers-warnings summary{cursor:pointer}.dsh-layers-progress{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;padding:10px;border-radius:8px;background:rgba(60,120,210,.08)}.dsh-layers-progress progress{width:100%;height:6px;accent-color:#397cf0}.dsh-layers-spinner{width:12px;height:12px;border:2px solid rgba(57,124,240,.2);border-top-color:#397cf0;border-radius:50%;animation:dsh-layers-spin .8s linear infinite;flex:none}@keyframes dsh-layers-spin{to{transform:rotate(360deg)}}.dsh-layers-foot{padding:10px 14px;border-top:1px solid var(--dsw-alias-border-l2,#e4e7eb);display:flex;gap:8px;flex-wrap:wrap}.dsh-layers-foot .dsh-layers-primary{background:#397cf0;border-color:#397cf0;color:#fff}.dsh-layers-export-tools{display:flex;gap:6px;flex:1}.dsh-layers-export-tools select{min-width:0;flex:1}.dsh-layers-exports>div{padding:9px 0;border-top:1px solid var(--dsw-alias-border-l2,#e4e7eb)}.dsh-layers-exports strong{display:block;overflow-wrap:anywhere;font-size:11px}.dsh-layers-exports small,.dsh-layers-path{display:block;overflow-wrap:anywhere;font-size:10px;opacity:.65}.dsh-layers-exports button{margin:5px 0}',
      '.dsh-materials-overlay{position:absolute;inset:58px 0 0;z-index:40;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:var(--dsw-alias-bg-mask-1,rgba(8,12,20,.58));backdrop-filter:blur(8px)}.dsh-materials-panel{--ml-bg:var(--dsw-alias-bg-layer-1,#151922);--ml-card:var(--dsw-alias-bg-layer-2,#1d2330);--ml-line:var(--dsw-alias-border-l2,rgba(255,255,255,.11));--ml-muted:var(--dsw-alias-label-tertiary,#97a2b4);--ml-accent:var(--dsw-alias-brand-primary,#76a8ff);display:flex;flex-direction:column;width:min(1120px,100%);height:min(780px,100%);overflow:hidden;border:1px solid var(--ml-line);border-radius:20px;background:var(--ml-bg);color:var(--dsw-alias-label-primary,#f5f7fb);box-shadow:none;font-family:"PingFang SC","Microsoft YaHei",sans-serif}.dsh-materials-head{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 22px 14px}.dsh-materials-title{display:flex;align-items:center;gap:9px;font-size:20px;font-weight:700;letter-spacing:-.02em}.dsh-materials-count{padding:3px 8px;border-radius:999px;background:rgba(118,168,255,.14);color:#a9c7ff;font-size:11px;font-weight:600;letter-spacing:0}.dsh-materials-sub{max-width:720px;margin-top:6px;color:var(--ml-muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dsh-materials-close{width:38px;height:38px;flex:none;border:1px solid var(--ml-line);border-radius:11px;background:rgba(128,128,128,.08);color:var(--dsw-alias-label-secondary,#dbe2ee);font-size:24px;line-height:1;cursor:pointer}.dsh-materials-close:hover{background:rgba(255,255,255,.1)}.dsh-materials-toolbar{display:flex;align-items:center;gap:12px;padding:12px 22px;border-block:1px solid var(--ml-line);background:var(--dsw-alias-bg-layer-1,rgba(255,255,255,.025))}.dsh-materials-search{display:flex;align-items:center;gap:8px;min-width:220px;max-width:380px;flex:1;padding:0 12px;border:1px solid var(--ml-line);border-radius:11px;background:var(--dsw-alias-bg-base,rgba(5,8,14,.35));color:var(--ml-muted)}.dsh-materials-search:focus-within{border-color:var(--ml-accent);box-shadow:0 0 0 3px rgba(91,145,255,.14)}.dsh-materials-search input{width:100%;height:38px;border:0;outline:0;background:transparent;color:inherit;font:13px inherit}.dsh-materials-toolbar-actions{display:flex;gap:7px}.dsh-materials-toolbar button,.dsh-materials-selectionbar button{padding:9px 12px;border:1px solid var(--ml-line);border-radius:10px;background:var(--ml-card);color:var(--dsw-alias-label-primary,#dce3ee);font:12px inherit;white-space:nowrap;cursor:pointer}.dsh-materials-toolbar button:hover,.dsh-materials-selectionbar button:hover{background:rgba(255,255,255,.11)}.dsh-materials-toolbar button:disabled,.dsh-materials-selectionbar button:disabled{opacity:.38;cursor:not-allowed}.dsh-materials-error{margin:10px 22px 0;padding:9px 11px;border:1px solid rgba(248,113,113,.3);border-radius:9px;background:rgba(127,29,29,.28);color:#fecaca;font-size:12px}.dsh-materials-body{flex:1;min-height:0;overflow:auto;padding:18px 22px}.dsh-materials-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}.dsh-materials-item{position:relative;display:flex;min-width:0;flex-direction:column;padding:0;overflow:hidden;border:1px solid var(--ml-line);border-radius:13px;background:var(--ml-card);color:inherit;text-align:left;cursor:pointer;transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease}.dsh-materials-item:hover{transform:translateY(-2px);border-color:rgba(118,168,255,.5);box-shadow:0 12px 30px rgba(0,0,0,.22)}.dsh-materials-item.is-selected{border-color:var(--ml-accent);box-shadow:0 0 0 2px rgba(91,145,255,.25)}.dsh-materials-check{position:absolute;z-index:2;top:9px;right:9px;display:grid;width:23px;height:23px;place-items:center;border:1px solid rgba(255,255,255,.4);border-radius:8px;background:rgba(9,14,24,.58);color:white;font-size:13px;backdrop-filter:blur(6px)}.dsh-materials-item.is-selected .dsh-materials-check{border-color:#87b2ff;background:#397cf0}.dsh-materials-thumb{display:block;aspect-ratio:16/10;overflow:hidden;background:var(--dsw-alias-bg-base,#0b0f16)}.dsh-materials-thumb img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .24s ease}.dsh-materials-item:hover img{transform:scale(1.025)}.dsh-materials-meta{display:flex;align-items:center;gap:8px;padding:10px 11px}.dsh-materials-item-name{min-width:0;flex:1;color:var(--dsw-alias-label-primary,#e7ebf2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dsh-materials-item-info{flex:none;color:var(--ml-muted);font-size:10px}.dsh-materials-empty{display:flex;min-height:240px;align-items:center;justify-content:center;flex-direction:column;gap:8px;border:1px dashed var(--ml-line);border-radius:14px;color:var(--ml-muted);font-size:12px;text-align:center}.dsh-materials-empty strong{color:var(--dsw-alias-label-primary,#dce3ee);font-size:15px}.dsh-materials-selectionbar{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px;padding:10px 22px;border-top:1px solid var(--ml-line);background:var(--dsw-alias-bg-layer-1,rgba(8,12,20,.42))}.dsh-materials-selection-summary,.dsh-materials-selection-actions{display:flex;align-items:center;gap:8px}.dsh-materials-selection-summary strong{min-width:66px;font-size:12px}.dsh-materials-selection-summary button{padding:6px 8px;border-color:transparent;background:transparent;color:var(--ml-muted)}.dsh-materials-selection-actions .is-primary{border-color:#4f8fff;background:#3b7bec;color:#fff}.dsh-materials-selection-actions .is-primary:hover{background:#4b89f5}.dsh-materials-selection-actions .is-danger{color:#fca5a5}.dsh-materials-selection-actions .is-danger:hover{border-color:rgba(248,113,113,.4);background:rgba(127,29,29,.32)}@media(max-width:760px){.dsh-materials-overlay{padding:8px}.dsh-materials-panel{height:100%;border-radius:14px}.dsh-materials-toolbar{align-items:stretch;flex-direction:column}.dsh-materials-search{max-width:none}.dsh-materials-toolbar-actions{display:grid;grid-template-columns:1fr 1fr}.dsh-materials-toolbar-actions button:first-child{grid-column:1/-1}.dsh-materials-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.dsh-materials-selectionbar{align-items:stretch;flex-direction:column}.dsh-materials-selection-actions{display:grid;grid-template-columns:1fr 1fr}.dsh-materials-selection-actions .is-primary{grid-column:1/-1}}@media(prefers-color-scheme:light){.dsh-materials-check{border-color:rgba(23,32,51,.25);background:rgba(255,255,255,.82);color:#fff}}',
      '.dsh-materials-overlay{align-items:stretch;justify-content:flex-end;padding:0;background:transparent;backdrop-filter:none;pointer-events:none}.dsh-materials-panel{width:min(390px,calc(100% - 28px));height:100%;max-height:none;border-width:0 0 0 1px;border-radius:18px 0 0 18px;pointer-events:auto;box-shadow:none;animation:dsh-materials-slide-in .2s cubic-bezier(.22,.8,.3,1)}@keyframes dsh-materials-slide-in{from{transform:translateX(28px);opacity:.3}to{transform:translateX(0);opacity:1}}.dsh-materials-head{padding:16px 16px 10px}.dsh-materials-title{font-size:18px}.dsh-materials-sub{max-width:290px}.dsh-materials-dropzone{display:flex;flex-direction:column;gap:2px;margin:0 16px 10px;padding:11px 12px;border:1px dashed var(--ml-line);border-radius:11px;background:rgba(118,168,255,.045);color:var(--ml-muted);font-size:10px;transition:.15s ease}.dsh-materials-dropzone strong{color:var(--dsw-alias-label-primary,#dce3ee);font-size:12px}.dsh-materials-panel.is-drop-active .dsh-materials-dropzone{border-color:var(--ml-accent);background:rgba(59,124,236,.18);box-shadow:0 0 0 3px rgba(59,124,236,.12)}.dsh-materials-toolbar{gap:8px;padding:9px 16px}.dsh-materials-search{min-width:0;max-width:none}.dsh-materials-toolbar-actions{gap:5px}.dsh-materials-toolbar-actions button{min-width:36px;padding:9px}.dsh-materials-toolbar-actions button:first-child{min-width:48px}.dsh-materials-toolbar-actions button.is-active{border-color:var(--ml-accent);background:rgba(59,124,236,.2);color:#bcd4ff}.dsh-materials-body{padding:12px 14px}.dsh-materials-grid{display:block;columns:2 150px;column-gap:10px}.dsh-materials-item{display:inline-flex;width:100%;margin:0 0 10px;break-inside:avoid;border-radius:11px;vertical-align:top}.dsh-materials-thumb{aspect-ratio:auto;min-height:90px}.dsh-materials-thumb img{height:auto;min-height:90px;max-height:230px;object-fit:cover}.dsh-materials-meta{padding:8px 9px}.dsh-materials-item-info{display:none}.dsh-materials-zoom{position:absolute;z-index:3;top:8px;right:8px;display:grid;width:27px;height:27px;padding:0;place-items:center;border:1px solid rgba(255,255,255,.32);border-radius:8px;background:rgba(9,14,24,.68);color:#fff;font:15px/1 inherit;cursor:pointer;backdrop-filter:blur(6px);opacity:.82}.dsh-materials-zoom:hover{opacity:1;background:#397cf0}.dsh-materials-selectionbar{min-height:58px;padding:8px 14px;gap:8px}.dsh-materials-selection-summary strong{min-width:auto}.dsh-materials-selection-actions{gap:5px}.dsh-materials-selection-actions button{padding:8px 9px}.dsh-materials-preview{position:absolute;inset:58px 0 0;z-index:48;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(5,8,14,.82);backdrop-filter:blur(10px)}.dsh-materials-preview-card{display:flex;max-width:min(1000px,92%);max-height:92%;flex-direction:column;overflow:hidden;border:1px solid var(--ml-line);border-radius:16px;background:var(--ml-card,#121722);box-shadow:var(--dsw-alias-bg-mask-drop,0 18px 48px rgba(0,0,0,.35))}.dsh-materials-preview-card>img{display:block;max-width:100%;max-height:calc(90vh - 130px);object-fit:contain;background:var(--dsw-alias-bg-base,#090d14)}.dsh-materials-preview-bar{display:flex;align-items:center;gap:8px;padding:10px 12px}.dsh-materials-preview-bar strong{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dsh-materials-preview-bar button{padding:7px 10px;border:1px solid var(--ml-line);border-radius:8px;background:var(--ml-card);color:var(--dsw-alias-label-primary,#f2f5fa);cursor:pointer}@media(max-width:620px){.dsh-materials-panel{width:min(350px,calc(100% - 12px))}.dsh-materials-grid{columns:2 120px}.dsh-materials-selectionbar{align-items:stretch}.dsh-materials-selection-actions{display:grid;grid-template-columns:1fr 1fr 1fr}.dsh-materials-selection-actions .is-primary{grid-column:auto}}@media(prefers-color-scheme:light){.dsh-materials-zoom{border-color:rgba(255,255,255,.75);background:rgba(24,34,52,.68)}}',
      '.dsh-materials-location{display:flex;align-items:center;gap:8px;margin:0 16px 8px;padding:9px 10px;border:1px solid var(--ml-line);border-radius:11px;background:rgba(255,255,255,.035)}.dsh-materials-location-current{display:flex;min-width:0;flex:1;align-items:center;gap:8px}.dsh-materials-location-icon{display:grid;width:27px;height:27px;flex:none;place-items:center;border-radius:8px;background:rgba(118,168,255,.14);color:var(--ml-accent)}.dsh-materials-location-current>span:last-child{display:flex;min-width:0;flex-direction:column}.dsh-materials-location-current strong,.dsh-materials-location-current small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dsh-materials-location-current strong{font-size:12px}.dsh-materials-location-current small{max-width:205px;color:var(--ml-muted);font-size:9px}.dsh-materials-location>button{flex:none;padding:7px 8px;border:1px solid var(--ml-line);border-radius:8px;background:rgba(255,255,255,.055);color:inherit;font:10px inherit;cursor:pointer}.dsh-materials-recent{display:flex;align-items:center;gap:8px;margin:0 16px 9px;color:var(--ml-muted);font-size:10px}.dsh-materials-recent>span{flex:none}.dsh-materials-recent select{min-width:0;flex:1;height:30px;padding:0 26px 0 8px;border:1px solid var(--ml-line);border-radius:8px;background:var(--ml-card);color:inherit;font:10px inherit;outline:none}.dsh-materials-recent select:focus{border-color:var(--ml-accent)}@media(prefers-color-scheme:light){.dsh-materials-location{background:#f4f7fb}.dsh-materials-location>button{background:#fff;color:#354156}}',
      '.dsh-materials-head{padding-bottom:8px}.dsh-materials-location{padding:7px 8px;margin-bottom:8px}.dsh-materials-location-current small{display:none}.dsh-materials-location.is-expanded .dsh-materials-location-current small{display:block}.dsh-materials-location>button{padding:6px 8px}.dsh-materials-location>button.dsh-materials-location-toggle{width:28px;padding:6px 0;font-size:13px}.dsh-materials-extra{overflow:hidden;animation:dsh-materials-extra-in .15s ease}@keyframes dsh-materials-extra-in{from{max-height:0;opacity:0}to{max-height:120px;opacity:1}}.dsh-materials-extra .dsh-materials-dropzone{margin-bottom:8px}.dsh-materials-panel.is-drop-active .dsh-materials-location{border-color:var(--ml-accent)}',
      '.dsh-materials-organize{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 16px 4px}.dsh-materials-panel{position:relative}.dsh-arrange-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:80;display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid rgba(128,128,128,.35);border-radius:12px;background:var(--dsw-alias-bg-layer-3,rgba(18,22,30,.97));box-shadow:var(--dsw-alias-bg-mask-drop,0 16px 44px rgba(0,0,0,.35));backdrop-filter:blur(12px);white-space:nowrap}.dsh-arrange-field{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary,#9aa5b5)}.dsh-arrange-field select{height:28px;padding:0 4px 0 6px;border:1px solid rgba(128,128,128,.35);border-radius:8px;background:var(--ml-card);color:var(--dsw-alias-label-primary,#e6ebf3);font:12px inherit;outline:none}.dsh-arrange-field select:focus{border-color:#76a8ff}.dsh-arrange-pop button{padding:6px 12px;border:1px solid var(--ml-line);border-radius:8px;background:var(--ml-card);color:var(--dsw-alias-label-primary,#e6ebf3);font:12px inherit;cursor:pointer}.dsh-arrange-pop .dsh-arrange-run{border-color:#3b7bec;background:#3b7bec;color:#fff}.dsh-arrange-pop .dsh-arrange-run:hover{background:#4b89f5}.dsh-arrange-pop button:hover{background:rgba(255,255,255,.12)}.dsh-materials-sort{display:flex;align-items:center;gap:6px;min-width:0;color:var(--ml-muted);font-size:10px}.dsh-materials-sort>span{flex:none}.dsh-materials-sort select{min-width:0;height:28px;padding:0 4px 0 6px;border:1px solid var(--ml-line);border-radius:8px;background:var(--ml-card);color:inherit;font:10px inherit;outline:none}.dsh-materials-sort select:focus{border-color:var(--ml-accent)}.dsh-materials-tagfilter{display:flex;align-items:center;gap:5px;min-width:0}.dsh-materials-tagfilter-label{flex:none;color:var(--ml-muted);font-size:10px}.dsh-materials-tagall{flex:none;padding:3px 8px;border:1px solid var(--ml-line);border-radius:999px;background:transparent;color:var(--ml-muted);font:10px inherit;cursor:pointer}.dsh-materials-tagall.is-active,.dsh-materials-tagall:hover{border-color:var(--ml-accent);color:#bcd4ff}.dsh-materials-tagdot{width:16px;height:16px;flex:none;padding:0;border:2px solid rgba(255,255,255,.28);border-radius:50%;cursor:pointer;transition:transform .12s ease,box-shadow .12s ease}.dsh-materials-tagdot:hover{transform:scale(1.15)}.dsh-materials-tagdot.is-active{border-color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.35);transform:scale(1.12)}.dsh-materials-tagfilter-count{flex:none;margin-left:2px;color:var(--ml-muted);font-size:9px;white-space:nowrap}.dsh-materials-tagset{position:absolute;z-index:3;top:8px;left:8px;display:grid;width:22px;height:22px;padding:0;place-items:center;border:1px solid rgba(255,255,255,.32);border-radius:50%;background:rgba(9,14,24,.5);color:#fff;font:11px/1 inherit;cursor:pointer;backdrop-filter:blur(6px);opacity:.75}.dsh-materials-tagset:hover{opacity:1;transform:scale(1.1)}.dsh-materials-tagset.is-set{width:15px;height:15px;border:2px solid rgba(255,255,255,.65);opacity:1;box-shadow:0 0 0 2px rgba(0,0,0,.25)}.dsh-materials-item.is-tagged{border-color:rgba(255,255,255,.22)}.dsh-materials-item-info{display:block;flex:none;color:var(--ml-muted);font-size:9px;white-space:nowrap}.dsh-materials-tagmenu{position:absolute;z-index:60;bottom:74px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:9px;box-sizing:border-box;width:max-content;padding:12px 14px;border:1px solid var(--ml-line);border-radius:14px;background:var(--dsw-alias-bg-layer-3,#161c29);box-shadow:var(--dsw-alias-bg-mask-drop,0 18px 50px rgba(0,0,0,.45))}.dsh-materials-tagmenu-title{color:var(--ml-muted);font-size:10px;text-align:center}.dsh-materials-tagmenu-row{display:flex;gap:8px}.dsh-materials-tagmenu-row .dsh-materials-tagdot{width:22px;height:22px}.dsh-materials-tagmenu-actions{display:flex;gap:6px}.dsh-materials-tagmenu-actions button{flex:1;padding:6px 8px;border:1px solid var(--ml-line);border-radius:8px;background:var(--ml-card);color:var(--dsw-alias-label-primary,#dce3ee);font:10px inherit;cursor:pointer}.dsh-materials-tagmenu-actions button:hover{background:rgba(255,255,255,.12)}.dsh-materials-preview-info{flex:none;color:var(--ml-muted);font-size:10px;white-space:nowrap}@media(prefers-color-scheme:light){.dsh-materials-tagdot{border-color:rgba(23,32,51,.25)}.dsh-materials-tagdot.is-active{border-color:#172033;box-shadow:0 0 0 3px rgba(55,124,240,.3)}.dsh-materials-tagall,.dsh-materials-tagall.is-active,.dsh-materials-tagall:hover{color:var(--dsw-alias-brand-primary,#397cf0)}.dsh-materials-tagset{border-color:rgba(23,32,51,.35);color:#fff}}',
      '.dsh-canvas-dock{display:flex;align-items:center;box-sizing:border-box;width:calc(100% - 32px);max-width:768px;margin:0 auto;padding:2px 0}',
      '.dsh-canvas-attach-state{margin-left:8px;font-size:12px;color:var(--dsw-alias-label-secondary, #666)}',
      '.dsh-canvas-mode{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;line-height:1;padding:5px 12px;border-radius:999px;border:1px solid rgba(128,128,128,.4);background:transparent;color:var(--dsw-alias-label-primary, #333);cursor:pointer}',
      '.dsh-canvas-mode:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))}',
      '.dsh-canvas-mode-dot{width:8px;height:8px;border-radius:50%;background:#bbb;flex:none}',
      '.dsh-canvas-mode-on{border-color:#3b82f6;background:rgba(59,130,246,.12);color:#1d4ed8}',
      '.dsh-canvas-mode-on .dsh-canvas-mode-dot{background:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.25)}',
      '.dsh-canvas-mode-state{font-size:11px;opacity:.7}',
      '.dsh-canvas-images{display:grid;gap:10px;margin:8px 0 2px;max-width:900px}',
      '.dsh-canvas-images-cols-1{grid-template-columns:minmax(0,560px)}',
      '.dsh-canvas-images-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}',
      '.dsh-canvas-images-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}',
      '.dsh-canvas-tool-output{margin:12px 0 4px;max-width:900px}',
      '.dsh-canvas-tool-bar{display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap}',
      '.dsh-canvas-tool-title{font-size:13px;font-weight:600;white-space:nowrap}',
      '.dsh-canvas-tool-count{font-size:12px;color:var(--dsw-alias-label-tertiary, #888);margin-right:auto;white-space:nowrap}',
      '.dsh-canvas-tool-btn{font:inherit;font-size:12px;padding:3px 10px;border-radius:6px;border:1px solid rgba(128,128,128,.35);background:transparent;color:var(--dsw-alias-label-primary, #333);cursor:pointer;white-space:nowrap}',
      '.dsh-canvas-tool-btn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.1))}',
      '.dsh-canvas-image{display:flex;flex-direction:column;gap:6px;min-width:0}',
      '.dsh-canvas-image-box{display:flex;align-items:center;justify-content:center;aspect-ratio:4/3;background:rgba(15,23,42,.045);border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.22));border-radius:12px;overflow:hidden}',
      '.dsh-canvas-image-send{cursor:pointer;border:none;background:transparent;padding:0;width:100%}',
      '.dsh-canvas-image-send:hover{background:rgba(59,130,246,.06);border-color:rgba(59,130,246,.55)}',
      '.dsh-canvas-image-img{width:100%;height:100%;object-fit:contain;display:block}',
      '.dsh-canvas-image-loading{color:var(--dsw-alias-label-tertiary, #999);font-size:12px}',
      '.dsh-canvas-image-meta{display:flex;align-items:center;justify-content:space-between;gap:6px}',
      '.dsh-canvas-image-name{font-size:12px;color:var(--dsw-alias-label-secondary, #666);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '.dsh-canvas-image-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex:none}',
      '.dsh-canvas-add-btn{font:inherit;font-size:12px;padding:2px 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3, rgba(128,128,128,.35));background:transparent;color:var(--dsw-alias-label-primary, #333);cursor:pointer;flex:none}',
      '.dsh-canvas-add-btn:hover{background:var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))}',
      '.dsh-canvas-lightbox{position:fixed;inset:0;z-index:2200;display:flex;align-items:center;justify-content:center;padding:32px;background:rgba(8,12,20,.82);backdrop-filter:blur(10px)}',
      '.dsh-canvas-lightbox-inner{display:flex;max-width:min(94vw,1280px);max-height:92vh;flex-direction:column;overflow:hidden;border-radius:16px;background:#111827;box-shadow:0 24px 80px rgba(0,0,0,.45)}',
      '.dsh-canvas-lightbox-image{display:block;max-width:92vw;max-height:82vh;object-fit:contain;background:#0b0f17}',
      '.dsh-canvas-lightbox-bar{display:flex;align-items:center;gap:8px;padding:10px 12px;color:#f3f4f6}',
      '.dsh-canvas-lightbox-bar span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}',
      '.dsh-canvas-lightbox-bar button{border:1px solid #4b5563;border-radius:7px;background:#1f2937;color:#f9fafb;padding:5px 10px;cursor:pointer}',
      '@media(max-width:720px){.dsh-canvas-images-cols-2,.dsh-canvas-images-cols-3{grid-template-columns:1fr}.dsh-canvas-lightbox{padding:12px}}',
      '.dsh-text-rebuild-overlay{position:absolute;inset:58px 0 0;z-index:35;display:flex;justify-content:flex-end;padding:14px;box-sizing:border-box;background:rgba(5,8,14,.42);backdrop-filter:blur(3px);container-type:inline-size}',
      '.dsh-text-rebuild-panel{display:flex;flex-direction:column;width:min(900px,calc(100% - 12px));max-height:100%;overflow:hidden;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:#1b1e24;color:#f8fafc;box-shadow:0 22px 60px rgba(0,0,0,.44)}',
      '.dsh-text-rebuild-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.1)}',
      '.dsh-text-rebuild-title{font-size:15px;font-weight:700}.dsh-text-rebuild-subtitle{margin-top:4px;color:#9ca3af;font-size:11px}',
      '.dsh-text-rebuild-close{width:30px;height:30px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#252932;color:#e5e7eb;font-size:20px;line-height:1;cursor:pointer}.dsh-text-rebuild-close:disabled{opacity:.4;cursor:wait}',
      '.dsh-text-rebuild-body{display:grid;grid-template-columns:minmax(240px,.9fr) minmax(0,1.1fr);gap:12px;min-height:0;overflow:hidden;padding:12px}',
      '.dsh-text-rebuild-preview{display:flex;align-items:center;justify-content:center;min-height:min(44vh,400px);max-height:min(56vh,520px);overflow:auto;padding:10px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:#0d1015}.dsh-text-rebuild-preview img{display:block;max-width:100%;height:auto;object-fit:contain}',
      '.dsh-text-select-wrap{position:relative;display:inline-block;width:100%;max-width:100%;line-height:0;user-select:none}.dsh-text-select-wrap img{display:block;width:100%;max-width:100%;height:auto;max-height:min(56vh,520px);object-fit:contain;margin:0 auto}.dsh-text-select-overlay{position:absolute;inset:0;cursor:crosshair;touch-action:none}.dsh-text-select-box{position:absolute;border:2px solid #60a5fa;background:rgba(59,130,246,.18);box-shadow:0 0 0 1px rgba(255,255,255,.35);pointer-events:none}.dsh-text-select-hint{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:8px 10px;border-radius:8px;background:rgba(15,23,42,.82);color:#e5e7eb;font-size:12px;white-space:nowrap;pointer-events:none}.dsh-text-select-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:8px}.dsh-text-select-coords{flex:1;min-width:120px;color:#94a3b8;font-size:11px}.dsh-text-select-actions button{padding:5px 8px;border:1px solid rgba(255,255,255,.14);border-radius:7px;background:#252932;color:#e5e7eb;font:11px system-ui,sans-serif;cursor:pointer}.dsh-text-select-actions button:hover:not(:disabled){background:#303640}.dsh-text-select-actions button:disabled{opacity:.45;cursor:not-allowed}.dsh-text-select-empty{margin-top:8px;color:#9ca3af;font-size:11px;line-height:1.4}',
      '.dsh-text-select-zoom{display:block;width:100%;box-sizing:border-box;margin:8px 0 0;padding:7px 9px;border:1px solid rgba(96,165,250,.42);border-radius:7px;background:rgba(37,99,235,.13);color:#bfdbfe;font:11px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.dsh-text-select-zoom:hover{background:rgba(37,99,235,.25)}.dsh-text-zoom-overlay{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(5,8,14,.78);backdrop-filter:blur(5px)}.dsh-text-zoom-dialog{display:flex;flex-direction:column;width:min(1100px,100%);height:min(92%,860px);overflow:hidden;border:1px solid rgba(255,255,255,.16);border-radius:14px;background:#11151c;box-shadow:0 24px 80px rgba(0,0,0,.55)}.dsh-text-zoom-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.1);color:#e5e7eb;font-size:12px}.dsh-text-zoom-head-main{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}.dsh-text-zoom-head-main strong{font-size:13px;color:#f8fafc}.dsh-text-zoom-head-main span{color:#9ca3af;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dsh-text-zoom-tools{display:flex;align-items:center;gap:5px;flex:none}.dsh-text-zoom-tools button{min-width:28px;height:28px;padding:0 8px;border:1px solid rgba(255,255,255,.15);border-radius:7px;background:#252932;color:#e5e7eb;font:600 13px/1 system-ui,sans-serif;cursor:pointer}.dsh-text-zoom-tools button:hover{background:#303640}.dsh-text-zoom-value{min-width:42px;text-align:center;color:#d1d5db;font:11px ui-monospace,SFMono-Regular,monospace}.dsh-text-zoom-tools .dsh-text-zoom-fit{font-size:11px}.dsh-text-zoom-tools .dsh-text-zoom-close{font-size:19px;font-weight:400}.dsh-text-zoom-stage{display:flex;align-items:center;justify-content:center;min-height:0;flex:1;overflow:hidden;padding:14px;background:#0b0f16;touch-action:none}.dsh-text-select-wrap-large{width:auto;max-width:none;line-height:0;flex:none;transform-origin:center center;will-change:transform}.dsh-text-select-wrap-large img{display:block;width:auto;max-width:calc(100vw - 96px);max-height:calc(100vh - 250px);object-fit:contain}.dsh-text-zoom-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid rgba(255,255,255,.1)}.dsh-text-zoom-actions button{padding:6px 10px;border:1px solid rgba(255,255,255,.15);border-radius:7px;background:#252932;color:#e5e7eb;font:11px system-ui,sans-serif;cursor:pointer}.dsh-text-zoom-actions button:hover:not(:disabled){background:#303640}.dsh-text-zoom-actions button:disabled{opacity:.45;cursor:not-allowed}.dsh-text-zoom-empty{padding:10px 14px;border-top:1px solid rgba(255,255,255,.1);color:#9ca3af;font-size:11px}',
      '.dsh-text-rebuild-info{min-width:0;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px}.dsh-text-rebuild-empty{padding:22px 10px;border:1px dashed rgba(255,255,255,.18);border-radius:10px;color:#9ca3af;font-size:12px;text-align:center}',
      '.dsh-text-rebuild-row{padding:9px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:#22262e}.dsh-text-rebuild-row-top{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0;color:#aab2c0;font-size:10px}.dsh-text-rebuild-row-top input{accent-color:#3b82f6}.dsh-text-rebuild-confidence{color:#86efac}.dsh-text-rebuild-box{margin-left:auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#8b95a7;font-family:ui-monospace,SFMono-Regular,monospace}.dsh-text-rebuild-row textarea{box-sizing:border-box;width:100%;min-height:48px;margin-top:6px;resize:vertical;padding:7px 8px;border:1px solid rgba(255,255,255,.12);border-radius:7px;background:#11141a;color:#f8fafc;font:13px/1.45 system-ui,sans-serif;outline:none}.dsh-text-rebuild-row textarea:focus{border-color:#3b82f6}.dsh-text-rebuild-row-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}.dsh-text-rebuild-row-controls label{display:flex;align-items:center;gap:4px;color:#9ca3af;font-size:10px}.dsh-text-rebuild-row-controls input[type=number]{width:54px;padding:4px 5px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:#11141a;color:#e5e7eb;font-size:11px}.dsh-text-rebuild-row-controls input[type=color]{width:26px;height:24px;padding:1px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:#11141a}.dsh-text-rebuild-row-controls select{max-width:108px;min-width:0;padding:4px 5px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:#11141a;color:#e5e7eb;font-size:11px}.dsh-text-rebuild-row-controls button,.dsh-text-rebuild-add{margin-left:auto;padding:4px 8px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:#2a303a;color:#d1d5db;font:11px system-ui,sans-serif;cursor:pointer}.dsh-text-rebuild-row-controls button:hover,.dsh-text-rebuild-add:hover{background:#374151;color:#fff}.dsh-text-rebuild-add{margin:0 0 2px;align-self:flex-start}.dsh-text-rebuild-foot{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.1)}.dsh-text-rebuild-note{flex:1;min-width:0;color:#9ca3af;font-size:11px;line-height:1.45}.dsh-text-rebuild-actions{display:flex;gap:8px;flex:none}.dsh-text-rebuild-actions button{padding:8px 12px;border-radius:8px;font:650 12px system-ui,sans-serif;cursor:pointer}.dsh-text-rebuild-cancel{border:1px solid rgba(255,255,255,.14);background:#252932;color:#e5e7eb}.dsh-text-rebuild-export{border:1px solid #2563eb;background:#2563eb;color:#fff}.dsh-text-rebuild-export:hover{background:#3b82f6}.dsh-text-rebuild-actions button:disabled{opacity:.45;cursor:not-allowed}',
      '@container (max-width:820px){.dsh-text-rebuild-body{grid-template-columns:1fr;overflow:auto}.dsh-text-rebuild-preview{min-height:150px;max-height:min(36vh,300px)}.dsh-text-rebuild-info{min-height:240px}.dsh-text-rebuild-foot{align-items:stretch;flex-direction:column}.dsh-text-rebuild-actions{justify-content:flex-end}}',
      '@media(max-width:760px){.dsh-text-rebuild-overlay{inset:58px 0 0;padding:8px}.dsh-text-rebuild-body{grid-template-columns:1fr;overflow:auto}.dsh-text-rebuild-preview{min-height:140px;max-height:260px}.dsh-text-rebuild-info{min-height:220px}.dsh-text-rebuild-foot{align-items:stretch;flex-direction:column}.dsh-text-rebuild-actions{justify-content:flex-end}}',
      '@media (prefers-color-scheme:light){.dsh-text-rebuild-overlay{background:rgba(226,232,240,.52)}.dsh-text-rebuild-panel{border-color:#d1d5db;background:#fff;color:#111827;box-shadow:0 22px 60px rgba(15,23,42,.2)}.dsh-text-rebuild-head,.dsh-text-rebuild-foot{border-color:#e5e7eb}.dsh-text-rebuild-subtitle,.dsh-text-rebuild-note,.dsh-text-rebuild-empty,.dsh-text-rebuild-row-top,.dsh-text-rebuild-row-controls label{color:#6b7280}.dsh-text-rebuild-close{border-color:#d1d5db;background:#f3f4f6;color:#374151}.dsh-text-rebuild-preview{border-color:#e5e7eb;background:#f8fafc}.dsh-text-select-hint{background:rgba(15,23,42,.78);color:#f8fafc}.dsh-text-select-coords,.dsh-text-select-empty{color:#6b7280}.dsh-text-select-actions button{border:1px solid rgba(96,165,250,.45);background:rgba(37,99,235,.15);color:#bfdbfe}.dsh-text-select-actions button:disabled{opacity:.55;cursor:not-allowed}.dsh-text-select-actions button:hover:not(:disabled){background:rgba(37,99,235,.32);color:#eff6ff}.dsh-text-select-actions button:hover:not(:disabled){background:#e5e7eb}.dsh-text-rebuild-row{border-color:#e5e7eb;background:#f8fafc}.dsh-text-rebuild-row textarea,.dsh-text-rebuild-row-controls input[type=number],.dsh-text-rebuild-row-controls input[type=color],.dsh-text-rebuild-row-controls select{border-color:#d1d5db;background:#fff;color:#111827}.dsh-text-rebuild-row-controls button,.dsh-text-rebuild-add{border-color:#d1d5db;background:#f3f4f6;color:#374151}.dsh-text-rebuild-row-controls button:hover,.dsh-text-rebuild-add:hover{background:#e5e7eb;color:#111827}.dsh-text-rebuild-cancel{border-color:#d1d5db;background:#fff;color:#374151}}',
      '@media (prefers-color-scheme:light){.dsh-text-select-zoom{border-color:#93c5fd;background:#eff6ff;color:#1d4ed8}.dsh-text-zoom-overlay{background:rgba(226,232,240,.78)}.dsh-text-zoom-dialog{border-color:#d1d5db;background:#fff;box-shadow:0 24px 80px rgba(15,23,42,.25)}.dsh-text-zoom-head{border-color:#e5e7eb;color:#111827}.dsh-text-zoom-head button,.dsh-text-zoom-actions button{border-color:#d1d5db;background:#f3f4f6;color:#374151}.dsh-text-zoom-stage{background:#f8fafc}.dsh-text-zoom-actions{border-color:#e5e7eb}.dsh-text-zoom-empty{border-color:#e5e7eb;color:#6b7280}}',
      '.dsh-canvas-overlay{position:fixed;top:0;right:0;bottom:0;z-index:1000;display:flex;flex-direction:column;container-type:inline-size;background:var(--dsw-alias-bg-base,#15171c);border-left:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.1));color:var(--dsw-alias-label-primary,#e5e7eb);pointer-events:auto}',
      '.dsh-canvas-overlay-hidden{display:none!important}',
      /* Windows 自绘标题栏避让:下移画布,高度取应用自己的标题栏变量(继承自 frame 层) */
      /* Windows 标题栏避让:精确值由客户端实测写内联 style.top(1.9.2 纯 CSS var 方案 Win 实机未生效) */
      '.dsh-canvas-overlay-below-titlebar{top:40px}',
      '.dsh-canvas-resizer{position:absolute;left:-3px;top:0;bottom:0;width:8px;cursor:col-resize;z-index:5;touch-action:none}',
      '.dsh-canvas-resizer:hover,.dsh-canvas-resizer:active{background:rgba(0,120,255,.25)}',
      '.dsh-canvas-toolbar{position:relative;display:flex;align-items:center;align-content:center;gap:7px 8px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.09));background:var(--dsw-alias-bg-layer-1,#1b1e24);color:var(--dsw-alias-label-primary,#e5e7eb);flex:none;overflow:visible}',
      '.dsh-canvas-title{font-weight:650;font-size:14px;white-space:nowrap;color:var(--dsw-alias-label-primary,#f8fafc)}',
      '.dsh-canvas-project{display:inline-flex;align-items:center;gap:5px;font:600 11px ui-rounded,"SF Pro Rounded",sans-serif;padding:4px 8px;border:1px solid rgba(96,165,250,.18);border-radius:7px;background:rgba(37,99,235,.16);color:#93c5fd;max-width:180px;white-space:nowrap;cursor:pointer}',
      '.dsh-canvas-project:hover{background:rgba(37,99,235,.27);color:#bfdbfe}',
      '.dsh-canvas-project-label{min-width:0;overflow:hidden;text-overflow:ellipsis}',
      '.dsh-canvas-project-chevron{font-size:10px;opacity:.72;flex:none}',
      '.dsh-canvas-status{font-size:11px;padding:2px 8px;border-radius:999px;white-space:nowrap}',
      '.dsh-canvas-status-ready{background:#e6f6e6;color:#1a7f1a}',
      '.dsh-canvas-status-loading{background:#fff4e0;color:#b26a00}',
      '.dsh-canvas-status-error{background:#fde8e8;color:#b00}',
      '.dsh-canvas-operation-progress{display:inline-flex;align-items:center;gap:6px;min-width:112px;max-width:170px;flex:none;color:#cbd5e1;font-size:11px;white-space:nowrap}',
      '.dsh-canvas-operation-progress-track{position:relative;width:76px;height:5px;overflow:hidden;border-radius:99px;background:rgba(148,163,184,.24)}',
      '.dsh-canvas-operation-progress-fill{display:block;height:100%;border-radius:inherit;background:#60a5fa;transition:width .25s ease}',
      '.dsh-canvas-operation-progress-fill.is-indeterminate{width:38%;animation:dsh-canvas-progress 1.2s ease-in-out infinite}',
      '@keyframes dsh-canvas-progress{0%{transform:translateX(-140%)}100%{transform:translateX(300%)}}',
      '.dsh-canvas-hint{font-size:12px;color:var(--dsw-alias-label-tertiary,#8b95a7);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-feedback{font-size:12px;color:var(--dsw-alias-state-success-primary,#86efac);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-tb{font:inherit;font-size:13px;padding:5px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.13));background:var(--dsw-alias-bg-layer-2,#252932);color:var(--dsw-alias-label-primary,#e5e7eb);cursor:pointer;white-space:nowrap}',
      '.dsh-canvas-tb:hover{background:var(--dsw-alias-interactive-bg-hover,#303640);border-color:var(--dsw-alias-border-l3,rgba(255,255,255,.2));color:var(--dsw-alias-label-primary,#fff)}',
      '.dsh-canvas-tb-close{font-weight:600}',
      '.dsh-canvas-more-menu{position:absolute;z-index:24;right:68px;top:calc(100% - 2px);width:190px;padding:6px;border:1px solid rgba(255,255,255,.12);border-radius:10px;background:#1d2027;box-shadow:0 16px 38px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:3px}',
      '.dsh-canvas-more-menu button{font:inherit;font-size:12px;text-align:left;padding:8px 10px;border:0;border-radius:7px;background:transparent;color:#e5e7eb;cursor:pointer}',
      '.dsh-canvas-more-menu button:hover:not(:disabled){background:#2b3039;color:#fff}',
      '.dsh-canvas-more-menu button:disabled{opacity:.38;cursor:not-allowed}',
      '.dsh-canvas-more-menu .dsh-canvas-more-danger{color:#fca5a5}',
      '.dsh-canvas-engine-card{display:flex;flex-direction:column;gap:12px;width:min(620px,100%);max-height:calc(100vh - 110px);overflow:auto;box-sizing:border-box;padding:16px;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:#1d2027;color:#e5e7eb;box-shadow:0 20px 56px rgba(0,0,0,.46)}',
      '.dsh-canvas-engine-loading{padding:22px 8px;text-align:center;color:#9ca3af;font-size:12px}',
      '.dsh-canvas-engine-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '.dsh-canvas-engine-option{display:flex;align-items:flex-start;gap:8px;padding:10px;border:1px solid rgba(255,255,255,.12);border-radius:9px;background:#252932;cursor:pointer}',
      '.dsh-canvas-engine-option:has(input:checked){border-color:#3b82f6;background:rgba(37,99,235,.16);box-shadow:0 0 0 1px rgba(59,130,246,.22)}',
      '.dsh-canvas-engine-option input{margin-top:2px;accent-color:#3b82f6}',
      '.dsh-canvas-engine-option span{display:flex;min-width:0;flex-direction:column;gap:4px}.dsh-canvas-engine-option strong{display:flex;align-items:center;gap:6px;font-size:12px}.dsh-canvas-engine-option small{color:#9ca3af;font-size:10px;line-height:1.4}',
      '.dsh-canvas-engine-badge{display:inline-flex;padding:2px 6px;border-radius:99px;background:rgba(245,158,11,.14);color:#fbbf24;font:normal 9px/1.4 system-ui,sans-serif}.dsh-canvas-engine-badge.is-ready{background:rgba(34,197,94,.14);color:#86efac}',
      '.dsh-canvas-engine-setup{display:flex;flex-direction:column;gap:10px;padding:11px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:#171a20}',
      '.dsh-canvas-engine-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.dsh-canvas-engine-steps>div{display:flex;align-items:flex-start;gap:7px;padding:8px;border-radius:8px;background:#22262e;color:#cbd5e1}.dsh-canvas-engine-steps b{display:grid;place-items:center;width:20px;height:20px;flex:none;border-radius:50%;background:#374151;color:#d1d5db;font-size:10px}.dsh-canvas-engine-steps .is-done b{background:#166534;color:#bbf7d0}.dsh-canvas-engine-steps span{display:flex;min-width:0;flex-direction:column;gap:2px;font-size:11px;font-weight:650}.dsh-canvas-engine-steps small{color:#8b95a7;font-size:9px;line-height:1.35;font-weight:400}',
      '.dsh-canvas-engine-inline-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.dsh-canvas-engine-inline-actions .dsh-canvas-tb:last-child{margin-left:auto}',
      '.dsh-canvas-engine-api-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.dsh-canvas-engine-key{grid-column:1/-1}',
      '.dsh-canvas-engine-field{display:flex;align-items:center;gap:9px;color:#aab2c0;font-size:11px}.dsh-canvas-engine-field>span{display:flex;width:105px;flex:none;flex-direction:column;gap:2px;font-weight:650}.dsh-canvas-engine-field small{color:#7f8999;font-size:9px;line-height:1.3;font-weight:400}.dsh-canvas-engine-field input{flex:1;min-width:0;box-sizing:border-box;padding:8px 9px;border:1px solid rgba(255,255,255,.14);border-radius:7px;background:#11141a;color:#f8fafc;font:12px system-ui,sans-serif;outline:none}.dsh-canvas-engine-field input:focus{border-color:#3b82f6}',
      '.dsh-canvas-engine-note{color:#9ca3af;font-size:10px;line-height:1.45}.dsh-canvas-engine-error,.dsh-canvas-engine-notice{padding:8px 10px;border-radius:7px;font-size:11px;line-height:1.4}.dsh-canvas-engine-error{background:rgba(239,68,68,.12);color:#fca5a5}.dsh-canvas-engine-notice{background:rgba(34,197,94,.1);color:#86efac}',
      '.dsh-canvas-project-dialog{position:absolute;z-index:20;top:58px;left:50%;transform:translateX(-50%);width:min(580px,calc(100% - 40px));max-height:calc(100% - 84px);overflow:auto;box-sizing:border-box;padding:16px;border:1px solid var(--dsw-alias-border-l2,rgba(15,23,42,.14));border-radius:14px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);box-shadow:0 18px 48px rgba(15,23,42,.2);display:flex;flex-direction:column;gap:11px}',
      '.dsh-canvas-project-dialog-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '.dsh-canvas-project-dialog-title{font-size:14px;font-weight:650;color:var(--dsw-alias-label-primary,#111827)}',
      '.dsh-canvas-project-subtitle{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280);margin-top:-4px}',
      '.dsh-canvas-project-dialog-heading .dsh-canvas-project-subtitle{margin-top:3px}',
      '.dsh-canvas-project-dialog-close{width:28px;height:28px;padding:0;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#252932;color:#cbd5e1;font-size:20px;line-height:1;cursor:pointer}',
      '.dsh-canvas-project-dialog-close:hover{background:#303640;color:#fff}',
      '.dsh-canvas-project-current{display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid rgba(96,165,250,.25);border-radius:11px;background:rgba(37,99,235,.11)}',
      '.dsh-canvas-project-current-empty{justify-content:center;border-style:dashed;background:transparent;color:#9ca3af;font-size:12px}',
      '.dsh-canvas-project-current-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:9px;background:rgba(59,130,246,.2);color:#93c5fd;font-size:18px;flex:none}',
      '.dsh-canvas-project-current-main{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}',
      '.dsh-canvas-project-current-main small{font-size:10px;color:#86efac}',
      '.dsh-canvas-project-current-main strong{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-project-current-main code{font:10px ui-monospace,SFMono-Regular,monospace;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-project-section-title{font-size:11px;font-weight:650;letter-spacing:.02em;color:var(--dsw-alias-label-secondary,#6b7280);text-transform:uppercase}',
      '.dsh-canvas-project-input{box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:#11141a;color:#f8fafc;font:13px system-ui,sans-serif;outline:none}',
      '.dsh-canvas-project-input:focus{border-color:#3b82f6;box-shadow:0 0 0 2px rgba(59,130,246,.18)}',
      '.dsh-canvas-project-actions{display:flex;justify-content:flex-end;gap:8px}',
      '.dsh-canvas-project-confirm{background:#3b82f6;color:#fff;border-color:#3b82f6}',
      '.dsh-canvas-project-confirm:hover{background:#2563eb}',
      '.dsh-canvas-project-list{display:flex;flex-direction:column;gap:7px;max-height:360px;overflow:auto;padding:2px}',
      '.dsh-canvas-project-empty{padding:28px 14px;border:1px dashed #d1d5db;border-radius:10px;text-align:center;color:#6b7280;font-size:12px}',
      '.dsh-canvas-project-error{color:#b91c1c;background:#fef2f2}',
      '.dsh-canvas-project-card,.dsh-canvas-folder-card{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2,#e5e7eb);border-radius:10px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2937);text-align:left;display:flex;align-items:center;gap:8px;padding:5px 7px;transition:border-color .12s,background .12s}',
      '.dsh-canvas-project-card:hover,.dsh-canvas-folder-card:hover{border-color:var(--dsw-alias-accent,#3b82f6);background:var(--dsw-alias-bg-layer-2,rgba(59,130,246,.06))}',
      '.dsh-canvas-project-card-current{border-color:#3b82f6;background:rgba(37,99,235,.16);box-shadow:0 0 0 1px rgba(59,130,246,.24)}',
      '.dsh-canvas-project-card-open{display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding:5px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer}',
      '.dsh-canvas-project-card-open:hover{background:rgba(255,255,255,.045)}',
      '.dsh-canvas-project-card-icon{display:grid;place-items:center;width:32px;height:32px;border-radius:8px;background:#e0e7ff;color:#4338ca;font-size:18px;flex:none}',
      '.dsh-canvas-project-card-main{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}',
      '.dsh-canvas-project-card-main strong{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-project-card-main small,.dsh-canvas-project-card-open time{font-size:11px;color:#9ca3af;font-weight:400}',
      '.dsh-canvas-project-card-actions{display:flex;align-items:center;gap:3px;flex:none}',
      '.dsh-canvas-project-card-actions button{padding:5px 7px;border:0;border-radius:6px;background:transparent;color:#aab2c0;font:11px system-ui,sans-serif;cursor:pointer}',
      '.dsh-canvas-project-card-actions button:hover{background:rgba(255,255,255,.08);color:#fff}',
      '.dsh-canvas-project-card-actions .dsh-canvas-project-card-delete:hover{background:rgba(239,68,68,.12);color:#fca5a5}',
      '.dsh-canvas-folder-card span:nth-child(2){flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-browser-path{padding:7px 9px;border-radius:7px;background:#11141a;color:#aab2c0;font:11px ui-monospace,SFMono-Regular,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-canvas-frame-wrap{flex:1;min-height:0;position:relative;container-type:size}',
      '.dsh-canvas-frame{position:absolute;top:0;left:0;right:0;bottom:0;width:100%;height:100%;border:none;display:block}'
      ,'@media (prefers-color-scheme:light){.dsh-canvas-overlay{color-scheme:light}.dsh-canvas-project{background:#eef2ff;border-color:#dbeafe;color:#4338ca}.dsh-canvas-project:hover{background:#e0e7ff;color:#3730a3}.dsh-canvas-more-menu{background:#fff;border-color:rgba(15,23,42,.14);box-shadow:0 16px 38px rgba(15,23,42,.18)}.dsh-canvas-more-menu button{color:#1f2937}.dsh-canvas-more-menu button:hover:not(:disabled){background:#f3f4f6;color:#111827}.dsh-canvas-more-menu .dsh-canvas-more-danger{color:#b91c1c}.dsh-canvas-engine-dialog{background:rgba(226,232,240,.52)}.dsh-canvas-engine-card{background:#fff;border-color:rgba(15,23,42,.14);color:#1f2937;box-shadow:0 18px 48px rgba(15,23,42,.2)}.dsh-canvas-engine-option{background:#f8fafc;border-color:#e5e7eb}.dsh-canvas-engine-option:has(input:checked){background:#eff6ff;border-color:#60a5fa}.dsh-canvas-engine-option small,.dsh-canvas-engine-note{color:#6b7280}.dsh-canvas-engine-field{color:#64748b}.dsh-canvas-engine-field input{background:#fff;border-color:#d1d5db;color:#111827}.dsh-canvas-engine-error{background:#fef2f2;color:#b91c1c}.dsh-canvas-project-dialog{background:#fff;border-color:rgba(15,23,42,.14);box-shadow:0 18px 48px rgba(15,23,42,.2)}.dsh-canvas-project-dialog-title{color:#111827}.dsh-canvas-project-subtitle{color:#6b7280}.dsh-canvas-project-dialog-close{background:#fff;border-color:rgba(15,23,42,.14);color:#64748b}.dsh-canvas-project-dialog-close:hover{background:#f3f4f6;color:#111827}.dsh-canvas-project-current{background:#eff6ff;border-color:#bfdbfe}.dsh-canvas-project-current-empty{background:transparent;color:#6b7280}.dsh-canvas-project-current-icon{background:#dbeafe;color:#2563eb}.dsh-canvas-project-current-main small{color:#15803d}.dsh-canvas-project-current-main code{color:#64748b}.dsh-canvas-project-section-title{color:#6b7280}.dsh-canvas-project-input{background:#fff;border-color:rgba(15,23,42,.2);color:#111827}.dsh-canvas-project-card,.dsh-canvas-folder-card{background:#fff;border-color:#e5e7eb;color:#1f2937}.dsh-canvas-project-card:hover,.dsh-canvas-folder-card:hover{background:#f8fbff;border-color:#93c5fd}.dsh-canvas-project-card-current{background:#eff6ff;border-color:#60a5fa;box-shadow:0 0 0 1px #bfdbfe}.dsh-canvas-project-card-open:hover{background:#f3f4f6}.dsh-canvas-project-card-main small,.dsh-canvas-project-card-open time{color:#6b7280}.dsh-canvas-project-card-actions button{color:#64748b}.dsh-canvas-project-card-actions button:hover{background:#f3f4f6;color:#111827}.dsh-canvas-project-card-actions .dsh-canvas-project-card-delete:hover{background:#fef2f2;color:#b91c1c}.dsh-canvas-browser-path{background:#f3f4f6;color:#4b5563}.dsh-canvas-project-empty{border-color:#d1d5db;color:#6b7280}.dsh-canvas-project-error{background:#fef2f2;color:#b91c1c}}'
      ,'@media (prefers-color-scheme:dark){.dsh-canvas-overlay{color-scheme:dark}}'
      ,'@media (prefers-color-scheme:light){.dsh-canvas-engine-badge{background:#fff7ed;color:#c2410c}.dsh-canvas-engine-badge.is-ready{background:#ecfdf5;color:#047857}.dsh-canvas-engine-setup{background:#f8fafc;border-color:#e2e8f0}.dsh-canvas-engine-steps>div{background:#fff;color:#334155;border:1px solid #e5e7eb}.dsh-canvas-engine-steps b{background:#e5e7eb;color:#475569}.dsh-canvas-engine-steps .is-done b{background:#dcfce7;color:#166534}.dsh-canvas-engine-steps small,.dsh-canvas-engine-field small{color:#64748b}.dsh-canvas-engine-notice{background:#ecfdf5;color:#047857}}'
      ,'@media (prefers-color-scheme:light){.dsh-text-rebuild-overlay{background:rgba(241,245,249,.58)}.dsh-text-rebuild-panel{background:#fff;color:#111827;border-color:rgba(15,23,42,.14);box-shadow:0 22px 60px rgba(15,23,42,.2)}.dsh-text-rebuild-head,.dsh-text-rebuild-foot{border-color:rgba(15,23,42,.1)}.dsh-text-rebuild-subtitle,.dsh-text-rebuild-note,.dsh-text-rebuild-empty,.dsh-text-rebuild-row-top,.dsh-text-rebuild-row-controls label{color:#64748b}.dsh-text-rebuild-close{background:#f8fafc;border-color:#e5e7eb;color:#334155}.dsh-text-rebuild-preview{background:#f1f5f9;border-color:#e2e8f0}.dsh-text-rebuild-row{background:#f8fafc;border-color:#e2e8f0}.dsh-text-rebuild-row textarea,.dsh-text-rebuild-row-controls input[type=number],.dsh-text-rebuild-row-controls input[type=color],.dsh-text-rebuild-row-controls select{background:#fff;border-color:#cbd5e1;color:#111827}.dsh-text-rebuild-row-controls button,.dsh-text-rebuild-add{background:#f1f5f9;border-color:#cbd5e1;color:#334155}.dsh-text-rebuild-cancel{background:#fff;border-color:#cbd5e1;color:#334155}}'
      ,'@container (max-width:920px){.dsh-canvas-toolbar{flex-wrap:wrap}.dsh-canvas-hint,.dsh-canvas-feedback{order:20;flex:1 0 calc(100% - 24px);min-height:16px}.dsh-canvas-project{max-width:110px}.dsh-canvas-tb{padding:5px 9px;font-size:12px}}'
      ,'@container (max-width:680px){.dsh-canvas-status{display:none}.dsh-canvas-title{font-size:13px}.dsh-canvas-project{max-width:92px}.dsh-canvas-toolbar{gap:6px;padding:7px 9px}.dsh-canvas-tb{padding:5px 7px;font-size:11px}}'
      ,'/* 聊天生图:生成中占位徽标与自动上画布开关(v1.9) */'
      ,'.dsh-canvas-gen-ask{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:5px 10px;border-radius:9px;background:rgba(10,132,255,.08);border:1px solid rgba(10,132,255,.3);font-size:12px;max-width:100%}'
      ,'.dsh-canvas-gen-ask-text{color:var(--dsw-alias-label-primary,#1f2328)}'
      ,'.dsh-canvas-gen-ask button{padding:3px 9px;border:1px solid rgba(10,132,255,.4);border-radius:6px;background:#fff;color:#0a84ff;font-size:12px;cursor:pointer;white-space:nowrap}'
      ,'.dsh-canvas-gen-ask button:hover{background:rgba(10,132,255,.1)}'
      ,'.dsh-canvas-gen-ask .dsh-canvas-gen-ask-dismiss{border-color:var(--dsw-alias-border-l2,#e2e2e6);color:var(--dsw-alias-label-secondary,#6b7280);background:transparent}'
      ,'.dsh-canvas-project-reason{margin:0 0 10px;padding:9px 12px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-accent,#0a84ff) 10%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-accent,#0a84ff) 35%,transparent);color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;line-height:18px}'
      ,'.dsh-canvas-engine-autoadd{margin:10px 14px 0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,#e2e2e6);border-radius:10px;background:var(--dsw-alias-bg-layer-1,#fafafa)}'
      ,'.dsh-canvas-engine-autoadd-row{display:flex;align-items:flex-start;gap:9px;cursor:pointer}'
      ,'.dsh-canvas-engine-autoadd-row input{margin-top:3px;flex:0 0 auto}'
      ,'.dsh-canvas-engine-autoadd-row span{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary,#1f2328)}'
      ,'.dsh-canvas-engine-autoadd-row small{display:block;margin-top:3px;font-size:11px;line-height:16px;font-weight:400;color:var(--dsw-alias-label-secondary,#6b7280)}'
      ,'/* 聊天输入区生图比例选择(v1.9.2):芯片 + 向上弹出的比例卡片网格 */'
      ,'.dsh-canvas-ratio-wrap{position:relative;display:inline-flex;flex:none}'
      ,'.dsh-canvas-ratio-chip{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;line-height:1;padding:5px 12px;border-radius:999px;border:1px solid rgba(128,128,128,.4);background:transparent;color:var(--dsw-alias-label-primary,#333);cursor:pointer;white-space:nowrap}'
      ,'.dsh-canvas-ratio-chip:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}'
      ,'.dsh-canvas-ratio-chip-set{border-color:rgba(59,130,246,.55);background:rgba(59,130,246,.1);color:#1d4ed8}'
      ,'.dsh-canvas-ratio-chip-caret{font-size:10px;opacity:.6;transform:translateY(1px)}'
      ,'.dsh-canvas-ratio-pop{position:fixed;z-index:9999;width:328px;box-sizing:border-box;padding:12px;border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#e2e2e6);box-shadow:0 10px 30px rgba(0,0,0,.16);transform:translateY(calc(-100% - 10px));display:flex;flex-direction:column;gap:8px}'
      ,'.dsh-canvas-ratio-pop-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#6b7280)}'
      ,'.dsh-canvas-ratio-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}'
      ,'.dsh-canvas-ratio-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:66px;padding:8px 2px 7px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,#e5e7eb);background:transparent;cursor:pointer;font:inherit}'
      ,'.dsh-canvas-ratio-card:hover{border-color:rgba(59,130,246,.5);background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}'
      ,'.dsh-canvas-ratio-card.is-selected{border-color:#3b82f6;background:rgba(59,130,246,.1)}'
      ,'.dsh-canvas-ratio-card-icon{display:block;width:15px;height:15px;border:1.6px solid var(--dsw-alias-label-primary,#4b5563);border-radius:3px;flex:none}'
      ,'.dsh-canvas-ratio-card.is-selected .dsh-canvas-ratio-card-icon{border-color:#1d4ed8}'
      ,'.dsh-canvas-ratio-icon-auto{border-style:dashed;border-color:var(--dsw-alias-label-secondary,#9ca3af)}'
      ,'.dsh-canvas-ratio-card-label{font-size:11.5px;line-height:1;color:var(--dsw-alias-label-primary,#1f2328)}'
      ,'.dsh-canvas-ratio-card.is-selected .dsh-canvas-ratio-card-label{color:#1d4ed8;font-weight:600}'
      ,'.dsh-canvas-ratio-card-px{font-size:10px;line-height:1;color:var(--dsw-alias-label-secondary,#9ca3af)}'
      ,'.dsh-canvas-ratio-auto{display:flex;align-items:center;justify-content:center;gap:6px;padding:6px;border-radius:8px;border:1px dashed var(--dsw-alias-border-l2,#d1d5db);background:transparent;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer}'
      ,'.dsh-canvas-ratio-auto:hover{border-color:rgba(59,130,246,.55);color:#1d4ed8}'
      ,'.dsh-canvas-ratio-auto.is-selected{border-style:solid;border-color:#3b82f6;color:#1d4ed8;background:rgba(59,130,246,.08)}'
      ,'.dsh-canvas-ratio-count-row{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}'
      ,'.dsh-canvas-ratio-count{padding:6px 0;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,#e5e7eb);background:transparent;font:inherit;font-size:12px;color:var(--dsw-alias-label-primary,#1f2328);cursor:pointer}'
      ,'.dsh-canvas-ratio-count:hover{border-color:rgba(59,130,246,.5);background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}'
      ,'.dsh-canvas-ratio-count.is-selected{border-color:#3b82f6;background:rgba(59,130,246,.1);color:#1d4ed8;font-weight:600}'
      ,'.dsh-canvas-ratio-pop-note{font-size:10.5px;line-height:14px;color:var(--dsw-alias-label-secondary,#9ca3af)}'
      ,`
/* Shared workbench surfaces. All breakpoints are panel widths. */
.dsh-canvas-overlay{
 --cw-bg:var(--dsw-alias-bg-base,#f6f7fa);--cw-surface:var(--dsw-alias-bg-layer-1,#fff);
 --cw-ink:var(--dsw-alias-label-primary,#202630);--cw-muted:var(--dsw-alias-label-secondary,#616b7b);
 --cw-line:var(--dsw-alias-border-l2,#dde1e8);--cw-hover:color-mix(in srgb,var(--cw-ink) 6%,transparent);
 --cw-blue:#405bd9;--cw-selected:color-mix(in srgb,var(--cw-blue) 11%,transparent);
 --cw-shadow:0 12px 36px #10193117,0 2px 6px #0f193110;
 --cw-height:52px;box-sizing:border-box;color:var(--cw-ink);font-family:"PingFang SC","Microsoft YaHei",sans-serif;
}
[data-ds-dark-theme] .dsh-canvas-overlay{--cw-blue:#9dafff;--cw-shadow:0 12px 38px #0005;color-scheme:dark}
.dsh-canvas-overlay :is(button,[tabindex]):focus-visible{outline:2px solid var(--cw-blue);outline-offset:-2px}
.dsh-canvas-overlay button:disabled{opacity:.45;cursor:not-allowed}
.dsh-canvas-overlay button svg{flex:none}
.dsh-canvas-resizer:after{content:"";position:absolute;left:1px;top:calc(50% - 19px);height:38px;width:3px;border-radius:9px;background:color-mix(in srgb,var(--cw-ink) 19%,transparent)}
.dsh-canvas-overlay .dsh-canvas-toolbar{box-sizing:border-box;height:var(--cw-height);padding:0 10px;gap:3px;flex-wrap:nowrap;background:var(--cw-surface);border-color:var(--cw-line);color:var(--cw-ink);z-index:55;-webkit-app-region:no-drag}
.dsh-canvas-overlay :is(.cw-action,.cw-project,.cw-sync){display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;box-sizing:border-box;height:32px;padding:0 8px;cursor:pointer;background:transparent;border:0;border-radius:8px;font:500 12px/1 "PingFang SC","Microsoft YaHei",sans-serif;color:var(--cw-ink);white-space:nowrap;transition:background .14s}
.dsh-canvas-overlay .cw-project{min-width:0;max-width:34%;padding:0 4px;flex:0 1 auto;gap:7px}
.cw-project .dsh-canvas-title{color:inherit;font-size:13px;line-height:21px}
.cw-project>svg{color:var(--cw-muted)}
.cw-logo{display:grid;place-items:center;width:26px;height:26px;border-radius:7px;background:#405bd9;color:white;flex:none}
.dsh-canvas-overlay :is(.cw-action,.cw-project,.cw-sync):hover:not(:disabled){background:var(--cw-hover);color:var(--cw-ink)}
.dsh-canvas-overlay .cw-sync{font-weight:400;color:var(--cw-muted);font-size:11px;padding:0 6px;gap:5px}
.cw-sync i{width:6px;height:6px;border-radius:50%;background:#20ac81}
.cw-sync.is-dirty i,.cw-sync.is-saving i{background:#e4972b}
.cw-sync.is-error i{background:#dc4343}
.cw-sync.is-saving i,.cw-tasks[data-busy=true] svg{animation:cw-pulse .8s ease-in-out alternate infinite}
@keyframes cw-pulse{to{opacity:.38}}
.cw-spacer{flex:1}
.cw-divider{height:17px;width:1px;background:var(--cw-line);margin:0 3px}
.dsh-canvas-overlay .cw-action:is([aria-expanded=true],[aria-pressed=true],.cw-export){background:var(--cw-selected);color:var(--cw-blue)}
.dsh-canvas-overlay .cw-export:hover:not(:disabled){background:#405bd9;color:white}
.dsh-canvas-overlay :is(.dsh-canvas-more-menu,.dsh-arrange-pop){box-sizing:border-box;background:var(--cw-surface);color:var(--cw-ink);border:1px solid var(--cw-line);border-radius:14px;box-shadow:var(--cw-shadow);right:10px;top:calc(100% + 6px);max-width:calc(100% - 20px);max-height:calc(100vh - 115px);overflow:auto}
.dsh-canvas-overlay .dsh-canvas-more-menu{width:254px;padding:6px;gap:1px}
.dsh-canvas-overlay .dsh-canvas-more-menu button{color:var(--cw-ink);flex:none;line-height:17px;padding:8px 10px}
.dsh-canvas-overlay .dsh-canvas-more-menu button:hover:not(:disabled){color:var(--cw-ink);background:var(--cw-hover)}
.cw-group{margin-top:4px;border-top:1px solid var(--cw-line);padding:10px 10px 3px;font-size:11px;color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-canvas-more-menu .dsh-canvas-more-danger{color:#da4747;margin-top:3px;border-top:1px solid var(--cw-line)}
.dsh-canvas-overlay .dsh-arrange-pop{width:260px;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px}
.dsh-arrange-field{grid-column:1/-1}
.dsh-canvas-overlay .dsh-arrange-field select{background:var(--cw-hover);color:var(--cw-ink);flex:1;min-width:0}
.dsh-canvas-overlay .dsh-arrange-pop button:not(.dsh-arrange-run){color:var(--cw-ink);background:var(--cw-hover)}
.cw-notice{display:flex;align-items:center;gap:8px;max-width:calc(100% - 32px);width:max-content;position:absolute;left:50%;transform:translateX(-50%);bottom:70px;z-index:60;box-sizing:border-box;padding:6px 7px 6px 14px;border:1px solid var(--cw-line);border-radius:12px;background:var(--cw-surface);box-shadow:var(--cw-shadow);font-size:12px;line-height:1.65;overflow-wrap:anywhere}
.cw-notice-text{max-height:24vh;overflow:auto;white-space:pre-line}
.cw-notice.is-error{border-left:3px solid #e68442}
.cw-notice .dsh-canvas-operation-progress{color:var(--cw-muted)}
.cw-notice.cw-import-progress{width:min(318px,calc(100% - 24px));padding:12px 14px;gap:12px}
.cw-import-progress div{flex:1;display:grid;min-width:0;gap:4px}
.cw-import-progress small{font-size:12px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;color:var(--cw-muted)}
.cw-import-progress progress{width:100%;height:5px;accent-color:var(--cw-blue)}
.cw-import-progress button,.cw-notice .cw-notice-undo{flex:none;color:var(--cw-blue);background:var(--cw-selected);border:0;border-radius:8px;font:inherit;height:32px;padding-inline:10px;cursor:pointer}
.cw-welcome,.cw-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;padding:16px;box-sizing:border-box;background-color:var(--cw-bg);font-size:13px;text-align:center;overflow:auto}
.cw-welcome{background-image:radial-gradient(ellipse at center,var(--cw-bg) 15%,transparent 68%),radial-gradient(color-mix(in srgb,var(--cw-muted) 18%,transparent) .8px,transparent 1px);background-size:100% 100%,19px 19px}
.cw-paper{width:72px;height:62px;position:relative;margin-bottom:24px;flex:none}
.cw-paper i{position:absolute;inset:0;display:grid;place-items:center;border:1px solid var(--cw-line);border-radius:12px;box-shadow:0 5px 12px #1b224415}
.cw-paper i:first-child{transform:translate(-18px,3px) rotate(-16deg);background:#98d7ca}
.cw-paper i:nth-child(2){transform:translate(18px,3px) rotate(16deg);background:#9baffd}
.cw-paper i:last-child{background:var(--cw-surface);color:var(--cw-blue)}
.cw-welcome h2{margin:0 0 8px;font-size:21px;font-weight:650;letter-spacing:.02em}
.cw-welcome p{margin:0 0 22px;color:var(--cw-muted);line-height:1.7}
.cw-start{display:flex;gap:9px}
.cw-start button{cursor:pointer;display:flex;align-items:center;gap:6px;height:37px;padding:0 15px;border-radius:9px;color:var(--cw-ink);background:var(--cw-surface);border:1px solid var(--cw-line);font-size:13px;font-weight:550}
.cw-start button:hover{border-color:var(--cw-blue)}
.cw-start .cw-primary,.dsh-canvas-overlay .dsh-canvas-tb.dsh-canvas-project-confirm{background:#405bd9;color:#fff;border-color:#405bd9}
.cw-start .cw-primary:hover,.dsh-canvas-overlay .dsh-canvas-tb.dsh-canvas-project-confirm:hover{background:#344cbe}
.cw-loading:before{content:"";width:20px;height:20px;border:2px solid var(--cw-line);border-top-color:var(--cw-blue);border-radius:50%;animation:cw-spin .85s linear infinite;margin:12px}
.cw-loading:has(button):before{display:none}
@keyframes cw-spin{to{transform:rotate(360deg)}}
.dsh-canvas-overlay .dsh-canvas-project-dialog{width:min(530px,calc(100% - 20px));max-height:calc(100% - 74px);border-color:var(--cw-line);box-shadow:var(--cw-shadow);gap:14px;padding:18px;background:var(--cw-surface);color:var(--cw-ink);z-index:52}
.dsh-canvas-overlay .dsh-canvas-project-dialog>*{flex:none}
.dsh-canvas-overlay .dsh-canvas-project-list{gap:3px;max-height:min(38vh,350px)}
.dsh-canvas-overlay .dsh-canvas-project-actions{flex-wrap:wrap}
.dsh-canvas-overlay .dsh-canvas-project-current{background:var(--cw-selected);border-color:transparent}
.dsh-canvas-overlay :is(.dsh-canvas-project-current-main small,.dsh-canvas-project-card-actions button,.dsh-canvas-project-current-main code,.dsh-canvas-project-current-empty){color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-canvas-project-card-actions button:hover{background:var(--cw-hover);color:var(--cw-ink)}
.dsh-canvas-overlay :is(.dsh-canvas-project-input,.dsh-canvas-browser-path){background:var(--cw-hover);color:var(--cw-ink);border-color:var(--cw-line)}
.dsh-canvas-project-error{padding:8px;border-radius:7px;font-size:12px}
.dsh-canvas-overlay .dsh-materials-overlay{top:var(--cw-height)}
.dsh-canvas-overlay .dsh-canvas-engine-card{max-height:100%}
.dsh-canvas-overlay .dsh-canvas-engine-card>*{flex-shrink:0}
.dsh-canvas-overlay .dsh-materials-panel{max-width:100%;border-radius:0;box-shadow:-5px 0 16px #1019310a;box-sizing:border-box;overflow:auto}
.dsh-canvas-overlay .dsh-materials-panel>*:not(.dsh-materials-body){flex-shrink:0}
.dsh-canvas-overlay .dsh-materials-body{min-height:104px}
.dsh-canvas-overlay :is(.dsh-materials-organize,.dsh-materials-tagfilter,.dsh-materials-selection-actions,.dsh-materials-preview-bar){flex-wrap:wrap}
.dsh-canvas-overlay .dsh-materials-toolbar-actions button{display:inline-flex;align-items:center;justify-content:center}
.dsh-canvas-overlay :is(.dsh-layers-panel,.dsh-layers-panel input,.dsh-layers-panel select,.dsh-layers-panel textarea){box-sizing:border-box}
.dsh-canvas-overlay .dsh-layers-panel{top:calc(var(--cw-height) + 8px);max-height:calc(100% - var(--cw-height) - 16px)}
.dsh-canvas-ratio-pop>*{flex:none}
.dsh-canvas-ratio-error{color:#c44b32}
@container (max-width:685px){
 .cw-sync span{display:none}
 .dsh-canvas-overlay .cw-action{padding:0 6px}
 .dsh-canvas-overlay .cw-project{max-width:29%}
}
@container (max-width:500px){
 .dsh-canvas-overlay .cw-action{padding:0;width:28px}
 .dsh-canvas-overlay .cw-action span,.cw-divider,.dsh-canvas-project-card-open time{display:none}
 .dsh-canvas-overlay .dsh-canvas-toolbar{padding:0 6px;gap:1px}
 .dsh-canvas-overlay .cw-project{gap:3px;max-width:42%}
 .cw-logo{width:21px;height:22px}
 .dsh-canvas-overlay .cw-sync{padding:0 4px}
 .dsh-canvas-overlay .dsh-canvas-project-dialog{padding:12px;gap:11px}
 .dsh-canvas-overlay .dsh-canvas-engine-options,.dsh-canvas-overlay .dsh-canvas-engine-api-grid,.dsh-canvas-overlay .dsh-canvas-engine-steps{grid-template-columns:minmax(0,1fr)}
 .dsh-canvas-overlay .dsh-canvas-engine-field{align-items:stretch;flex-direction:column;gap:4px}
 .dsh-canvas-overlay .dsh-canvas-engine-field>span{width:auto}
 .dsh-canvas-overlay .dsh-materials-panel{width:100%}
 .dsh-canvas-overlay .dsh-canvas-project-current{flex-wrap:wrap}
 .dsh-canvas-overlay .dsh-materials-toolbar{flex-wrap:wrap}
}
.dsh-canvas-overlay:has(.dsh-materials-panel) .cw-notice{bottom:auto;top:60px;max-width:calc(100% - 20px)}
.dsh-canvas-overlay .dsh-materials-selectionbar{flex:none;flex-direction:column;align-items:stretch;gap:5px;padding:7px 12px 12px;white-space:nowrap}
.dsh-canvas-overlay .dsh-materials-selection-summary strong{margin-right:auto}
.dsh-canvas-overlay .dsh-materials-selection-actions{display:grid;grid-template-columns:auto 1fr 1fr auto;gap:5px}
.dsh-canvas-overlay .dsh-materials-selection-actions button{min-width:0;padding:8px 6px;font-size:12px;grid-column:auto}
.dsh-canvas-overlay .dsh-materials-selection-actions .is-danger{color:#d34747}
.dsh-canvas-overlay .dsh-materials-toolbar-actions button.is-active{background:var(--cw-selected);color:var(--cw-blue);border-color:var(--cw-blue)}
.dsh-canvas-overlay .dsh-materials-meta{flex-direction:column;align-items:stretch;gap:4px;text-align:left}
.dsh-canvas-overlay .dsh-materials-item-name{flex:auto;line-height:1.45}
.dsh-canvas-overlay .dsh-text-rebuild-preview{flex-direction:column;min-height:0;max-height:none;justify-content:safe center;align-items:center;box-sizing:border-box;background:var(--cw-hover)}
.dsh-text-rebuild-preview>*{flex:none}
.dsh-text-rebuild-preview .dsh-text-select-wrap{width:fit-content;max-width:100%}
.dsh-text-rebuild-preview .dsh-text-select-wrap img{width:auto;max-height:min(34vh,320px);max-width:100%}
.dsh-text-rebuild-preview .dsh-text-select-actions{width:100%}
.dsh-canvas-overlay .dsh-text-rebuild-preview :is(.dsh-text-select-actions button,.dsh-text-select-zoom){color:var(--cw-blue);background:color-mix(in srgb,var(--cw-blue) 8%,transparent);border-color:color-mix(in srgb,var(--cw-blue) 32%,transparent);min-height:30px;font-size:12px}
.dsh-canvas-overlay .dsh-text-rebuild-preview button:hover:not(:disabled){background:color-mix(in srgb,var(--cw-blue) 17%,transparent)}
.dsh-canvas-overlay :is(.dsh-text-select-coords,.dsh-text-rebuild-confidence){color:var(--cw-muted)}
@container (max-width:820px){
 .dsh-canvas-overlay .dsh-text-rebuild-body{grid-template-columns:minmax(0,1fr);grid-auto-rows:max-content;overflow:auto}
 .dsh-canvas-overlay .dsh-text-rebuild-info{overflow:visible}
 .dsh-text-rebuild-preview .dsh-text-select-wrap img{max-height:min(29vh,270px)}
}
/* Studio shell */
.dsh-canvas-overlay{--cw-blue:#365bd8;--cw-edge:color-mix(in srgb,var(--cw-ink) 13%,transparent);--cw-soft:color-mix(in srgb,var(--cw-ink) 4%,var(--cw-surface));--cw-line:var(--cw-edge);--cw-ink:#1f2a3e;--cw-muted:#616e82;--cw-shadow:0 1px 3px #1b2e5110,0 12px 34px #1b2e5117}
[data-ds-dark-theme] .dsh-canvas-overlay{--cw-ink:#edf1fc;--cw-muted:#b2bccb;--cw-blue:#a1b7ff}
.dsh-canvas-overlay .dsh-canvas-toolbar{flex:none;padding:0 12px;gap:4px;box-shadow:0 2px 5px #17274904}
.dsh-canvas-overlay .cw-action{height:33px;min-width:31px;padding:0 7px}
.cw-logo{background:#365bd8;border-radius:8px;width:28px;height:28px}
.cw-project .dsh-canvas-title{font-weight:630;font-size:14px}
.cw-adobe{display:flex;align-items:center;gap:1px;padding:2px;flex:none;background:var(--cw-soft);border-radius:10px;border:1px solid color-mix(in srgb,var(--cw-ink) 7%,transparent)}
.cw-adobe:before{content:"";order:1;width:1px;height:16px;background:var(--cw-line)}
.cw-illustrator{order:2}
.cw-adobe .cw-pull,.cw-strip button{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 9px 0 6px;height:30px;background:transparent;border:none;border-radius:7px;color:inherit;font:550 12px/1 "PingFang SC","Microsoft YaHei",sans-serif;white-space:nowrap;cursor:pointer;transition:background .14s,box-shadow .14s,transform .14s}
.cw-pull b{display:grid;place-items:center;width:21px;height:21px;border-radius:5px;font:650 13.5px/1 Arial,sans-serif;letter-spacing:-.45px;background:#001e36;color:#4ac4ff}
.cw-illustrator b{background:#351400;color:#ffa52b}
.cw-pull[aria-busy=true] b{animation:cw-pulse .7s ease-in-out alternate infinite}
.cw-adobe .cw-pull:hover:enabled{background:var(--cw-surface);box-shadow:0 1px 4px #16264c19}
.dsh-canvas-toolbar button:active:enabled,.cw-strip button:active{transform:scale(.965)}
.dsh-canvas-overlay .dsh-canvas-toolbar .cw-export{background:#365bd8;color:white;padding:0 12px;margin:0 3px}
.dsh-canvas-overlay .dsh-canvas-toolbar .cw-export:hover:enabled{background:#284bbe;color:#fff}
.dsh-canvas-overlay .cw-more svg{width:19px;height:19px}
.dsh-canvas-overlay .dsh-canvas-more-menu button{display:flex;align-items:center;gap:10px;font-size:13px;padding:10px;border-radius:8px}
.dsh-canvas-more-menu svg{opacity:.77}
.dsh-canvas-more-menu .cw-switch{margin-left:auto;width:25px;padding:3px;border-radius:12px;background:var(--cw-edge)}
.cw-switch:before{content:"";display:block;width:11px;height:11px;border-radius:8px;background:white}
.cw-switch.is-on{background:#365bd8}
.cw-switch.is-on:before{margin-left:auto}
.dsh-canvas-overlay .dsh-canvas-toolbar .dsh-arrange-pop{right:min(14%,132px)}
.cw-strip{position:absolute;z-index:6;bottom:12px;left:218px;right:clamp(64px,100% - 850px,218px);margin:auto;width:max-content;box-sizing:border-box;display:flex;align-items:center;padding:3px 5px;gap:2px;border:1px solid var(--cw-edge);background:var(--cw-surface);box-shadow:0 3px 10px #182d530a,0 1px 2px #12284d06;border-radius:22px;color:var(--cw-ink);white-space:nowrap;user-select:none}
.cw-strip button{width:26px;height:32px;padding:0;flex:none;border-radius:50%}
.cw-strip button:hover{background:var(--cw-hover);color:var(--cw-blue)}
.cw-strip .cw-thumb{width:34px;height:34px;padding:1px;border:2px solid transparent;border-radius:10px;overflow:hidden}
.cw-strip .cw-thumb[aria-pressed=true]{border-color:var(--cw-blue);background:var(--cw-selected)}
.cw-strip img{width:100%;height:100%;object-fit:contain;border-radius:6px;background:var(--cw-soft);pointer-events:none}
.cw-count{color:var(--cw-muted);font:500 11px/17px "PingFang SC",sans-serif;font-variant-numeric:tabular-nums;border-right:1px solid var(--cw-line);padding:0 6px 0 2px;min-width:44px;text-align:center}
.cw-strip.is-folded{padding:4px 7px}
.cw-strip.is-folded button{width:auto;padding:0 4px;font-size:12px;color:var(--cw-muted)}
.dsh-canvas-overlay .cw-notice{bottom:calc(69px + var(--cw-chat-space,0px))}
.dsh-canvas-overlay:has(.dsh-materials-panel) .cw-notice{top:calc(var(--cw-height) + 8px);bottom:auto}
@container (min-width:1100px){.cw-adobe{margin:0 6px}.dsh-canvas-overlay .cw-action{font-size:13px;padding:0 10px}.cw-adobe .cw-pull{font-size:13px;padding:0 11px}}
@container (max-width:920px){.cw-sync span{display:none}.dsh-canvas-overlay .cw-project{max-width:34%}.dsh-canvas-overlay .dsh-canvas-toolbar{gap:2px;padding:0 8px}.dsh-canvas-overlay .cw-action{padding:0 6px}}
@container (max-width:810px){.cw-tasks span,.cw-arrange span{display:none}}
@container (max-width:719px){.dsh-canvas-overlay .cw-action span,.cw-divider{display:none}.dsh-canvas-overlay .dsh-canvas-toolbar .cw-export{padding:0 7px;margin:0 1px}.cw-adobe .cw-pull{padding:0 6px}.dsh-canvas-overlay .cw-project{max-width:34%}}
@container (max-width:581px){.cw-strip{left:0;right:0;bottom:62px}.dsh-canvas-overlay .cw-notice{bottom:calc(116px + var(--cw-chat-space,0px))}}
@container (max-width:735px){
 .dsh-canvas-overlay .dsh-canvas-toolbar{flex-wrap:wrap;gap:2px;padding:4px 7px;align-content:center}
 .dsh-canvas-toolbar:before{content:"";order:1;flex-basis:100%;width:100%;height:0}
 .cw-adobe{order:2;margin-right:auto}
 .dsh-canvas-toolbar :is(.cw-assets,.cw-tasks,.cw-arrange,.cw-export){order:3}
 .dsh-canvas-overlay .cw-action{min-width:30px;width:auto}
 .dsh-canvas-overlay .cw-project{max-width:55%;gap:5px}
 .cw-logo{width:24px;height:24px}
 .cw-adobe .cw-pull{gap:4px;padding:0 5px}
 .dsh-canvas-overlay .dsh-canvas-toolbar .cw-export{margin:0;padding:0 6px}
 .dsh-canvas-overlay .dsh-canvas-toolbar .dsh-arrange-pop{right:8px}
}
@container (min-width:390px) and (max-width:735px){.dsh-canvas-overlay :is(.cw-assets,.cw-export) span{display:inline}}
@container (min-width:468px) and (max-width:735px){.dsh-canvas-overlay :is(.cw-tasks,.cw-arrange) span,.cw-sync span{display:inline}}


/* Project browser and dialogs */
.cw-scrim{position:absolute;inset:0;background:#21355520;backdrop-filter:blur(3px);z-index:9}
.cw-welcome{background-color:var(--cw-soft);justify-content:safe center}
.cw-recent{width:min(380px,100%);margin-top:30px;text-align:left}
.cw-recent h3,.cw-section-title{color:var(--cw-muted);font-size:12px;font-weight:550;margin:0 0 8px}
.cw-recent button{cursor:pointer;display:flex;align-items:center;gap:10px;background:var(--cw-surface);border:1px solid var(--cw-line);border-radius:11px;width:100%;padding:13px;margin:6px 0;color:var(--cw-muted)}
.cw-recent button:hover{border-color:var(--cw-blue);color:var(--cw-blue)}
.cw-recent strong{font-weight:550;flex:1;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;text-align:left;color:var(--cw-ink)}
.dsh-canvas-overlay .dsh-canvas-project-dialog{top:calc(var(--cw-height) + 16px);max-height:calc(100% - var(--cw-height) - 32px);border-radius:17px;gap:13px}
.dsh-canvas-overlay .dsh-canvas-project-dialog-title,.dsh-canvas-overlay .dsh-text-rebuild-title{font-size:17px;font-weight:630;color:var(--cw-ink)}
.dsh-canvas-overlay .dsh-canvas-project-subtitle,.dsh-canvas-overlay .dsh-text-rebuild-subtitle{font-size:12px;line-height:1.6;color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-canvas-project-section-title{font-size:13px;font-weight:600;color:var(--cw-ink)}
.dsh-canvas-overlay .dsh-canvas-project-current{border-radius:12px;gap:11px;padding:12px}
.dsh-canvas-overlay .dsh-canvas-project-list{gap:1px;padding:0}
.dsh-canvas-overlay .dsh-canvas-project-card{border:0;background:transparent;box-shadow:none;padding:0 6px;border-radius:10px;transition:background .13s}
.dsh-canvas-overlay .dsh-canvas-project-card:hover{background:var(--cw-soft)}
.dsh-canvas-overlay .dsh-canvas-project-card-current{background:var(--cw-soft)}
.dsh-canvas-overlay .dsh-canvas-project-card-open{padding:10px 4px;gap:10px}
.dsh-canvas-overlay .dsh-canvas-project-card-icon,.dsh-canvas-overlay .dsh-canvas-project-current-icon{background:var(--cw-hover);color:var(--cw-muted);width:32px;height:32px}
.dsh-canvas-overlay .dsh-canvas-project-card-current .dsh-canvas-project-card-icon,.dsh-canvas-overlay .dsh-canvas-project-current-icon{color:var(--cw-blue);background:var(--cw-selected)}
.dsh-canvas-overlay .dsh-canvas-project-card-main strong,.dsh-canvas-overlay .dsh-canvas-project-current-main strong{color:var(--cw-ink);font-size:13px;font-weight:560}
.dsh-canvas-overlay .dsh-canvas-project-card-actions button{padding:7px;font-size:12px}
.dsh-canvas-overlay .dsh-canvas-project-card-actions .dsh-canvas-project-card-delete:hover{background:#e2454615;color:#d43d47}
.dsh-canvas-overlay :is(.dsh-canvas-project-dialog,.dsh-canvas-engine-card) .dsh-canvas-tb{min-height:32px;border-color:var(--cw-edge);border-radius:8px;font-size:12px}
.dsh-canvas-overlay :is(.dsh-canvas-project-dialog,.dsh-canvas-engine-card) .dsh-canvas-project-actions{border-top:1px solid var(--cw-line);padding-top:13px;gap:7px}
.dsh-canvas-overlay .dsh-canvas-project-input{border:1px solid var(--cw-line);border-radius:9px;padding:9px 11px;font-size:13px;background:var(--cw-soft)}
.dsh-canvas-overlay :is(input,textarea,select):focus-visible{outline:2px solid var(--cw-blue);outline-offset:0}
.dsh-canvas-overlay :is(input,textarea,select){accent-color:#365bd8}
.dsh-canvas-overlay :is(.dsh-canvas-engine-card,.dsh-text-rebuild-panel){border:1px solid var(--cw-line);background:var(--cw-surface);border-radius:16px;color:var(--cw-ink);box-shadow:var(--cw-shadow)}
.cw-model-dialog{position:fixed;inset:0;box-sizing:border-box;width:min(640px,100vw - 24px);max-width:none;max-height:min(820px,100dvh - 32px);margin:auto;padding:0;overflow:hidden;border:1px solid var(--cw-edge);border-radius:18px;box-shadow:0 22px 80px #0c123440;background:var(--cw-surface);color:var(--cw-ink);font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;container:cwmodels / inline-size;-webkit-app-region:no-drag}
.cw-model-dialog[open]{display:flex;flex-direction:column}
.cw-model-dialog::backdrop{background:#080e2160}
.cw-model-head,.cw-model-nav,.cw-model-head button{display:flex;align-items:center}
.cw-model-head{flex:none;justify-content:space-between;border-bottom:1px solid var(--cw-edge);padding:13px 19px;gap:12px}
.cw-model-head strong{font-size:16px;font-weight:630}
.cw-model-nav{padding:3px;gap:2px;border-radius:12px;background:var(--cw-soft)}
.cw-model-head button{font:inherit;font-weight:540;color:var(--cw-muted);justify-content:center;gap:6px;padding:0 17px;height:33px;border-radius:9px;border:none;background:none;cursor:pointer}
.cw-model-head button.cw-model-close{padding:0;width:32px}
.cw-model-head button:enabled:hover{color:var(--cw-ink);background:var(--cw-hover)}
.cw-model-nav button[aria-pressed=true]{color:var(--cw-blue);background:var(--cw-surface);box-shadow:0 1px 4px #15224016}
.cw-model-head button:focus-visible{outline:2px solid var(--cw-blue);outline-offset:1px}
.cw-model-head button:disabled{opacity:.65;cursor:wait}
.cw-model-nav button[data-edited=true]{position:relative}
.cw-model-nav button[data-edited=true]:after{content:"";position:absolute;top:5px;right:5px;width:6px;height:6px;background:#db842b;border-radius:50%}
.cw-model-dialog .cw-setup[hidden]{display:none}
.dsh-canvas-overlay dialog.cw-discard{width:min(385px,100vw - 24px)}
.cw-discard h2{margin:0;font-size:17px;font-weight:630}
.cw-discard p{margin:10px 0 20px;color:var(--cw-muted);line-height:1.7;font-size:14px}
.cw-discard footer{display:flex;justify-content:flex-end;gap:10px}
.cw-discard button{padding:0 13px;border:0;border-radius:9px;height:36px;color:white;background:#365bd8;font:inherit}
.cw-discard button:last-child{background:var(--cw-soft);color:light-dark(#b1283b,#ffa3af)}
.cw-discard button:hover{filter:brightness(.93)}
.dsh-canvas-overlay .cw-model-dialog .dsh-canvas-engine-card{min-height:0;padding:16px 20px;gap:14px;width:100%;border:0;box-shadow:none;border-radius:0;overscroll-behavior:contain;scrollbar-width:thin}
.cw-model-dialog .dsh-canvas-project-subtitle{margin-top:5px;line-height:1.55}
.cw-model-dialog .dsh-canvas-engine-setup{background:var(--cw-soft);border-color:var(--cw-edge)}
.cw-model-dialog :is(.dsh-canvas-engine-field input,.dsh-canvas-engine-steps>div){background:var(--cw-surface);border-color:var(--cw-edge);color:var(--cw-ink)}
.cw-model-dialog .dsh-canvas-engine-field{color:var(--cw-ink);font-size:12px;align-items:stretch;flex-direction:column;gap:6px;min-width:0}
.cw-model-dialog .dsh-canvas-engine-field>span{width:auto}
.cw-model-dialog :is(.dsh-canvas-engine-field small,.dsh-canvas-engine-steps small){color:var(--cw-muted);font-size:11px}
.cw-model-dialog .dsh-canvas-engine-field input{width:100%;min-height:35px;font-size:13px}
.cw-model-dialog .dsh-canvas-engine-error{color:light-dark(#ad273d,#ffabb7)}
.cw-model-dialog .dsh-canvas-engine-notice{color:light-dark(#147353,#86efac)}
@container cwmodels (max-width:480px){
 .cw-model-head{padding:10px 12px;gap:5px}
 .cw-model-head strong{display:none}
 .cw-model-nav{flex:1}
 .cw-model-nav button{padding:0 5px;flex:1}
 .dsh-canvas-overlay .cw-model-dialog .dsh-canvas-engine-card{padding:13px}
 .dsh-canvas-overlay .cw-model-dialog :is(.dsh-canvas-engine-options,.dsh-canvas-engine-api-grid,.dsh-canvas-engine-steps){grid-template-columns:minmax(0,1fr)}
}
.dsh-canvas-overlay :is(.dsh-canvas-engine-option,.dsh-canvas-engine-step,.dsh-canvas-engine-section){color:var(--cw-ink);background:var(--cw-soft);border-color:var(--cw-line);border-radius:10px}
.dsh-canvas-overlay .dsh-canvas-engine-option:has(input:checked){background:var(--cw-selected);border-color:var(--cw-blue);box-shadow:none}
.dsh-canvas-overlay .dsh-canvas-engine-option small,.dsh-canvas-overlay .dsh-canvas-engine-note{font-size:11px;line-height:1.6;color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-canvas-engine-option strong{font-size:13px}
.dsh-canvas-toolchain{font-size:12px;line-height:1.55;color:var(--cw-ink);border:1px solid var(--cw-line);border-radius:12px;padding:12px}
.dsh-canvas-toolchain-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.dsh-canvas-toolchain-head span{font-size:13px;font-weight:630}
.dsh-canvas-toolchain-head small{margin-right:auto;color:var(--cw-muted);font-size:11px}
.dsh-canvas-toolchain-rows{display:grid;margin-top:10px;gap:2px 18px;grid-template-columns:repeat(2,minmax(0,1fr))}
.dsh-canvas-toolchain-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:5px 0;border-top:1px solid var(--cw-line)}
.dsh-canvas-toolchain-row:has(.is-error){grid-column:1/-1;flex-wrap:wrap}
.dsh-canvas-toolchain-state{font-size:11px;overflow-wrap:anywhere;color:var(--cw-muted)}
.dsh-canvas-toolchain-state.is-ready{color:light-dark(#127456,#72d9b0);flex:none}
.dsh-canvas-toolchain-state.is-error{color:light-dark(#b14233,#ff9a90)}
.dsh-canvas-toolchain-log{background:var(--cw-soft);border-radius:9px}
@container(max-width:590px){.dsh-canvas-toolchain-rows{grid-template-columns:1fr}.dsh-canvas-overlay .dsh-canvas-engine-card{padding:12px}.dsh-canvas-toolchain-head small{order:3;flex-basis:100%}}
/* Image library */
.dsh-canvas-overlay .dsh-materials-panel{--ml-card:var(--cw-surface);--ml-muted:var(--cw-muted);--ml-line:var(--cw-line);color:var(--cw-ink);background:var(--cw-surface);width:min(382px,100%);border-left:1px solid var(--cw-line);box-shadow:-6px 0 28px #1c2b4d0b}
.dsh-canvas-overlay .dsh-materials-head{padding:14px 16px 10px}
.dsh-canvas-overlay .dsh-materials-head .dsh-materials-close{display:grid;place-items:center;border:0;width:30px;height:30px;color:var(--cw-muted);background:transparent}
.dsh-canvas-overlay .dsh-materials-location{border-color:transparent;background:var(--cw-soft);border-radius:10px;margin:0 14px}
.dsh-canvas-overlay .dsh-materials-location-icon{background:var(--cw-selected);color:var(--cw-blue)}
.dsh-canvas-overlay .dsh-materials-toolbar{padding:11px 14px 7px;border-bottom:0;gap:8px}
.dsh-canvas-overlay .dsh-materials-organize{padding:0 14px 12px;gap:8px;align-items:center;border-bottom:1px solid var(--cw-line)}
.dsh-canvas-overlay .dsh-materials-toolbar-actions button{min-width:31px;height:33px;padding:0 7px;border-color:var(--cw-edge);border-radius:8px}
.dsh-canvas-overlay .dsh-materials-search{height:33px;background:var(--cw-soft);border:1px solid transparent;box-sizing:border-box}
.dsh-canvas-overlay .dsh-materials-search:focus-within{box-shadow:none;border-color:var(--cw-blue);outline:none}
.dsh-canvas-overlay .dsh-materials-search input:focus-visible{outline:0}
.dsh-canvas-overlay .dsh-materials-body{padding:14px}
.dsh-canvas-overlay .dsh-materials-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.dsh-canvas-overlay .dsh-materials-item{border:1px solid var(--cw-edge);border-radius:12px;overflow:hidden;box-shadow:none;transition:box-shadow .16s, border-color .16s}
.dsh-canvas-overlay .dsh-materials-item:is(:hover,:focus-within,.is-selected){border-color:var(--cw-blue);box-shadow:0 2px 10px #17306112}
.dsh-canvas-overlay .dsh-materials-meta{padding:9px 10px;gap:3px}
.dsh-canvas-overlay .dsh-materials-item-name{font-size:13px;font-weight:550}
.dsh-canvas-overlay .dsh-materials-item-info{font-size:11px;color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-materials-item :is(.dsh-materials-tagset,.dsh-materials-zoom,.cw-quick-add){position:absolute;display:grid;place-items:center;padding:0;border:0;z-index:3;cursor:pointer;width:24px;height:24px;border-radius:7px;background:var(--cw-surface);color:var(--cw-ink);box-shadow:0 1px 6px #16263828;opacity:0;transition:opacity .14s}
.dsh-canvas-overlay .dsh-materials-item .cw-quick-add{top:8px;right:8px;color:var(--cw-blue);opacity:.96}
.dsh-canvas-overlay .dsh-materials-item .dsh-materials-zoom{right:37px;top:8px}
.dsh-canvas-overlay .dsh-materials-item:is(:hover,:focus-within) button,.dsh-canvas-overlay .dsh-materials-item .is-set{opacity:1}
.dsh-canvas-overlay .dsh-materials-item button:hover{color:white;background:#365bd8}
.dsh-canvas-overlay .dsh-materials-preview{top:var(--cw-height);padding:14px;z-index:51;background:#101929bd}
.dsh-canvas-overlay .dsh-materials-preview-card{width:min(1250px,100%);height:100%;max-width:none;max-height:100%;box-sizing:border-box;background:var(--cw-surface);color:var(--cw-ink);font-size:12px}
.cw-view-head,.dsh-canvas-overlay .dsh-materials-preview-bar{display:flex;gap:7px;align-items:center;padding:10px 14px}
.cw-view-head strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-right:auto}
.cw-view-stage{min-height:0;flex:1;display:flex;gap:2px;background:var(--cw-edge)}
.cw-view-photo{flex:1;display:grid;place-items:center;min-width:0;min-height:0;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);margin:0;background:var(--cw-soft);cursor:zoom-in}
.cw-view-photo img{width:100%;height:100%;object-fit:contain}
.cw-view-photo.is-large{display:block;overflow:auto;cursor:zoom-out}
.cw-view-photo.is-large img{width:auto;height:auto;max-width:none;max-height:none;margin:auto}
.cw-view-photo figcaption{font-size:12px;padding:8px;color:var(--cw-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:92%}
.dsh-canvas-overlay .dsh-materials-preview button{cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:32px;height:33px;padding:0 8px;background:var(--cw-soft);border-radius:8px;border:0;color:var(--cw-ink);font-size:12px}
.dsh-canvas-overlay .dsh-materials-preview button:is(:hover,[aria-pressed=true]){background:var(--cw-selected);color:var(--cw-blue)}
.dsh-canvas-overlay .dsh-materials-preview .cw-primary{background:#365bd8;color:white}
.dsh-canvas-overlay .dsh-materials-preview-info{color:var(--cw-muted);font-size:11px}
@container(max-width:540px){.cw-view-stage{flex-direction:column}.dsh-canvas-overlay .dsh-materials-preview-info{display:none}.dsh-canvas-overlay .dsh-materials-preview{padding:6px}.dsh-canvas-overlay .dsh-materials-preview-bar{gap:4px;padding:8px}.dsh-canvas-overlay .dsh-materials-preview-bar button{padding:0 6px}.dsh-materials-preview-bar .cw-spacer{display:none}}

/* Layer and text tools */
.dsh-canvas-overlay .dsh-layers-panel:not(.dsh-automation-panel){width:min(410px,calc(100% - 16px));bottom:8px;right:8px;border-radius:14px;box-shadow:var(--cw-shadow);background:var(--cw-surface);color:var(--cw-ink);border-color:var(--cw-line);overflow:hidden}
.dsh-canvas-overlay :is(.dsh-layers-head,.dsh-text-rebuild-head){justify-content:flex-start;gap:11px;border-color:var(--cw-line);padding:14px 16px;flex:none}
.cw-panel-symbol{display:grid;flex:none;place-items:center;background:var(--cw-selected);color:var(--cw-blue);width:34px;height:34px;border-radius:10px}
.dsh-canvas-overlay :is(.dsh-layers-head,.dsh-text-rebuild-head)>button{margin-left:auto;flex:none;display:grid;place-items:center;height:31px;width:31px;border:0;background:transparent;color:var(--cw-muted)}
.dsh-canvas-overlay .dsh-layers-head small{display:block;color:var(--cw-muted);font-size:11px}
.dsh-canvas-overlay .dsh-layers-scroll{padding:12px 16px;overscroll-behavior:contain;scrollbar-width:thin}
.cw-save-path{display:flex;align-items:center;gap:7px;margin:0 0 9px;color:var(--cw-muted);font-size:12px;overflow-wrap:anywhere}
.dsh-canvas-overlay .dsh-layers-preview{box-sizing:border-box;max-height:min(26vh,240px);border-color:var(--cw-edge);border-radius:10px}
.dsh-canvas-overlay .dsh-layers-preview-tools{align-items:center;gap:5px;margin:9px 0 12px}
.dsh-canvas-overlay .dsh-layers-preview-tools button[aria-pressed=true]{color:var(--cw-blue);background:var(--cw-selected);border-color:transparent}
.dsh-canvas-overlay .dsh-layers-preview-tools .cw-history{margin-left:auto;display:flex;align-items:center;gap:5px;border:0;color:var(--cw-muted);background:transparent}
.dsh-layers-scroll .cw-section-title{border-top:1px solid var(--cw-line);padding-top:14px;margin:14px 0 8px;color:var(--cw-ink);font-size:13px;font-weight:630}
.dsh-canvas-overlay .dsh-layers-scroll .dsh-layers-note{line-height:1.6;font-size:12px;color:var(--cw-muted);margin:6px 0}
.dsh-canvas-overlay .dsh-layers-scroll label.dsh-layers-note{display:flex;align-items:flex-start;gap:7px;padding:3px 0;color:var(--cw-ink);cursor:pointer}
.dsh-layers-scroll input[type=checkbox]{flex:none;margin:3px 0;width:14px;height:14px}
.dsh-canvas-overlay .dsh-layers-foot{flex:none;padding:12px 15px;border-color:var(--cw-line);max-height:42%;overflow:auto;align-items:center}
.dsh-canvas-overlay .dsh-layers-foot>button{flex:1 1 auto;min-height:35px;border-radius:9px}
.dsh-canvas-overlay .dsh-layers-foot .dsh-layers-primary,.dsh-canvas-overlay .dsh-text-rebuild-foot .dsh-text-rebuild-export{background:#365bd8;color:white;border-color:#365bd8}
.dsh-canvas-overlay .dsh-layers-foot .dsh-layers-primary:hover:enabled{background:#284bbe}
.dsh-canvas-overlay .dsh-layers-panel:not(.dsh-automation-panel) :is(select,input[type=number],textarea){border:1px solid var(--cw-edge);border-radius:8px;color:var(--cw-ink);background:var(--cw-soft);height:32px;max-width:100%;font-size:12px}
.dsh-canvas-overlay .dsh-layers-panel:not(.dsh-automation-panel) textarea{height:auto;min-height:60px}
.dsh-canvas-overlay .dsh-layers-export-tools{align-items:center;flex:auto}
.dsh-canvas-overlay :is(.dsh-layers-panel,.dsh-text-rebuild-panel,.dsh-materials-preview)[tabindex="-1"]:focus{outline:none}
.dsh-canvas-overlay .dsh-text-rebuild-overlay{top:var(--cw-height);padding:12px;background:#26365324;backdrop-filter:blur(4px)}
.dsh-canvas-overlay .dsh-text-rebuild-panel{max-width:100%;max-height:100%}
.dsh-canvas-overlay .dsh-text-rebuild-head>div{min-width:0;overflow-wrap:anywhere}
.dsh-canvas-overlay .dsh-text-rebuild-preview{background:var(--cw-soft);border:0;border-radius:12px;gap:10px;padding:12px}
.dsh-canvas-overlay .dsh-text-rebuild-info{padding:3px}
.dsh-canvas-overlay .dsh-text-rebuild-row{padding:13px;border-color:var(--cw-line);background:var(--cw-surface)}
.dsh-canvas-overlay .dsh-text-rebuild-empty{background:var(--cw-soft);padding:14px;font-size:12px;color:var(--cw-muted);border-radius:10px}
.dsh-canvas-overlay .dsh-text-rebuild-info :is(textarea,input:not([type=checkbox]),select){color:var(--cw-ink);border-color:var(--cw-line);background:var(--cw-soft);padding:8px;border-radius:7px}
.dsh-canvas-overlay .dsh-text-rebuild-foot{border-top:1px solid var(--cw-line);gap:9px;flex-wrap:wrap;min-height:0;max-height:36%;overflow:auto}
.dsh-canvas-overlay .dsh-text-rebuild-foot button{min-height:34px;border-radius:9px;font-size:12px}
@container(max-width:420px){.dsh-canvas-overlay .dsh-layers-scroll{padding:10px}.dsh-canvas-overlay .dsh-layers-preview-tools{flex-wrap:wrap}.dsh-canvas-overlay .dsh-layers-foot{padding:9px;gap:6px}.dsh-canvas-overlay .dsh-layers-preview-tools .cw-history{font-size:11px}.dsh-canvas-overlay .dsh-text-rebuild-overlay{padding:5px}.dsh-canvas-overlay .dsh-text-rebuild-head{padding:10px}}
@media(prefers-reduced-motion:no-preference){
 .dsh-canvas-overlay :is(.dsh-layers-panel,.dsh-materials-panel,.dsh-canvas-engine-card,.dsh-text-rebuild-panel,.dsh-canvas-project-dialog,.dsh-canvas-more-menu,.dsh-arrange-pop,.dsh-materials-preview-card){animation:cw-arrive .16s ease-out both}
}
@keyframes cw-arrive{from{opacity:0;translate:0 4px}to{opacity:1;translate:0 0}}
.cw-live{position:absolute;z-index:7;right:14px;bottom:79px;display:flex;align-items:center;max-width:calc(100% - 28px);background:var(--cw-surface);color:var(--cw-blue);border:1px solid var(--cw-line);box-shadow:var(--cw-shadow);border-radius:11px;padding:3px;gap:1px}
.cw-live button{display:flex;justify-content:center;align-items:center;gap:6px;font-size:12px;font-weight:540;color:inherit;background:transparent;padding:7px;border:0;border-radius:7px;cursor:pointer}
.cw-live button:hover{background:var(--cw-hover)}
.cw-live button:last-child{color:var(--cw-muted)}
.dsh-canvas-overlay:has(.cw-live) .cw-notice{bottom:calc(126px + var(--cw-chat-space,0px))}
@container(max-width:581px){.cw-live{bottom:115px}.dsh-canvas-overlay:has(.cw-live) .cw-notice{bottom:calc(164px + var(--cw-chat-space,0px))}}
.cw-folder-entry{display:flex;gap:6px;align-items:center;margin:0 0 8px}.cw-folder-entry input{min-width:0;flex:1;height:31px;padding:0 9px;background:var(--cw-surface,transparent);color:inherit;border:1px solid var(--ml-line);border-radius:7px;font:inherit}.cw-folder-entry input:focus-visible{outline:2px solid #5576ed;outline-offset:1px}.cw-folder-entry button{flex:none}
.cw-modes{display:flex;flex:none;align-items:center;gap:2px;padding:3px;margin:0 6px;background:var(--cw-hover);border-radius:24px}
.cw-modes button,.cw-film button,.cw-film select,.cw-film-edit label{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;background:transparent;color:var(--cw-muted);font:500 12px/1 -apple-system,"PingFang SC",sans-serif;border-radius:18px;cursor:pointer;padding:0 11px;height:30px;white-space:nowrap}
.cw-modes button[aria-pressed=true]{background:var(--cw-surface);color:var(--cw-blue);box-shadow:0 1px 4px #182a4922;font-weight:600}
.cw-modes button:hover{color:var(--cw-blue)}
.dsh-canvas-overlay .cw-pull b{border-radius:7px}
.dsh-canvas-overlay .cw-adobe{background:transparent;border:none;padding:0}
.dsh-canvas-overlay .cw-adobe .cw-pull:hover{background:var(--cw-hover);box-shadow:none}
.dsh-canvas-overlay .cw-action,.dsh-canvas-overlay .cw-project{border-radius:16px}
.dsh-canvas-overlay .dsh-canvas-toolbar .cw-export{border-radius:16px}
@container(max-width:1000px){
 .cw-modes{margin:0 2px}.cw-modes button{padding:0 8px;font-size:12px;gap:4px}
 .dsh-canvas-overlay .cw-sync span{display:none}
}
@container(min-width:736px) and (max-width:955px){
 .dsh-canvas-overlay .cw-action span{display:none}
 .dsh-canvas-overlay .dsh-canvas-toolbar{gap:2px;padding-inline:8px}
 .dsh-canvas-overlay .cw-action{padding-inline:7px}
}
@container(max-width:532px){
 .cw-modes button svg{display:none}.dsh-canvas-overlay .cw-project{max-width:38%}
 .dsh-canvas-overlay .cw-sync span{display:none}
}
@container(max-width:410px){
 .cw-modes button{padding:0 7px;height:26px}.cw-modes{margin:0;padding:2px}
 .dsh-canvas-overlay .cw-project{gap:2px;max-width:34%}
 .dsh-canvas-overlay .cw-sync{padding:0 2px}
 .dsh-canvas-overlay .dsh-canvas-toolbar>.cw-action:not(.cw-export){min-width:28px}
 .cw-project .cw-logo{display:none}
}
/* Only the transformed world pans. Clip the viewport so focusing native video controls cannot scroll the toolbars. */
.vg{--dot:#d3dceb;--paper:#f4f7fb;--pin:#5f83ed;--soft:color-mix(in srgb,var(--cw-ink) 5%,var(--cw-surface));position:absolute;inset:0;isolation:isolate;overflow:hidden;overflow:clip;background-color:var(--paper);background-image:radial-gradient(circle,var(--dot) 1px,transparent 1.3px);touch-action:none;overscroll-behavior:contain;user-select:none;outline:none;cursor:grab;color:var(--cw-ink);font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}
.vg *{box-sizing:border-box}
.vg :is(button,select,textarea){color:inherit;font:inherit;line-height:1.45;outline:none;border:0;margin:0;box-shadow:none}
.vg :is(button,select){cursor:pointer;border-radius:8px;background:transparent}
.vg button{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:0 8px;height:30px;white-space:nowrap;flex:none;font-weight:500;transition:color .13s,background-color .13s}
.vg button:disabled{opacity:.45;cursor:default}
.vg button:hover:enabled{background-color:var(--cw-selected);color:var(--cw-blue)}
.vg .vg-primary{background:var(--cw-blue);color:white;box-shadow:inset 0 1px #ffffff24,0 1px 3px #1e4eae1a}
.vg .vg-primary:hover:enabled{background:#304ec6;color:white}
.vg :is(button,select,textarea):focus-visible{outline:2px solid var(--pin);outline-offset:2px}
.vg select{background:var(--soft);height:30px;padding:0 5px;min-width:0}
.vg small,.vg-guide,.vg-state{color:var(--cw-muted);font:500 12px/1.4 -apple-system,"PingFang SC",sans-serif}
.vg small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vg img{object-fit:contain;pointer-events:none}
.vg svg{flex:none}
.vg button>svg:only-child{margin:auto}
.dsh-canvas-frame-wrap:has(.vg) ~ .cw-notice:not(.is-error){bottom:calc(114px + var(--cw-chat-space,0px))}
.vg-world{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;will-change:transform}
.vg-lines{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.vg-edge path,.vg-wire{fill:none;stroke:var(--pin);stroke-width:2.1;stroke-linecap:round;opacity:.82}
.vg-edge[data-type=prompt] path,.vg-edge[data-type=shot] path{stroke:#9571de}
.vg-edge[data-type=storyboard] path{stroke:#24a092}
.vg-edge .vg-hit{pointer-events:stroke;stroke-width:19;cursor:pointer;opacity:0}
.vg-edge:is(.vg-on,:hover) path:not(.vg-hit){opacity:1;stroke-width:3.6}
.vg-wire{stroke-dasharray:6 5}
.vg-tools,.vg-status,.vg-pop,.vg-modal,.vg-card{background:var(--cw-surface);border:1px solid var(--cw-edge);box-shadow:0 2px 5px #142c5310,0 10px 27px #283c6410;cursor:default}
.vg-tools,.vg-status{position:absolute;display:flex;align-items:center;gap:2px;border-radius:16px;padding:5px;max-width:calc(100% - 24px)}
.vg-tools button{height:31px;border-radius:11px;padding:0 10px}
.vg-state,.vg-guide,.vg-tip{position:absolute;right:18px;display:flex;align-items:center;gap:6px;pointer-events:none}
.vg-tip{bottom:14px;pointer-events:auto}
.vg-card{position:absolute;display:flex;flex-direction:column;gap:9px;padding:11px 12px 10px;border-radius:18px;outline:1px solid #1c335506;--accent:var(--pin)}
.vg-card[data-kind=prompt],.vg-card[data-kind=shot]{--accent:#9670db}
.vg-card[data-kind=storyboard]{--accent:#1d998e}
.vg-card[data-kind=edit]{--accent:#d68132}
.vg-card[data-kind=video],.vg-card[data-kind=output]{--accent:#5369dc}
.vg-card.vg-active,.vg-card.vg-target{outline:2px solid var(--accent);z-index:2}
.vg-card.vg-target{outline-offset:3px;outline-style:dashed}
.vg-card header,.vg-modal header,.vg-row,.vg-modal footer{display:flex;align-items:center;gap:7px;flex:none}
.vg-card header,.vg-modal header{height:24px;cursor:grab}
.vg-card header:active{cursor:grabbing}
.vg-card header>svg{color:var(--accent);margin-left:2px}
.vg header strong{font-size:14px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;flex:1}
.vg header button{height:24px;width:24px;padding:0;color:var(--cw-muted)}
.vg .vg-port{display:grid;place-items:center;position:absolute;top:50%;height:22px;width:22px;margin-top:-11px;cursor:crosshair;background:var(--cw-surface);border:2px solid var(--accent);color:var(--accent);padding:0;border-radius:50%;box-shadow:0 2px 4px #263a5614}
.vg .vg-in{left:-9px;height:16px;width:16px;margin-top:-8px;border-color:var(--cw-surface);background:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.vg .vg-out{right:-12px}
.vg .vg-out:enabled:hover{transform:scale(1.16);background:var(--accent);color:white}
.vg .vg-row{justify-content:space-between;min-height:29px;font-size:12px;gap:4px}
.vg .vg-row button{height:29px;padding:0 6px;font-size:12px;gap:4px}
.vg .vg-row .vg-primary{padding-inline:11px;font-size:12px}
.vg-row svg{width:15px}
.vg .vg-cover,.vg video,.vg .vg-poster{display:flex;position:relative;align-items:center;justify-content:center;overflow:hidden;flex:1;min-height:0;width:100%;border-radius:11px;padding:0;background:#141721}
.vg .vg-poster span{display:grid;justify-items:center;gap:10px;font-size:12px;color:#a3acbc}
.vg .vg-cover{background:var(--soft);cursor:zoom-in}
.vg .vg-cover>img,.vg .vg-poster>img{width:100%;height:100%}
.vg .vg-cover>i,.vg .vg-poster>i{position:absolute;display:grid;place-items:center;width:28px;height:28px;bottom:7px;right:7px;background:#1823379f;color:white;border-radius:50%}
.vg .vg-poster>i{inset:0;margin:auto;width:42px;height:42px}
.vg .vg-poster:disabled{opacity:1;color:#d7dbe4}
.vg .vg-thumbs{display:flex;gap:6px;flex:none;overflow-x:auto;justify-content:safe center}
.vg .vg-thumbs button{height:35px;width:35px;overflow:hidden;border:2px solid transparent;padding:0;border-radius:7px}
.vg .vg-thumbs button[aria-pressed=true]{border-color:var(--cw-blue)}
.vg-thumbs img{width:100%;height:100%}
.vg textarea{width:100%;flex:1;min-height:0;resize:none;background:var(--soft);padding:9px 11px;font-size:13px;line-height:1.65;border-radius:10px;user-select:text}
.vg .vg-card[data-kind=prompt] textarea{padding:5px 9px;font-size:12px;line-height:1.45}
.vg .vg-card[data-kind=prompt] .vg-row{min-height:25px}
.vg .vg-card[data-kind=prompt] .vg-row button{height:25px}
.vg textarea::placeholder{color:var(--cw-muted);opacity:.8}
.vg .vg-params small{flex:1;padding-left:3px}
.vg .vg-params{gap:7px}
.vg .vg-list{flex:1;min-height:0;overflow:auto}
.vg .vg-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;height:100%;color:var(--cw-muted);padding:10px}
.vg .vg-empty small{white-space:normal;line-height:1.65;max-width:180px}
.vg .vg-empty svg{color:var(--pin)}
.vg .vg-shot{height:54px;width:100%;justify-content:flex-start;gap:9px;text-align:left;padding:5px 4px;border-bottom:1px solid var(--cw-hover)}
.vg .vg-shot img,.vg .vg-shot i{display:grid;place-items:center;background:var(--soft);height:43px;width:43px;flex:none;border-radius:7px}
.vg .vg-shot div{min-width:0;flex:1}
.vg .vg-shot strong{display:flex;font-weight:600;align-items:center;justify-content:space-between;font-size:12px}
.vg .vg-shot p{font-size:12px;color:var(--cw-muted);margin:3px 0 0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.vg .vg-shot>svg{color:var(--cw-muted);opacity:.68}
.vg-scroll,.vg textarea{scrollbar-width:thin;overscroll-behavior:contain}
.vg-pop{position:absolute;z-index:4;display:grid;gap:3px;border-radius:14px;padding:8px;width:184px;max-height:calc(100% - 14px);overflow:auto;box-shadow:var(--cw-shadow)}
.vg-pop small{padding:4px 10px}
.vg .vg-pop button{justify-content:flex-start;gap:10px;height:33px}
.vg-overlay{position:absolute;inset:0;z-index:5;background:#121a3426;display:grid;place-items:center;cursor:default}
.vg-modal{width:min(474px,94%);max-height:94%;border-radius:18px;padding:16px;overflow:auto;display:flex;flex-direction:column;gap:14px;box-shadow:var(--cw-shadow)}
.vg-modal header{cursor:default}
.vg-modal textarea{min-height:125px}
.vg-modal footer{justify-content:flex-end;flex-wrap:wrap}
.vg{--vg-danger:#bc3443;container-type:size}
.vg[data-dim=true]{--vg-danger:#ff9599}
.vg .vg-overlay:has(.vg-remove-body,.vg-bin){z-index:12;background:#090e1e70}
.vg .vg-versions main header .vg-trash-button{height:30px;width:auto;flex:none;padding-inline:9px}
.vg .vg-versions main header button+.vg-trash-button{margin-left:0}
.vg button.vg-trash-button:hover:enabled,.vg button.vg-danger:hover:enabled{color:var(--vg-danger);background:color-mix(in srgb,var(--vg-danger) 10%,transparent)}
.vg .vg-remove-body,.vg .vg-bin{display:grid;gap:10px;min-width:0;flex:none;overflow-wrap:anywhere}
.vg .vg-remove-summary,.vg .vg-bin-row{display:flex;align-items:center;gap:14px;padding:0 1px 6px}
.vg .vg-remove-summary video{width:100px;height:66px;border-radius:10px;object-fit:contain;background:#131419;flex:none}
.vg .vg-remove-summary strong,.vg .vg-bin-row strong{font-size:14px}
.vg .vg-remove-body small,.vg .vg-bin small{display:block;white-space:normal;line-height:1.55;margin-top:2px}
.vg .vg-remove-body p{margin:0;line-height:1.65}
.vg .vg-remove-body code{user-select:text;font:12px/1.5 monospace;background:var(--soft);border-radius:9px;padding:10px;color:var(--cw-muted)}
.vg button.vg-remove-choice{height:auto;white-space:normal;justify-content:flex-start;text-align:left;gap:12px;padding:13px 14px;border:1px solid var(--cw-edge);border-radius:12px;background:var(--soft)}
.vg button.vg-remove-choice>div,.vg .vg-bin-row>div{flex:1;min-width:0}
.vg .vg-remove-choice>svg:last-child{color:var(--cw-muted)}
.vg .vg-danger{color:var(--vg-danger)}
.vg .vg-danger:disabled{opacity:1}
.vg .vg-danger:disabled :is(svg,b){color:var(--cw-muted)}
.vg .vg-danger:disabled>svg:last-child{visibility:hidden}
.vg button.vg-confirm-trash{background:#bf3548;color:white;padding-inline:14px}
.vg button.vg-confirm-trash:hover:enabled{background:#a9273a;color:white}
.vg .vg-bin-row{border-bottom:1px solid var(--cw-edge);padding:5px 0 12px}
.vg .vg-bin-row button{background:var(--cw-selected);color:var(--cw-blue)}
.vg-modal .vg-large{max-width:100%;max-height:50vh;min-height:80px}
.vg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:9px;overflow:auto}
.vg .vg-grid button{display:flex;flex-direction:column;padding:4px;height:auto;min-width:0;border:2px solid transparent}
.vg .vg-grid button[aria-pressed=true]{border-color:var(--cw-blue)}
.vg-grid img{width:100%;aspect-ratio:1;border-radius:6px}
.vg-grid span{font-size:11px;width:100%;overflow:hidden;text-overflow:ellipsis}
.vg-editshot{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.vg-editshot img{width:56px;height:56px;border-radius:8px}
.vg-editshot select:first-of-type{flex:1}
.vg-status{left:50%;bottom:58px;transform:translateX(-50%);z-index:7;gap:8px;padding:6px 9px 6px 15px;width:max-content;font-size:13px;overflow-wrap:anywhere}
.vg-status i{width:8px;height:8px;background:var(--cw-blue);border-radius:50%}
.vg{--rail:64px;--cw-surface:#fff;--cw-edge:#dde1e8;--cw-blue:#3758d4;--cw-ink:#222936;--cw-muted:#636c7e;--cw-hover:#182d5310;--cw-selected:#4a65e71a;--cw-shadow:0 8px 32px #151a301a;--pin:#5379de;--paper:#f5f6f8;--dot:#d6dae2;--rail-bg:#fff;--button:#405ad6;--soft:#f3f4f7;--port:#fff;color-scheme:light}
.vg[data-dim=true]{--cw-surface:#26272c;--cw-edge:#383a41;--cw-ink:#f2f3f6;--cw-muted:#a7aab5;--cw-blue:#9eb4ff;--cw-selected:#98afff20;--cw-hover:#ffffff0e;--cw-shadow:0 10px 30px #0004;--paper:#191a1e;--dot:#33353b;--pin:#8ca6fe;--soft:#1e1f24;--rail-bg:#15161a;--button:#506adf;--port:#27292f;color-scheme:dark}
.vg .vg-primary,.vg .vg-primary:hover:enabled{background:var(--button);color:#fff}
.vg .vg-primary:hover:enabled{filter:brightness(1.12)}
.vg .vg-card,.vg .vg-tools,.vg .vg-mode{box-shadow:0 2px 5px #0000000a,0 8px 24px #1619360b}
.vg[data-dim=true] .vg-card,.vg[data-dim=true] .vg-tools{box-shadow:0 2px 7px #0002}
.vg .vg-card{border-radius:16px;padding:10px;gap:8px;transition:border-color .15s,opacity .16s}
.vg-card header{padding-left:2px}
.vg .vg-card:not(.vg-active):hover{border-color:color-mix(in srgb,var(--cw-ink) 28%,var(--cw-edge))}
.vg-card header button{color:var(--cw-muted)}
.vg .vg-card.vg-active{box-shadow:0 0 0 5px color-mix(in srgb,var(--accent) 15%,transparent)}
.vg .vg-card[aria-busy=true]{outline:1.5px solid var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 11%,transparent);z-index:2}
.vg .dsh-pending.vg-pending{position:relative;flex:1;min-height:0;width:100%;border-radius:10px;box-shadow:none;--pd-surface:var(--cw-soft);--pd-ink:var(--cw-ink);--pd-muted:var(--cw-muted)}
.vg .vg-pending .cw-wait-icon{width:clamp(24px,28cqmin,42px);height:clamp(24px,28cqmin,42px)}
.vg .vg-pending .cw-wait-name{font-size:13px}
.vg .vg-pending .cw-wait-info{font-size:11px}
.vg .vg-working{font-variant-numeric:tabular-nums}
.vg .vg-working{border-radius:9px;padding:2px 7px;color:var(--cw-blue);background:var(--cw-selected);font-size:11px}
.vg .vg-muted:not(:hover):not(:focus-within){opacity:.66}
.vg .vg-port{border:1.6px solid var(--accent);background:var(--port)}
.vg .vg-port:after{content:'';position:absolute;inset:-6px;border-radius:50%}
.vg .vg-in{width:12px;height:12px;left:-7px;margin-top:-6px;background:var(--accent);border:2px solid var(--port)}
.vg .vg-edge path:not(.vg-hit){opacity:.68;vector-effect:non-scaling-stroke;stroke-width:1.55}
.vg .vg-edge:is(.vg-on,:hover) path:not(.vg-hit){opacity:1;stroke-width:2.6}
.vg [data-kind=prompt],.vg [data-kind=shot]{--accent:#9971db}
.vg [data-kind=storyboard]{--accent:#19a599}
.vg [data-kind=edit]{--accent:#d2853a}
.vg[data-dim=true] [data-kind=prompt],.vg[data-dim=true] [data-kind=shot]{--accent:#bd9bff}
.vg[data-dim=true] [data-kind=storyboard]{--accent:#60ccc0}
.vg[data-dim=true] [data-kind=edit]{--accent:#edb77d}
.vg[data-dim=true] [data-kind=video],.vg[data-dim=true] [data-kind=output]{--accent:#9faaff}
.vg[data-dim=true] .vg-edge[data-type=storyboard] path{stroke:#60ccc0}
.vg[data-dim=true] .vg-edge[data-type=prompt] path{stroke:#bd9bff}
.vg .vg-cover,.vg .vg-poster,.vg video{border-radius:10px}
.vg .vg-player{display:flex;position:relative;flex:1;min-width:0;min-height:0;overflow:hidden;border-radius:10px;background:#101116}
.vg .vg-player>video{width:100%;height:100%;object-fit:contain}
.vg .vg-scrub,.vg .vg-clock{display:none}
@supports selector(video::-webkit-media-controls-timeline){
 .vg .vg-player>video:not(:fullscreen)::-webkit-media-controls-timeline{display:none}
 .vg .vg-player>video:not(:fullscreen)::-webkit-media-controls-panel{padding-bottom:10px}
 .vg .vg-player .vg-scrub{display:block;position:absolute;inset:auto 6% 2px;appearance:none;touch-action:none;cursor:pointer;width:88%;height:17px;padding:0;border:0;margin:0;background:transparent;outline:none}
 .vg .vg-scrub::-webkit-slider-runnable-track{height:4px;background:linear-gradient(to right,#b7c5ff var(--played,0%),#ffffff55 var(--played,0%));border-radius:6px;box-shadow:0 1px 3px #0007}
 .vg .vg-scrub::-webkit-slider-thumb{appearance:none;width:10px;height:10px;margin-top:-3px;background:#f5f7ff;border-radius:50%;box-shadow:0 1px 3px #0008}
 .vg .vg-scrub:focus-visible::-webkit-slider-thumb{outline:2px solid #8ca6ff;outline-offset:2px}
 .vg .vg-scrub:is(:hover,:focus-visible,:active)+.vg-clock{display:block;position:absolute;top:6px;left:50%;transform:translateX(-50%);white-space:nowrap;color:#fff;background:#11141dd9;border-radius:6px;padding:3px 7px;font-size:11px;font-variant-numeric:tabular-nums;pointer-events:none}
}
.vg .vg-cover.vg-empty{cursor:pointer;border:1px dashed var(--cw-edge)}
.vg .vg-cover.vg-empty:hover{border-color:var(--pin)}
.vg .vg-row,.vg .vg-shot,.vg .vg-params{font-variant-numeric:tabular-nums}
.vg .vg-row:has(.vg-primary){gap:3px}
.vg .vg-row select{padding-inline:4px}
.vg .vg-engine select{flex:1;font-weight:550;text-overflow:ellipsis;overflow:hidden;padding-left:8px}
.vg .vg-engine button{width:29px;color:var(--cw-muted);background:var(--soft)}
.vg .vg-video-params{display:grid;grid-template-columns:1fr 1.33fr 1fr;gap:5px}
.vg .vg-video-params select{width:100%;font-size:12px;font-variant-numeric:tabular-nums}
.vg .vg-video-params select:disabled{color:var(--cw-muted);opacity:1;cursor:default}
.vg .vg-generate select{width:59px}
.vg .vg-generate .vg-primary{flex:1;min-width:0;padding-inline:4px}
.vg .vg-bill{display:grid;gap:12px;min-width:0;overflow-wrap:anywhere}
.vg .vg-bill>div{display:flex;gap:12px;align-items:center;min-width:0}
.vg .vg-bill img{width:98px;height:70px;object-fit:contain;border-radius:10px;background:var(--soft)}
.vg .vg-bill small{display:block;line-height:1.65}
.vg .vg-bill p{padding:10px 12px;border-radius:10px;line-height:1.65;background:var(--soft);margin:0;overflow:auto;max-height:120px;white-space:pre-wrap}
.cw-image-stage{position:absolute;inset:0;container-type:size}
.cw-image-rail{--rail-bg:#fff;--button:#405ad6;box-sizing:border-box;scrollbar-width:none;overscroll-behavior:contain;user-select:none}
[data-video-theme=dark] .cw-image-rail{--rail-bg:#15161a;--button:#506adf}
.cw-image-rail button{align-items:center;justify-content:center;flex:none;white-space:nowrap;box-sizing:border-box;cursor:pointer;background:transparent;border:0;box-shadow:none;margin:0;font:500 11px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;transition:color .13s,background-color .13s}
.cw-image-rail svg{box-sizing:border-box}
.cw-image-rail button:disabled{opacity:.45;cursor:default}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button.is-linked{background:var(--cw-selected);color:var(--cw-blue)}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail{position:absolute;inset:0 auto 0 0;z-index:3;display:flex;align-items:center;flex-direction:column;gap:5px;padding:14px 4px 10px;width:var(--rail);background:var(--rail-bg);border-right:1px solid var(--cw-edge);overflow:auto;cursor:default}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button{width:100%;height:53px;padding:0;display:flex;flex-direction:column;font-size:11px;gap:4px;color:var(--cw-muted);border-radius:11px}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button>svg{width:19px;height:19px}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button[aria-expanded=true],:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button:hover:enabled{color:var(--cw-ink);background:var(--cw-hover)}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail .vg-create{color:var(--cw-ink);margin-bottom:6px;height:57px}
:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail .vg-create svg{height:29px;width:29px;border-radius:10px;color:white;background:var(--button);padding:5px}
.vg-rail i{flex:1;min-height:12px}
.vg .vg-drawer{position:absolute;left:calc(var(--rail) + 8px);top:10px;width:min(264px,100% - var(--rail) - 16px);max-height:calc(100% - 20px);overflow:auto;z-index:4;display:flex;flex-direction:column;background:var(--cw-surface);box-shadow:var(--cw-shadow);padding:10px;border:1px solid var(--cw-edge);border-radius:16px;gap:3px;cursor:default}
.vg .vg-drawer header,.vg-wall header{display:flex;align-items:center;gap:9px;padding:4px 6px 9px}
.vg .vg-drawer header button{margin-left:auto}
.vg .vg-drawer>button{height:54px;gap:11px;justify-content:flex-start;text-align:left;min-width:0;padding:4px 10px}
.vg-drawer>button>svg:first-child{color:var(--accent,var(--pin))}
.vg-drawer button>div{display:flex;flex-direction:column;min-width:0;flex:1}
.vg-drawer button>div b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:550}
.vg-drawer button img{width:29px;height:34px;border-radius:5px}
.vg .vg-drawer button[aria-pressed=true]{background:var(--cw-selected)}
.vg .vg-drawer>small{padding:18px 6px;text-align:center}
.vg-drawer label{display:flex;align-items:center;gap:6px;padding:6px 9px;background:var(--soft);border-radius:9px;margin:0 0 6px}
.vg-drawer input{color:inherit;background:none;width:100%;min-width:0;outline:none;border:0;user-select:text;font:inherit}
.vg-drawer label:focus-within{box-shadow:0 0 0 1px var(--pin)}
.vg-kbd{display:flex;align-items:center;justify-content:space-between;font-size:12px;padding:7px 5px}
.vg .vg-mode,.vg .vg-zoom{display:flex;align-items:center;position:absolute;gap:2px;padding:4px;border-radius:12px;background:var(--cw-surface);border:1px solid var(--cw-edge)}
.vg .vg-mode{top:12px;left:calc(50% + var(--rail)/2);transform:translateX(-50%);z-index:2}
.vg .vg-mode button{padding:0 14px;height:28px;gap:7px;font-size:12px;color:var(--cw-muted)}
.vg .vg-mode button[aria-pressed=true],.vg-wall button[aria-pressed=true],.vg .vg-zoom button[aria-pressed=true]{background:var(--cw-selected);color:var(--cw-blue)}
.vg .vg-zoom{bottom:12px;left:calc(var(--rail) + 14px);max-width:calc(100% - var(--rail) - 22px);overflow:auto;scrollbar-width:none}
.vg .vg-zoom button{min-width:30px;padding-inline:6px;border-radius:7px;flex-shrink:1}
.vg .vg-zoom button:nth-child(8){min-width:46px}
.vg-zoom i{display:block;background:var(--cw-edge);width:1px;height:16px;flex:none;margin-inline:4px}
.vg .vg-state{display:flex;top:20px;padding:3px 6px;background:var(--paper);border-radius:10px}
.vg-state i{background:#39af8f;border-radius:50%;width:7px;height:7px}
.vg-state i.failed{background:#db7559}.vg-state i.saving{background:#cb9c41}
.vg .vg-guide{font-size:12px;right:18px;bottom:21px;background:var(--paper);padding:3px 6px;border-radius:8px}
.vg .vg-intro,.vg .vg-wall{position:absolute;inset:0 0 0 var(--rail);overflow:auto;cursor:default}
.vg-intro{display:flex;text-align:center;padding:60px 16px 50px;pointer-events:none}
.vg-intro>div{margin:auto;pointer-events:auto}
.vg-intro strong{font-weight:550;font-size:clamp(19px,2.4cqw,28px);letter-spacing:.01em}
.vg-intro p{color:var(--cw-muted);font-size:13px;margin:7px auto 28px}
.vg-starts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.vg .vg-starts button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;text-align:left;width:clamp(136px,16cqw,170px);height:134px;gap:4px;border-radius:17px;padding:0 17px;background:var(--cw-surface);border:1px solid var(--cw-edge);box-shadow:0 4px 16px #0c123706;transition:transform .18s,background-color .18s,border-color .18s}
.vg .vg-starts button:hover:enabled{transform:translateY(-3px);border-color:var(--pin);background:var(--cw-surface);color:inherit}
.vg-starts b{font-size:15px;font-weight:550}
.vg-starts i{color:var(--pin);height:34px}
.vg-starts [data-start=board] i{color:#46b1a4}.vg-starts [data-start=image] i{color:#e3a557}.vg-starts [data-start=capture] i{color:#ab8be6}
.vg-begin{margin:18px 0 0;display:flex;gap:8px;justify-content:center}
.vg-begin button{color:var(--cw-muted)}
.vg[data-wall=true] .vg-world{visibility:hidden;pointer-events:none}
.vg .vg-wall{padding:68px clamp(14px,4cqw,60px) 32px;background:var(--paper)}
.vg .vg-wall>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(205px,100%),1fr));gap:24px 16px}
.vg-wall header{padding:0 0 17px;gap:4px}
.vg-wall header strong{font-size:17px}
.vg .vg-wall header button{height:31px;width:auto;padding-inline:12px;border-radius:9px;font-variant-numeric:tabular-nums}
.vg-wall article{min-width:0}
.vg .vg-wall article>.vg-player,.vg .vg-wall article>.vg-cover{height:auto;width:100%;aspect-ratio:1;display:block;background:var(--cw-surface);border:1px solid var(--cw-edge);border-radius:14px}
.vg .vg-wall article>.vg-cover:hover{border-color:var(--pin)}
.vg .vg-wall footer{display:flex;align-items:center;padding:6px 0;gap:8px;font-size:12px;justify-content:space-between}
.vg-wall footer>span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.vg-wall footer button{color:var(--cw-muted)}
.vg .vg-status{left:calc(50% + var(--rail)/2);max-width:calc(100% - var(--rail) - 16px);padding:4px 7px 4px 12px;border-radius:12px}
.vg .vg-status>span{max-height:5em;overflow:auto;overscroll-behavior:contain}
.vg .vg-status>i,.vg .vg-status>button{flex:none}
.vg .vg-status>button{color:var(--cw-blue)}
.vg .vg-row.vg-clip-tools button{padding-inline:3px;gap:3px;white-space:nowrap}
.vg .vg-clip-tools .vg-post{color:var(--cw-blue);background:color-mix(in srgb,var(--cw-blue) 10%,transparent)}
.vg .vg-render{font-size:13px;line-height:1.5}
.vg .vg-render progress{width:100%;height:5px;accent-color:var(--cw-blue)}
.vg .vg-render>.vg-scroll{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain}
.vg .vg-render>.vg-scroll>div{display:flex;gap:10px;border-top:1px solid var(--cw-edge);padding:8px 0;overflow-wrap:anywhere}
.vg .vg-render b{color:var(--cw-blue);font-variant-numeric:tabular-nums}
.vg .vg-render>small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vg .vg-cut-summary{height:25px;font-size:12px;color:var(--cw-blue);background:var(--cw-selected);padding:0 6px}
.vg .vg-cut-summary small{margin-left:auto;font-size:11px}
.vg .vg-cut-info{min-height:0;overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere;user-select:text;font-variant-numeric:tabular-nums}
.vg .vg-cut-info>p{margin:5px 0 15px;color:var(--cw-muted);font-size:12px}
.vg .vg-cut-info h4,.vg .vg-cut-info summary{font-size:13px;font-weight:550;margin:12px 0 6px}
.vg .vg-cut-info summary{cursor:pointer;color:var(--cw-blue)}
.vg .vg-cut-line{display:flex;flex-wrap:wrap;gap:4px 12px;padding:9px 0;border-top:1px solid var(--cw-edge)}
.vg .vg-cut-line strong{flex:1;font-weight:550}
.vg .vg-cut-line p{flex-basis:100%;margin:0;white-space:pre-wrap}
.vg:has(.vg-cut-info) .vg-status{display:none}
.vg .vg-pick{display:grid;place-items:center;flex:none;width:26px;height:26px;min-width:26px;padding:0;border-radius:50%;border:1.4px solid color-mix(in srgb,var(--cw-blue) 56%,transparent);background:var(--cw-selected);color:var(--cw-blue);font-size:13px;font-weight:650;line-height:1;font-variant-numeric:tabular-nums}
.vg .vg-pick:is([aria-pressed=true],:hover:enabled){background:var(--button);color:white;border-color:transparent}
.vg .vg-wall footer .vg-pick{width:29px;height:29px}
.vg .vg-wall article:is([data-picked=true],[aria-busy=true]) .vg-player{outline:2px solid var(--cw-blue);outline-offset:2px}
.vg .vg-sequence{bottom:10px;left:calc(var(--rail) + 12px);right:12px;gap:5px;z-index:3;min-width:0;border-radius:14px;padding:6px 7px;font-size:12px;line-height:1.3;box-shadow:0 4px 16px #14233917}
.vg .vg-sequence strong{white-space:nowrap;font-weight:550;padding:0 5px;font-variant-numeric:tabular-nums}
.vg .vg-sequence button{height:30px;padding:0 7px;border-radius:8px;font-size:12px}
.vg .vg-order-list{flex:1;display:flex;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:thin;gap:6px}
.vg .vg-order-item{display:flex;align-items:center;flex:none;gap:1px;background:var(--soft);border-radius:9px;padding-inline:3px}
.vg .vg-order-item button{padding-inline:3px;height:27px;min-width:22px;border-radius:6px;color:var(--cw-muted)}
.vg .vg-order-item button>svg{width:14px;height:14px}
.vg .vg-order-item button:first-child{color:var(--cw-ink);height:32px;gap:6px}
.vg .vg-order-item button:first-child img{width:28px;height:22px;border-radius:4px;object-fit:cover;flex:none}
.vg .vg-order-item button:first-child span{display:block;max-width:88px;text-overflow:ellipsis;overflow:hidden}
.vg .vg-order-item b{display:grid;place-items:center;min-width:19px;height:19px;background:var(--cw-selected);color:var(--cw-blue);border-radius:50%;font-size:11px;font-weight:650}
.vg .vg-order-item button:focus-visible{outline-offset:-2px}
.vg:has(.vg-sequence) .vg-guide{display:none}
.vg:has(.vg-sequence) .vg-wall{padding-bottom:80px}
.vg[data-wall=true]:has(.vg-sequence) .vg-status{bottom:70px}
.vg:has(.vg-sequence) .vg-tip{bottom:71px}
@container(min-width:980px){
 .vg[data-wall=false] .vg-sequence{left:calc(var(--rail) + 330px)}
 .vg[data-wall=false]:has(.vg-sequence) .vg-status{bottom:70px}
}
@container(max-width:979px){
 .vg:has(.vg-sequence) .vg-zoom{bottom:68px}
 .vg[data-wall=false]:has(.vg-sequence) .vg-status{bottom:113px}
 .vg:has(.vg-sequence) .vg-tip{bottom:112px}
}
@container(max-width:535px){
 .vg .vg-sequence{flex-wrap:wrap;gap:3px;padding:5px;left:calc(var(--rail) + 6px);right:6px}
 .vg .vg-sequence strong{margin-right:auto}
 .vg .vg-order-list{order:-1;flex-basis:100%}
 .vg:has(.vg-sequence) .vg-zoom{bottom:99px}
 .vg:has(.vg-sequence) .vg-wall{padding-bottom:105px}
 .vg[data-wall=false]:has(.vg-sequence) .vg-status{bottom:145px}
 .vg[data-wall=true]:has(.vg-sequence) .vg-status{bottom:99px}
}
.vg:has(.vg-status) .vg-guide{display:none}
.vg:has(.vg-tip) .vg-status{bottom:108px}
@container(max-width:700px){
 .vg{--rail:49px}.vg .vg-guide,.vg .vg-state{display:none}
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button{font-size:10px;height:48px}
 .vg .vg-zoom{gap:0;left:calc(var(--rail) + 6px);max-width:calc(100% - var(--rail) - 12px)}
 .vg .vg-zoom button{min-width:26px;padding:0 4px}
 .vg-zoom i{margin-inline:2px}
 .vg .vg-tip{bottom:61px}
 .vg-starts{grid-template-columns:repeat(2,1fr);gap:9px}
 .vg .vg-starts button{height:112px;width:clamp(105px,36cqw,150px);padding:0 10px}
 .vg .vg-starts small{font-size:11px}
 .vg .vg-mode{top:9px}
 .vg .vg-wall header button{padding:0 5px;font-size:12px}
 .vg .vg-wall header strong{font-size:14px}
}
@container(max-width:360px){
 .vg .vg-zoom button{min-width:23px;padding:0 3px}
 .vg .vg-zoom button:nth-child(8){min-width:40px}
 .vg .vg-zoom button>svg{width:14px}
 .vg .vg-starts small{display:none}
 .vg .vg-intro p{font-size:11px}
 .vg .vg-wall header strong{display:none}
}
@media(prefers-reduced-motion:reduce){.vg .vg-starts button,.vg .vg-card{transition:none}}

.cw-film{position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;padding:14px clamp(10px,2.5cqw,36px);background:#f3f6fb;color:var(--cw-ink);overflow:auto;overscroll-behavior:contain;font:13px/1.4 -apple-system,"PingFang SC",sans-serif}
[data-video-theme] .cw-film{background:var(--cw-bg)}
.cw-film>*{flex:none;width:min(100%,1120px);margin-inline:auto;box-sizing:border-box}
.cw-film :is(.cw-film-head,.cw-film-transport,.cw-film-tools,.cw-film-edit,.cw-film-error,.cw-film-start-buttons){display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.cw-film-head strong,.cw-film-edit strong{display:flex;align-items:center;gap:7px;font-size:14px;white-space:nowrap}
.cw-film-head strong svg{color:var(--cw-blue)}
.cw-film small,.cw-film-start p{color:var(--cw-muted);font-size:12px}
.cw-film :is(button,select,label){background:var(--cw-surface);border:1px solid var(--cw-edge);color:var(--cw-ink)}
.cw-film button{transition:background .14s,border-color .14s}
.cw-film button:not(:disabled):hover{color:var(--cw-blue);border-color:var(--cw-blue)}
.cw-film button.is-main{background:#365bd8;color:white;min-height:32px;border:0;padding-inline:14px}
.cw-film button.is-main:enabled:hover{color:white;background:#2549c7}
.cw-film-start{flex:1;min-height:205px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center}
.cw-film-start h2,.cw-film-start p{margin:0}
.cw-film-start h2{font-size:19px;letter-spacing:-.5px}
.cw-film-start-buttons{justify-content:center;margin-top:6px}
.cw-film-start>button{background:none;border-color:transparent;color:var(--cw-blue)}
.cw-film-cover{display:flex;margin-bottom:14px;isolation:isolate}
.cw-film-cover img{width:clamp(66px,13cqw,120px);aspect-ratio:4/5;object-fit:cover;border:3px solid white;border-radius:14px;box-shadow:var(--cw-shadow)}
.cw-film-cover img:nth-child(2){z-index:2;margin:0 -15px;translate:0 -6px}
.cw-film-cover img:first-child:not(:only-child){rotate:-9deg}.cw-film-cover img:nth-child(3){rotate:9deg}
.cw-film-screen{flex:1;min-height:115px;display:grid;place-items:center;container-type:size;grid-template-columns:100%;grid-template-rows:100%;overflow:hidden}
.cw-film-media{display:grid;place-items:center;grid-template-columns:100%;grid-template-rows:100%;border-radius:10px;background:#111318;color:white;overflow:hidden}
.cw-film-media img{display:block;height:100%;object-fit:contain;user-select:none}
.cw-film-transport{font:500 12px/1.2 ui-monospace,monospace}
.cw-film-transport input{flex:1;min-width:44px;accent-color:#365bd8;cursor:pointer}
.cw-film-transport button.is-main{padding:0;width:32px}
.cw-film-track,.cw-film-palette{display:flex;position:relative;overflow-x:auto;align-items:center;gap:6px;padding:3px 2px 6px;scrollbar-width:thin;overscroll-behavior:contain}
.cw-film .cw-film-track button,.cw-film-palette button{height:clamp(58px,9vh,90px);aspect-ratio:1.48;flex:none;padding:0;border:2px solid transparent;border-radius:10px;overflow:hidden;position:relative;isolation:isolate;cursor:grab;background:var(--cw-surface)}
.cw-film .cw-film-track button[aria-pressed=true]{border-color:var(--cw-blue);box-shadow:0 0 0 2px var(--cw-surface)}
.cw-film :is(.cw-film-track,.cw-film-palette) img{width:100%;height:100%;object-fit:cover}
.cw-film-track :is(b,small),.cw-film-palette span{position:absolute;bottom:5px;font:550 11px/1.2 -apple-system,sans-serif;color:white;background:#121725a8;border-radius:5px;padding:3px 5px}
.cw-film-track b{left:5px}.cw-film-track small{right:5px}
.cw-film-track i{position:absolute;top:0;bottom:0;width:2px;background:white;box-shadow:0 0 5px #1b2b5877}
.cw-film-palette button{height:66px;cursor:pointer}.cw-film-palette span{max-width:86%;overflow:hidden;text-overflow:ellipsis}
.cw-film-tools button:not(:has(span)),.cw-film-edit button{width:30px;padding:0}
.cw-film-edit strong{font-size:12px}.cw-film-edit label{gap:2px;padding:0}.cw-film-edit label button{border:none;background:none}
.cw-film-edit input{flex:1;min-width:150px;border:1px solid var(--cw-line);background:var(--cw-surface);color:inherit;border-radius:16px;padding:0 12px;height:30px;font-size:12px}
.cw-film-error{color:#bd4c38;overflow-wrap:anywhere}
@container(max-width:550px){.cw-film{padding:10px;gap:7px}.cw-film-head strong svg,.cw-film-head small,.cw-film-head button:not(.is-main) span{display:none}.cw-film button,.cw-film select{padding-inline:7px}.cw-film-head strong{font-size:12px}}
@media(max-height:660px){.cw-film{gap:4px;padding-block:6px}.cw-film-cover img{width:56px}.cw-film .cw-film-track button{height:50px}}

/* Native DSH composer. A single surface floats over the same canvas backdrop. */
/* Resolve iframe width and height before the child ResizeObserver runs.
   Match the 740 px toolbar breakpoint, plus macOS window button clearance. */
.dsh-canvas-overlay.cw-full{--cw-height:56px;border-left:0;background:#f3f6fb}
.cw-full .dsh-canvas-frame-wrap{--rail:64px}
@media (max-width:700px){.cw-full .dsh-canvas-frame-wrap{--rail:49px}}
@media (width < 740px){.dsh-canvas-overlay.cw-full:has(>.cw-tools:not(.is-start)){--cw-height:90px}}
@media (width < 834px){.dsh-canvas-overlay.cw-full.cw-mac:has(>.cw-tools:not(.is-start)){--cw-height:90px}}
[data-ds-dark-theme] .dsh-canvas-overlay.cw-full{background:#15171c}
.cw-full .dsh-canvas-frame-wrap{margin-bottom:var(--cw-composer-space,0px)}
.cw-full .dsh-materials-preview.cw-compare{bottom:var(--cw-composer-space,0px);height:auto;box-sizing:border-box}
.cw-full:has(.cw-chat-resume){--cw-chat-space:51px;--cw-composer-space:var(--cw-chat-space)}
[data-phase]:has([data-cw-chat]){isolation:auto!important}
[data-cw-chat] [data-composer-seat]>div>div>div>div:has([data-slot="conversation.hero.brand.mark"]){display:none!important}
[data-cw-chat] [data-composer-seat] :has(>[data-slot="conversation.input.dock"]){padding-block:0!important;margin:0!important;gap:5px}
[data-cw-chat] [data-composer-seat] [data-composer-input]{min-height:26px}
[data-cw-chat] [data-chat-flow-kind][data-cw-sized]{content-visibility:auto;contain-intrinsic-block-size:auto var(--cw-row-height)}
[data-cw-chat=history] [data-conversation-scroll]{border-radius:14px}
[data-cw-chat]{--chat-paper:var(--dsw-alias-bg-base,#fff);--chat-ink:var(--dsw-alias-label-primary,#202d41);--chat-edge:color-mix(in srgb,var(--chat-ink) 11%,transparent);--chat-shadow:0 2px 4px #172c4a07,0 10px 32px #172c4a10;--chat-width:min(756px,100vw - 24px)}
[data-cw-chat=compose] [data-composer-seat],[data-cw-chat=history]{position:fixed!important;inset:auto auto 10px calc(50% - var(--chat-width) / 2)!important;width:var(--chat-width)!important;box-sizing:border-box;z-index:21!important;pointer-events:auto;--dsh-composer-side-clearance:10px;--dsh-composer-dock-inset:5px;--dsh-chat-content-width:calc(var(--chat-width) - 32px);--dsh-composer-card-max-width:100%}
[data-cw-chat=compose] [data-composer-seat]{background:transparent!important;will-change:auto!important;max-height:52vh;--dsh-composer-text-max-height:min(132px,16vh)}
[data-cw-chat=history]{height:min(470px,49vh);border-radius:24px;box-shadow:var(--chat-shadow),0 0 0 1px var(--chat-edge);background:var(--chat-paper);padding:12px 4px 0}
[data-cw-chat=history] [data-conversation-scroll]{scrollbar-gutter:auto;overscroll-behavior:contain}
[data-cw-chat=history] [data-composer-seat]{--dsh-composer-text-max-height:min(110px,12vh);will-change:auto!important;background:var(--chat-paper)!important}
[data-cw-chat] [data-composer-card]{border-radius:24px!important;box-shadow:var(--chat-shadow)!important;border:1px solid var(--chat-edge)!important;background:var(--chat-paper)!important}
[data-cw-chat] [data-composer-card]:focus-within{border-color:color-mix(in srgb,#5577ef 52%,transparent)!important;box-shadow:0 0 0 3px #365bd80d,var(--chat-shadow)!important}
[data-cw-chat] .dsh-canvas-dock{display:flex;width:100%;max-width:100%;box-sizing:border-box;gap:6px;align-items:center;padding:0 5px;flex-wrap:wrap}
[data-cw-chat] .dsh-canvas-dock :is(.cw-chat-label,.cw-chat-control,.dsh-canvas-ratio-chip),.cw-chat-resume{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 9px;background:transparent;font:500 12px/1 -apple-system,"PingFang SC",sans-serif;color:var(--cd-muted);border:0;border-radius:16px;cursor:pointer;white-space:nowrap}
[data-cw-chat] .dsh-canvas-dock .cw-chat-label{font-weight:600;color:var(--cd-ink);cursor:default}
.cw-chat-label svg{color:var(--cd-blue)}
.dsh-canvas-dock:has(.cw-video-tools){container:video-dock / inline-size}
.dsh-canvas-dock .cw-video-tools,.dsh-canvas-dock .cw-edit-prompts{display:flex;align-items:center;min-width:0;max-width:100%;gap:5px;font:500 12px/1.4 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--cd-muted)}
.dsh-canvas-dock .cw-video-tools{flex:1 1 306px;flex-wrap:wrap}
.dsh-canvas-dock .cw-video-tools :is(button,.cw-chat-video),.dsh-canvas-dock .cw-edit-prompts button{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 8px;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;white-space:nowrap;cursor:pointer}
.cw-video-tools svg,.cw-chat-video b{flex:none}
.cw-video-tools .cw-video-target{display:inline-flex;align-items:center;min-width:0;max-width:min(304px,100%);border-radius:9px;background:var(--cd-tint);color:var(--cd-blue)}
.dsh-canvas-dock .cw-video-target .cw-chat-video{min-width:0;padding:0 5px 0 9px}
.dsh-canvas-dock .cw-video-target span.cw-chat-video{cursor:default}
.dsh-canvas-dock .cw-video-target .cw-video-clear{width:26px;flex:none;padding:0;color:var(--cd-muted)}
.cw-video-tools button span,.cw-chat-video span{overflow:hidden;text-overflow:ellipsis}
.cw-video-tools .cw-video-voice{max-width:140px}
.dsh-canvas-dock .cw-video-tools :is(.cw-video-edit,.cw-video-retry){color:var(--cd-blue)}
.dsh-canvas-dock .cw-edit-prompts{order:4;flex-basis:100%;flex-wrap:wrap;gap:6px;padding:1px 0 4px}
.dsh-canvas-dock .cw-edit-prompts button{height:27px;padding:0 11px;color:var(--cd-ink);background:var(--cd-soft);border:1px solid var(--cd-line);border-radius:16px}
.cw-edit-prompts span{margin-left:4px;font-weight:400}
.cw-edit-copy{flex:1 0 100%;white-space:normal;user-select:text;color:var(--cd-ink)}
.dsh-canvas-dock :is(.cw-video-tools,.cw-edit-prompts) button:is(:hover,[aria-expanded=true]){background:var(--cd-tint);color:var(--cd-blue)}
.dsh-canvas-dock :is(.cw-video-tools,.cw-edit-prompts) button:disabled{cursor:default;opacity:.6}
@container video-dock (max-width:550px){
 .dsh-canvas-dock .cw-video-tools{flex:1 1 200px;gap:2px}
 .dsh-canvas-dock .cw-video-tools .cw-video-voice span{display:none}
 .cw-video-tools .cw-video-target{max-width:max(125px,100% - 140px)}
 .dsh-canvas-dock .cw-video-tools button{padding:0 5px}
 .dsh-canvas-dock .cw-edit-prompts{gap:4px}
 .dsh-canvas-dock .cw-edit-prompts button{padding:0 8px}
}
[data-cw-chat] .cw-chat-controls{display:flex;align-items:center;margin-left:auto;gap:2px}
[data-cw-chat] .dsh-canvas-dock :is(.cw-chat-control:hover,.dsh-canvas-ratio-chip:hover,.cw-chat-add){background:var(--cd-tint);color:var(--cd-blue)}
[data-cw-chat] .dsh-canvas-attach-state{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cw-full .cw-chat-resume{position:absolute;z-index:10;bottom:12px;left:50%;transform:translateX(-50%);height:36px;padding:0 16px;gap:8px;color:var(--cw-ink);background:var(--cw-surface);border:1px solid var(--cw-edge);border-radius:20px;box-shadow:var(--cw-shadow)}
.cw-chat-resume:hover,.cw-chat-resume svg:first-child{color:var(--cw-blue)}
@media(max-width:595px){[data-cw-chat] .dsh-canvas-dock .cw-chat-label{display:none}}
[data-cw-chat=history][data-content-phase=hero]{height:auto;padding:8px 0 0;background:transparent;box-shadow:none}
[data-cw-chat=history][data-content-phase=hero] [data-composer-seat]{background:transparent!important}
[data-cw-chat=history][data-content-phase=hero]:before{content:"发送第一条消息后，回复和任务进度会显示在这里";text-align:center;color:var(--dsw-alias-label-secondary,#68778b);font-size:12px;line-height:28px}
[data-cw-chat=history] [data-conversation-scroll]{min-height:0}
[data-cw-chat=history]:not([data-content-phase=hero]) [data-composer-card]{box-shadow:none!important}
[data-cw-chat=compose] [data-composer-seat]{max-height:none}
[data-cw-chat] [data-composer-seat]:has([data-slot="conversation.hero.workspace"]) [data-slot="conversation.hero.workspace"] button{font-size:12px}
[data-cw-chat] .dsh-canvas-dock .dsh-canvas-attach-state{order:5}
@media(min-width:760px){
 [data-cw-chat] [data-composer-seat] :has(>[data-slot="conversation.input.dock"]){position:relative}
 [data-cw-chat] [data-composer-seat] :has(>[data-slot="conversation.hero.workspace"]){position:absolute;top:0;left:10px;max-width:242px;z-index:1;padding-inline:0}
 [data-cw-chat] [data-composer-seat]:has([data-slot="conversation.hero.workspace"]) .dsh-canvas-dock{padding-left:258px}
 [data-cw-chat] [data-composer-seat]:has([data-slot="conversation.hero.workspace"]) .cw-chat-label{display:none}
}
/* A full-screen composer is rendered by DSH outside the overlay. Scope
   overrides to the active design workspace, including expanded chat history. */
.dsh-canvas-overlay[data-video-theme=light],body:has(.cw-full[data-video-theme=light]) [data-cw-chat]{
 --cw-bg:#f5f6f8;--cw-surface:#fff;--cw-edge:#dde1e8;--cw-soft:#f3f4f7;--cw-ink:#222936;--cw-muted:#586479;--cw-blue:#3758d4;
 --cw-selected:#4a65e71a;--cw-hover:#182d5310;--cw-shadow:0 8px 32px #151a301a;color-scheme:light
}
.dsh-canvas-overlay[data-video-theme=dark],body:has(.cw-full[data-video-theme=dark]) [data-cw-chat]{
 --cw-bg:#191a1e;--cw-surface:#26272c;--cw-edge:#3e4048;--cw-soft:#303137;--cw-ink:#f2f3f6;--cw-muted:#b0b2bf;--cw-blue:#a4b8ff;
 --cw-selected:#98afff20;--cw-hover:#ffffff0e;--cw-shadow:0 10px 30px #0004;color-scheme:dark
}
.dsh-canvas-overlay[data-video-theme],body:has(.cw-full[data-video-theme]) [data-cw-chat]{
 --cw-line:var(--cw-edge);--dsw-alias-bg-base:var(--cw-bg);--dsw-alias-bg-layer-1:var(--cw-surface);
 --dsw-alias-bg-layer-2:var(--cw-soft);--dsw-alias-bg-layer-3:var(--cw-surface);--dsw-alias-border-l2:var(--cw-edge);
 --dsw-alias-label-primary:var(--cw-ink);--dsw-alias-label-secondary:var(--cw-muted);--dsw-alias-label-tertiary:var(--cw-muted);
 --dsw-alias-interactive-bg-hover:var(--cw-hover);color:var(--cw-ink)
}
.dsh-canvas-overlay.cw-full[data-video-theme]{background:var(--cw-bg)}
.dsh-canvas-overlay[data-video-theme=dark] .dsh-canvas-toolbar{--cw-surface:#15161a}
.dsh-canvas-overlay[data-video-theme=dark] .cw-modes button[aria-pressed=true]{background:#343745;color:#c1cfff}
body:has(.cw-full[data-video-theme]) [data-cw-chat]{
 --chat-paper:var(--cw-surface);--chat-ink:var(--cw-ink);--chat-edge:var(--cw-edge);--chat-shadow:var(--cw-shadow)
}
body:has(.cw-full[data-video-theme]) [data-cw-chat] .dsh-canvas-dock{
 --cd-muted:var(--cw-muted);--cd-ink:var(--cw-ink);--cd-blue:var(--cw-blue);--cd-paper:var(--cw-surface);--cd-line:var(--cw-edge)
}
body:has(.cw-full[data-video-theme]) [data-cw-chat] [data-composer-input]{color:var(--cw-ink);caret-color:var(--cw-blue)}
body:has(.cw-full[data-video-theme]) [data-cw-chat=history] [data-conversation-scroll] :is(code:not(pre code),[data-inline-code]){
 background:var(--cw-soft)!important;color:var(--cw-ink)!important;border-color:var(--cw-edge)!important
}
body:has(.cw-full[data-video-theme]) [data-cw-chat] [data-composer-card] button:has([data-icon^=dsw-icon-plus]){background:var(--cw-soft);color:var(--cw-ink)}
body:has(.cw-full[data-video-theme]) [data-cw-chat] [data-composer-card] button:has([data-icon^=dsw-icon-plus]):hover{background:var(--cw-selected)}
@container(max-height:688px){:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail{gap:2px;padding-block:7px}:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button{height:45px}:is(.vg,.dsh-canvas-frame-wrap)>.vg-rail i{min-height:4px}}
.vg .vg-other>button{height:38px}
.vg .vg-other>.vg-zoom{position:static;align-self:stretch;max-width:100%;gap:0;padding:4px 0;box-shadow:none;border-radius:6px;flex:none;justify-content:space-around}
.vg .vg-other>.vg-zoom button{min-width:23px;padding:0 3px}
.vg .vg-other>.vg-zoom button:nth-child(8){min-width:38px}
.vg .vg-other>.vg-zoom i{margin-inline:2px}
@container(max-height:399px){
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail{padding-block:4px;gap:1px}
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button{height:clamp(33px,12.8cqh,42px);gap:2px}
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button>svg{height:17px;width:17px}
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button.vg-create{height:44px;margin-bottom:1px}
 :is(.vg,.dsh-canvas-frame-wrap)>.vg-rail button.vg-create svg{width:24px;height:24px;padding:4px}
 .vg .vg-mode{top:5px;padding:2px}
 .vg .vg-intro{padding-top:48px;padding-bottom:15px;pointer-events:auto}
}
@media(max-height:430px){.cw-paper{display:none}}
@media(prefers-reduced-motion:reduce){.dsh-canvas-overlay *{animation-duration:.01ms!important;transition:none!important}}
.cvp-dialog .cvp-field textarea.cvp-voices{display:block;width:100%;min-height:66px;max-height:22vh;resize:vertical;user-select:text;font:inherit;color:var(--vp-ink);background:var(--vp-soft);border:1px solid var(--vp-edge);border-radius:9px;padding:8px 10px}
.cvp-dialog .cvp-voices:focus-visible{outline:2px solid var(--vp-blue);outline-offset:1px}
/* Keep the native macOS controls clear when the desktop canvas covers the title bar. */
.dsh-canvas-overlay.cw-full.cw-mac .dsh-canvas-toolbar .cw-project{margin-left:max(94px,env(safe-area-inset-left,0px))}
@container(max-width:1040px){
 .dsh-canvas-overlay.cw-full.cw-mac .dsh-canvas-toolbar .cw-action span{display:none}
 .dsh-canvas-overlay.cw-full.cw-mac .cw-sync span{display:none}
}
@container(max-width:610px){
 .dsh-canvas-overlay.cw-full.cw-mac .dsh-canvas-toolbar .cw-project{max-width:38%}
 .dsh-canvas-overlay.cw-full.cw-mac .cw-logo{display:none}
}
.vg .vg-cut-actions{display:flex;align-items:center;gap:6px;flex:none}
.vg .vg-cut-actions button{font-size:12px;height:25px;padding:0 7px;color:var(--cw-blue);background:var(--cw-selected)}
.vg .vg-cut-actions .vg-cut-summary{flex:1}
.vg .vg-cut-actions button:hover{filter:brightness(1.1)}
.vg .vg-drawer.vg-voice{width:min(318px,100% - var(--rail) - 18px);padding:14px;z-index:9;cursor:default;gap:0}
.vg .vg-voice header{padding:0 0 9px;flex:none;border-bottom:1px solid var(--cw-edge)}
.vg .vg-voice header>svg{color:var(--cw-blue)}
.vg .vg-voice header strong{font-size:14px;font-weight:600;margin-right:auto}
.vg .vg-voice header button{margin:0;padding:4px 5px;color:var(--cw-muted);font-size:12px}
.vg .vg-voice-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:11px 0 0}
.vg .vg-voice-form>small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vg .vg-voice-form label{padding:0;gap:12px;margin:0;background:none;color:var(--cw-muted);font-size:12px;white-space:nowrap}
.vg .vg-voice-form select{flex:1;height:34px;line-height:1.4;color:var(--cw-ink);background:var(--soft);padding:0 8px;text-overflow:ellipsis}
.vg .vg-voice-form option{background:var(--cw-surface);color:var(--cw-ink)}
.vg .vg-voice-rate,.vg .vg-voice-sample>div{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--cw-muted)}
.vg .vg-voice-rate span{margin-right:8px;white-space:nowrap}
.vg .vg-voice-rate input{margin:0;min-width:38px;flex:1;cursor:pointer;accent-color:var(--button);height:18px}
.vg .vg-voice-rate button,.vg .vg-voice-sample>div button{height:23px;padding:0 4px;color:var(--cw-ink);background:var(--soft)}
.vg .vg-voice-rate button:last-child{background:transparent;font-variant-numeric:tabular-nums;color:var(--cw-blue)}
.vg .vg-voice-sample{padding:10px 12px 12px;border-radius:13px;background:var(--soft)}
.vg .vg-voice-sample small:first-child{margin-right:auto}
.vg .vg-voice-sample p{color:var(--cw-ink);font-size:14px;line-height:1.65;margin:8px 0 12px;overflow-wrap:anywhere;user-select:text}
.vg .vg-voice-listen{width:100%;background:var(--cw-surface);border:1px solid var(--cw-edge);color:var(--cw-blue);font-weight:550}
.vg .vg-voice-note{color:var(--cw-muted);font-size:12px;line-height:1.6;overflow-wrap:anywhere}
.vg .vg-voice-form .vg-primary{height:35px;font-size:13px}
.vg .vg-voice-form [role=alert]{color:var(--cw-ink);padding:8px;border-radius:9px;background:#ed8b4021;overflow-wrap:anywhere}
/* Version labels keep the type, take number and current selection separate. */
.vg [data-series]{--series:var(--cw-blue)}
.vg [data-series=film]{--series:#127866}
.vg [data-series=post]{--series:#955015}
.vg [data-series=montage]{--series:#7552c4}
.vg[data-dim=true] [data-series=film]{--series:#73d4bd}
.vg[data-dim=true] [data-series=post]{--series:#f5b974}
.vg[data-dim=true] [data-series=montage]{--series:#c7abff}
.vg .vg-card[data-series] header{gap:5px}
.vg .vg-card[data-series] header strong{min-width:0;font-size:13px}
.vg .vg-stacked:before,.vg .vg-stacked:after{content:"";position:absolute;pointer-events:none;inset:-6px 10px auto;height:5px;border-radius:10px 10px 0 0;background:color-mix(in srgb,var(--series) 27%,var(--cw-surface))}
.vg .vg-stacked:after{inset:-10px 20px auto;height:4px;opacity:.6}
.vg .vg-takes{display:flex;align-items:center;gap:3px;flex:none;background:color-mix(in srgb,var(--series) 8%,var(--cw-surface));padding:2px;border-radius:9px;margin:-2px 0}
.vg .vg-takes button,.vg .vg-takes select{height:24px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--cw-muted);border-radius:7px;padding:0 6px;background:transparent;gap:4px}
.vg .vg-takes select,.vg .vg-takes button[aria-pressed]{flex:1}
.vg .vg-takes button[aria-pressed=true]{background:var(--cw-surface);color:var(--series);box-shadow:0 1px 3px #0002,0 0 0 1px color-mix(in srgb,var(--series) 33%,transparent)}
.vg .vg-takes button small{font-size:10px;color:var(--series)}
.vg .vg-takes button[aria-pressed]{padding-inline:3px;min-width:0}
.vg .vg-takes select{min-width:0;width:0}
.vg .vg-takes button.vg-version-badge{gap:3px;padding-inline:5px;font-size:11px;outline:0}
.vg .vg-takes:has(button:nth-child(5)) .vg-version-badge svg{display:none}
.vg .vg-origin g[role=button]{pointer-events:all;cursor:pointer}
.vg .vg-origin rect{fill:var(--cw-surface);stroke:var(--cw-edge)}
.vg .vg-origin text{font-size:11px;fill:var(--cw-muted)}
.vg .vg-origin g:is(:hover,:focus) rect{stroke:var(--cw-blue)}
.vg .vg-origin g:is(:hover,:focus) text{fill:var(--cw-blue)}
.vg button.vg-version-badge,.vg .vg-versions b{display:inline-flex;align-items:center;justify-content:center;color:var(--series);background:color-mix(in srgb,var(--series) 12%,var(--cw-surface));font-size:12px;font-weight:650;line-height:1;height:23px;width:auto;gap:4px;padding:0 6px;border-radius:6px;flex:none;font-variant-numeric:tabular-nums}
.vg .vg-version-badge span,.vg .vg-versions em{font-size:11px;font-weight:550;font-style:normal;line-height:1.4;white-space:nowrap;color:var(--series)}
.vg button.vg-version-badge:hover{color:var(--series);background:color-mix(in srgb,var(--series) 21%,var(--cw-surface))}
.vg .vg-card.vg-active header .vg-version-badge{outline:1px solid color-mix(in srgb,var(--series) 48%,transparent)}
.vg .vg-version-badge b{font-weight:650}
.vg .vg-version-badge svg{width:11px;height:11px}
.vg .vg-wall>header{flex-wrap:wrap}
.vg .vg-wall .vg-only-latest{gap:5px;border:1px solid var(--cw-edge)}
.vg .vg-wall article{position:relative}
.vg .vg-wall article .vg-version-badge{position:absolute;left:9px;top:9px;height:26px;box-shadow:0 1px 5px #0002}
.vg[data-wall=versions] .vg-world{visibility:hidden;pointer-events:none}
.vg .vg-wall.vg-versions{display:grid;grid-template-columns:clamp(254px,26cqw,340px) minmax(0,1fr);gap:clamp(12px,2.7cqw,38px);padding:66px clamp(16px,3cqw,48px) 18px;overflow:hidden;background:var(--paper);touch-action:pan-y}
.vg .vg-versions :is(aside,main){display:flex;flex-direction:column;min-height:0;min-width:0;gap:12px}
.vg .vg-versions aside{border-right:1px solid var(--cw-edge);padding-right:16px}
.vg .vg-versions header{display:flex;gap:8px;align-items:center;min-height:32px;padding:0 2px}
.vg .vg-versions header strong{display:block;flex:0 1 auto;font-weight:600;font-size:16px}
.vg .vg-versions header button{margin-left:auto;background:var(--cw-surface);border:1px solid var(--cw-edge);color:var(--cw-ink)}
.vg .vg-versions header button[aria-pressed=true]{background:var(--cw-selected);color:var(--cw-blue)}
.vg .vg-versions aside header small{margin-left:auto}
.vg .vg-versions label{display:flex;align-items:center;gap:7px;background:var(--cw-surface);padding:0 11px;border:1px solid var(--cw-edge);height:34px;flex:none;border-radius:10px;color:var(--cw-muted)}
.vg .vg-versions label:focus-within{border-color:var(--pin)}
.vg .vg-versions input{border:0;background:none;outline:none;flex:1;color:var(--cw-ink);font:inherit;font-size:12px;min-width:0;user-select:text}
.vg .vg-versions nav{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding-bottom:16px}
.vg .vg-versions nav section{padding:4px 0;border-bottom:1px solid var(--cw-edge)}
.vg .vg-versions nav button{width:100%;justify-content:flex-start;padding:0 9px;gap:8px;height:41px;text-align:left}
.vg .vg-versions nav button strong,.vg .vg-versions nav button span{flex:1;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.vg .vg-versions nav button strong{font-weight:600}
.vg .vg-versions nav button svg{color:var(--cw-muted)}
.vg .vg-versions nav button i{background:var(--series);width:7px;height:7px;border-radius:50%;flex:none}
.vg .vg-versions nav .vg-take-row{height:38px;color:var(--cw-muted);gap:7px}
.vg .vg-versions nav .vg-take-row span{font-size:12px}
.vg .vg-versions nav .vg-take-row b{min-width:32px;font-size:12px}
.vg .vg-versions nav .vg-take-row[aria-current=true]{background:var(--cw-selected);color:var(--cw-ink)}
.vg .vg-versions nav .vg-take-row[aria-current=true] b{background:var(--button);color:white}
.vg .vg-versions nav .vg-take-row i{width:6px;height:11px;background:none;border:solid var(--cw-blue);border-width:0 1.8px 1.8px 0;border-radius:0;transform:rotate(45deg);margin:0 4px 2px}
.vg .vg-versions main{max-width:1280px;width:100%;margin:auto;height:100%}
.vg .vg-take-players{display:flex;gap:10px;min-height:120px;flex:1}
.vg .vg-take-players figure{display:flex;flex:1;min-width:0;position:relative;background:#0e0f12;border-radius:15px;overflow:hidden;margin:0}
.vg .vg-take-players video{display:block;width:100%;height:100%;object-fit:contain;border-radius:0;background:#0e0f12}
.vg .vg-take-players figcaption{position:absolute;top:10px;left:10px;display:flex;align-items:center;gap:6px;border-radius:7px;padding:4px 9px;background:#0e101bd1;color:white;font-size:12px;pointer-events:none}
.vg .vg-take-players figcaption b{padding:0;height:auto;background:none;color:#fff}
.vg .vg-version-info{display:flex;flex-direction:column;gap:5px;overflow:auto;min-height:34px;max-height:28%;padding:2px;overscroll-behavior:contain}
.vg .vg-version-info>div,.vg .vg-versions footer{display:flex;align-items:center;gap:9px;font-weight:550;overflow-wrap:anywhere}
.vg .vg-version-info small{margin-left:auto;flex:none}
.vg .vg-version-info p{font-size:12px;line-height:1.55;color:var(--cw-muted);margin:1px 0 4px;overflow-wrap:anywhere;user-select:text}
.vg .vg-version-info select{color:var(--cw-blue);border:1px solid var(--cw-edge);height:25px;flex:none}
.vg .vg-versions main footer{border-top:1px solid var(--cw-edge);padding-top:12px;gap:7px}
.vg .vg-versions main footer small{margin-right:auto}
.vg .vg-versions main footer button{height:32px;padding:0 12px;font-size:12px}
.vg .vg-versions main footer button:not(.vg-primary){background:var(--cw-surface);border:1px solid var(--cw-edge)}
@container(max-width:820px){
 .vg .vg-wall.vg-versions{grid-template-columns:225px minmax(0,1fr);padding-inline:12px;gap:14px}
 .vg .vg-versions aside{padding-right:10px}
 .vg .vg-versions main footer small{display:none}
 .vg .vg-versions header strong{font-size:14px}
 .vg .vg-versions main header button{padding-inline:7px}
}
@container(max-width:680px){
 .vg .vg-wall.vg-versions{display:flex;flex-direction:column;padding:57px 12px 12px;overflow:auto;gap:10px}
 .vg .vg-versions aside{flex:none;border:0;padding:0;gap:7px}
 .vg .vg-versions aside header{display:none}
 .vg .vg-versions nav{max-height:159px;padding:0}
 .vg .vg-versions main{height:auto;min-height:300px;flex:1;gap:7px}
 .vg .vg-versions main footer{flex-wrap:wrap;padding-top:6px}
 .vg .vg-mode button{padding-inline:9px;gap:4px}
}
@container(max-width:420px){
 .vg .vg-mode button{padding-inline:8px}
 .vg .vg-mode button>svg,.vg .vg-versions main header button svg,.vg .vg-versions main header em{display:none}
 .vg .vg-versions main footer button{padding-inline:6px}
 .vg .vg-versions main:has(figure+figure){min-height:425px}
 .vg .vg-versions .vg-take-players:has(figure+figure){flex-direction:column}
}
@container(max-width:490px){.vg .vg-drawer.vg-voice{padding:10px}}

/* One project, two workspaces. Reserve a second row only for working tools. */
.vg .vg-mode .vg-step{display:none}
.vg .vg-engine span,.vg .vg-video-params span{font-size:12px;line-height:16px;color:var(--cw-muted);text-align:left}
.vg .vg-video-params{row-gap:3px}
.vg .vg-engine span{padding-inline:2px}
.vg .vg-engine select{min-width:0}
.vg .vg-generate button{padding-inline:4px;gap:3px;white-space:nowrap}
.vg .vg-generate .vg-primary{min-width:76px}
.vg .vg-generate select{width:58px}
.vg .vg-generate button:not(.vg-primary){background:var(--soft);color:var(--cw-ink)}
.vg .vg-intro p{max-width:380px;line-height:1.65;text-wrap:balance}
.vg .vg-starts [data-start=video]{border-color:color-mix(in srgb,var(--cw-blue) 45%,var(--cw-line));background:color-mix(in srgb,var(--cw-blue) 6%,var(--cw-surface))}
@container(max-width:700px){
 .vg .vg-mode .vg-step{display:inline-flex;padding:0;width:31px;background:var(--cw-hover);color:var(--cw-ink)}
 .vg .vg-mode .vg-step svg{display:block}
 .vg .vg-intro p{font-size:12px;max-width:284px;margin-bottom:18px}
 .vg .vg-starts button{gap:6px}
 .vg .vg-starts small{display:block;line-height:1.45;white-space:normal;text-align:left;font-size:11px}
 .vg .vg-starts i{height:27px}
}
@container(max-width:390px){
 .vg .vg-intro{padding:60px 10px 64px}
 .vg .vg-intro strong{font-size:17px}
 .vg .vg-intro p{max-width:224px}
 .vg .vg-starts button{width:clamp(100px,36cqw,142px);height:119px;padding:12px 10px;justify-content:flex-start}
 .vg .vg-starts b{font-size:14px}
 .vg .vg-mode{white-space:nowrap}
}
@container(max-height:520px){
 .vg .vg-starts button{height:98px;padding:7px 10px;gap:4px}
 .vg .vg-starts i{height:24px}
}
.dsh-canvas-overlay .cw-tools:not(.is-split){flex-wrap:nowrap}
.dsh-canvas-overlay .cw-tools:not(.is-split):before{display:none}
.dsh-canvas-overlay .cw-tools.is-split{flex-wrap:wrap;padding:5px 7px;gap:2px;align-content:center}
.cw-tools.is-split:before{content:"";order:1;flex:0 0 100%;height:0}
.cw-tools .cw-primary-controls{display:contents}
.cw-tools.is-split .cw-primary-controls{display:flex;flex:1 0 0;align-items:center;min-width:0;gap:2px}
.cw-tools.is-split .cw-adobe{order:2;margin-right:auto}
.cw-tools.is-split>.cw-action:is(.cw-assets,.cw-tasks,.cw-arrange,.cw-export){order:3}
.dsh-canvas-overlay .cw-tools .cw-export:disabled{color:var(--cw-muted);background:var(--cw-hover);opacity:.7}
.dsh-canvas-overlay .cw-tools .cw-project{border-radius:9px}
.dsh-canvas-overlay .cw-tools button{min-height:32px}
.dsh-canvas-overlay .cw-tools .cw-sync{min-width:26px;font-size:12px}
.dsh-canvas-overlay .cw-tools .cw-sync:is(.is-error,.is-dirty) span{display:inline}
.cw-tools .cw-sync.is-error{color:light-dark(#af2435,#ffabab)}
.cw-tools .cw-guide{color:var(--cw-muted)}
.cw-tools .cw-guide:hover{background:var(--cw-selected);color:var(--cw-blue)}
.cw-tools .cw-project .dsh-canvas-title{overflow:hidden;text-overflow:ellipsis}
.dsh-canvas-overlay .cw-image-rail button{font-size:12px;gap:5px}
.cw-tools .cw-action,.cw-tools .cw-modes button{font-size:13px}
@container(min-width:488px){
 .dsh-canvas-overlay .cw-tools.is-start .cw-action span,.dsh-canvas-overlay .cw-tools.is-split .cw-action span{display:inline}
}
@container(max-width:940px){
 .dsh-canvas-overlay .cw-tools .cw-action{font-size:12px;padding-inline:6px}
 .dsh-canvas-overlay .cw-tools .cw-guide span{display:none}
}
@container(max-width:487px){
 .dsh-canvas-overlay .cw-tools .cw-project{max-width:34%;gap:3px}
 .dsh-canvas-overlay .cw-tools .cw-action{width:31px;min-width:30px;padding:0}
 .dsh-canvas-overlay .cw-tools .cw-export{width:auto;min-width:50px;gap:3px}
 .dsh-canvas-overlay .cw-tools .cw-export span{display:inline}
 .dsh-canvas-overlay .cw-tools .cw-sync{min-width:18px}
 .dsh-canvas-overlay .cw-tools .cw-sync.is-dirty span{display:none}
 .dsh-canvas-overlay .cw-tools .cw-sync.is-error{font-size:10px;gap:2px}
 .dsh-canvas-overlay .cw-tools .cw-project .cw-logo{display:none}
 .dsh-canvas-overlay .cw-image-rail button{font-size:11px}
}
@container(max-width:375px){
 .dsh-canvas-overlay .cw-tools .cw-action{min-width:28px;width:28px}
 .dsh-canvas-overlay .cw-tools .cw-export{min-width:54px}
 .cw-tools .cw-modes button{font-size:12px;padding-inline:6px}
}
.cw-begin{overflow-y:auto;overscroll-behavior:contain;text-align:center;isolation:isolate;
 background-size:100% 100%,20px 20px;background-image:radial-gradient(ellipse at center,var(--cw-bg) 0%,transparent 72%),radial-gradient(color-mix(in srgb,var(--cw-muted) 19%,transparent) .85px,transparent 1px)}
.cw-begin.is-dragging{box-shadow:inset 0 0 0 3px var(--cw-blue);background:var(--cw-selected)}
.cw-begin.is-dragging>*{pointer-events:none}
.cw-intro{flex:none;display:flex;align-items:center;flex-direction:column;max-width:100%;padding-block:10px}
.cw-artwork{width:180px;max-width:65%;margin-bottom:19px;filter:drop-shadow(0 7px 8px #1f3f8016)}
.cw-begin h2{font-size:24px;line-height:1.45;margin:0 0 8px;letter-spacing:.015em}
.cw-begin p{font-size:14px;line-height:1.65;margin:0 0 22px;text-wrap:balance}
.cw-begin .cw-start{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.cw-begin .cw-start button{height:42px;border-radius:10px;font-size:14px;font-weight:550;justify-content:center;box-shadow:0 2px 4px #25367308}
.cw-begin .cw-start button.cw-primary{background:#3857db;box-shadow:0 4px 12px #3052cd21}
.cw-begin .cw-start button.cw-primary:hover{background:#2e48b6}
.cw-intro-caption{margin-top:14px;color:var(--cw-muted);line-height:1.6;font-size:12px}
.cw-intro .cw-recent{width:min(100%,408px);margin-top:32px}
.cw-intro .cw-recent h3{font-size:13px}
.cw-intro .cw-recent button{min-height:46px;padding:10px 12px;font-size:13px}
.cw-intro .cw-recent small{font-size:12px;color:var(--cw-muted)}
@container(max-width:430px){
 .cw-begin .cw-start{display:grid;grid-template-columns:1fr 1fr;gap:9px;width:min(100%,282px)}
 .cw-begin .cw-start .cw-primary:first-child:nth-last-child(3){grid-column:1/-1}
 .cw-begin .cw-start button{padding-inline:8px}
 .cw-begin h2{font-size:21px}.cw-begin p{font-size:13px}
 .cw-artwork{width:148px}
}
@container(max-height:570px){
 .cw-artwork{width:117px;margin-bottom:10px}.cw-intro .cw-recent{margin-top:18px}
 .cw-begin p{margin-bottom:14px}
}
.dsh-canvas-overlay dialog.cw-work-dialog{position:fixed;inset:0;margin:auto;transform:none;box-sizing:border-box;
 width:min(515px,calc(100vw - 26px));height:fit-content;max-height:calc(100dvh - 36px);overflow:auto;overscroll-behavior:contain;
 padding:22px;gap:14px;background:var(--cw-surface);color:var(--cw-ink);border:1px solid var(--cw-line);
 border-radius:18px;box-shadow:0 20px 70px #0c193e2a;font:13px/1.55 "PingFang SC","Microsoft YaHei",sans-serif;text-align:left}
.cw-work-dialog::backdrop{background:#0d193b42;backdrop-filter:blur(2px)}
.cw-work-dialog:not([open]){display:none}
.cw-work-dialog button:enabled{cursor:pointer}
.cw-work-dialog :is(.cw-file-line,.cw-save-path){display:flex;align-items:center;gap:8px;max-width:100%;font-size:12px;line-height:1.6;background:var(--cw-soft);padding:10px 12px;color:var(--cw-muted);border-radius:10px}
.cw-work-dialog .cw-file-line{background:var(--cw-selected);color:var(--cw-blue)}
.cw-file-line span,.cw-save-path span,.cw-save-path strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.cw-file-line span{flex:1}
.cw-file-line strong,.cw-save-path strong{font-weight:550;flex:none;max-width:60%}
.cw-name-field{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600}
.cw-work-dialog .cw-name-field input{box-sizing:border-box;width:100%;padding:10px 12px;font-size:14px;min-height:42px;background:var(--cw-bg);color:var(--cw-ink)}
.cw-work-dialog .cw-name-field input:focus{border-color:var(--cw-blue);outline:3px solid var(--cw-selected)}
.cw-work-dialog .cw-name-field input[aria-invalid=true]{border-color:light-dark(#c03a43,#ff9393)}
.cw-work-dialog .cw-archive-path{background:var(--cw-soft);color:var(--cw-muted);border-radius:10px;overflow-wrap:anywhere;padding:12px;font-size:12px}
.cw-work-dialog .cw-archive-path strong{display:block;color:var(--cw-ink);font-size:14px;margin-bottom:5px}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-actions .cw-archive-button{color:#fff;background:#b2293d;border-color:transparent}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-actions .cw-archive-button:hover{background:#962034}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:9px}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-actions button{min-height:36px;font-size:13px;padding:0 13px}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-card-actions button{min-height:34px;color:var(--cw-muted)}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-card-actions button:hover{background:var(--cw-selected);color:var(--cw-blue)}
.dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-card-actions button.dsh-canvas-project-card-delete:hover{background:#cc445115;color:light-dark(#af2535,#ff9999)}
.cw-guide header,.cw-guide li,.cw-guide button,.cw-guide nav,.cw-guide i{display:flex;align-items:center;gap:8px}
.cw-guide h2{margin:0 auto 0 0;font-size:18px;font-weight:650}
.cw-guide button{border:0;border-radius:8px;background:transparent;color:var(--cw-muted);font:inherit;font-weight:550;padding:7px 9px;justify-content:center;min-height:34px}
.cw-guide button:hover{background:var(--cw-hover)}
.cw-guide nav{padding:4px;background:var(--cw-soft);border-radius:11px;gap:3px;margin:16px 0 6px}
.cw-guide nav button{flex:1;padding-inline:4px}
.cw-guide button[aria-pressed=true]{color:var(--cw-blue);background:var(--cw-surface);box-shadow:0 1px 5px #10225e14}
.cw-guide ol{padding:0;margin:0}
.cw-guide li{padding:15px 0;gap:12px}
.cw-guide li+li{border-top:1px solid var(--cw-line)}
.cw-guide li:last-child{padding-bottom:2px}
.cw-guide li div{flex:1}
.cw-guide li i{align-self:flex-start;justify-content:center;background:var(--cw-selected);color:var(--cw-blue);width:36px;height:36px;border-radius:11px}
.cw-guide strong{font-size:14px;font-weight:620}
.cw-guide p{color:var(--cw-muted);font-size:13px;line-height:1.6;margin:3px 0 0}
.cw-guide li button{color:var(--cw-blue);gap:3px;background:var(--cw-selected)}
.cw-guide li button:hover{color:white;background:#3758d4}
@media(max-width:480px){
 .dsh-canvas-overlay dialog.cw-work-dialog{padding:16px}
 .cw-guide li{gap:8px}.cw-guide li i{display:none}.cw-guide li button{font-size:12px}
 .cw-guide nav button{font-size:12px}
 .dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-current{flex-wrap:wrap}
 .dsh-canvas-overlay .cw-work-dialog .dsh-canvas-project-card-open time{display:none}
}
      `
    ].join('\n');
