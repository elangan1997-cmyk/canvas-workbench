    // Windows 官方桌面用自绘标题栏(顶部一条 -webkit-app-region:drag 拖拽区,
    // 右上是系统最小化/关闭按钮)。画布工具栏若与它同行,点击会被拖拽区吞掉
    // (实测:换行到第二行的按钮就能点)。检测到 Windows 时整体下移避开。
    const IS_MAC_DESKTOP = /Mac/i.test(String(navigator.platform || navigator.userAgent)) &&
      (window.location.protocol === 'dsh-app:' || /Electron/i.test(navigator.userAgent));
    const IS_WINDOWS_UI = /Windows/i.test(String(navigator.userAgent || ''));
    // 实测高度优先:应用的 [data-windows-titlebar] 标记元素 → 继承的 CSS 变量 → 经验值。
    // 不直接依赖 CSS var(某些装配下不继承到 overlay,1.9.2 在 Win 实机未生效)。
    const measureWindowsTitlebar = () => {
      let height = 0;
      let source = 'none';
      try {
        const marked = document.querySelector('[data-windows-titlebar]');
        if (marked) {
          const rect = marked.getBoundingClientRect();
          if (rect && rect.height > 0 && rect.height < 120) { height = Math.ceil(rect.height); source = 'attr-rect'; }
        }
        if (!height) {
          const probe = document.querySelector('[data-windows-titlebar] *') || document.body;
          const value = getComputedStyle(probe).getPropertyValue('--dsh-windows-titlebar-height').trim();
          const parsed = parseFloat(value);
          if (Number.isFinite(parsed) && parsed > 0) { height = Math.ceil(parsed); source = 'css-var'; }
        }
      } catch (err) {}
      if (!height) { height = 40; source += '+fallback'; }
      return { height, source };
    };

    const workbenchPaths = {
      guide: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14M6 9h3m6 0h3M6 12h3m6 0h3',
      redo: 'M20 10l-5-5M20 10l-5 5M19 10H9a5 5 0 0 0 0 10h5',
      disconnect: 'M3 4h6v6H3zM15 14h6v6h-6zM9 7h3M13 14v2a1 1 0 0 0 1 1h1M21 3L3 21',
      layout: 'M2 4h7v6H2zM2 14h7v6H2zM15 9h7v6h-7zM9 7h3v10H9M12 12h3',
      day: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
      night: 'M20.5 14A9 9 0 1 1 10 3a8 8 0 0 0 10.5 11Z',
      keys: 'M3 5h18v14H3zM6 9h.2m3.6 0h.2m3.6 0h.2m3.6 0h.2M6 12h.2m3.6 0h.2m3.6 0h.2m3.6 0h.2M8 15h8',
      undo: 'M4 10l5-5M4 10l5 5M5 10h10a5 5 0 0 1 0 10h-4',
      spark: 'M10 3l2.5 7L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-3zM19 2v6m-3-3h6',
      graph: 'M3 4h6v6H3zM15 14h6v6h-6zM9 7h2a2 2 0 0 1 2 2v6a2 2 0 0 0 2 2',
      transfer: 'M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4',
      compare: 'M12 2v20M9 5H3v14h6m6 0h6V5h-6',
      import: 'M4 16v4h16v-4M12 15V3m-5 5 5-5 5 5',
      mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
      film: 'M3 5h18v14H3zM3 9h18M8 5l2 4M14 5l2 4M10 12l4 2-4 2z',
      play: 'M6 4l13 8-13 8z', pause: 'M8 5v14m8-14v14',
      trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
      chat: 'M20 4H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4l4 3v-3h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1ZM7 9h10M7 13h6',
      minus: 'M5 12h14',
      editType: 'M4 8V4h16v4M12 4v16M8 20h8',
      stack: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
      left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M6 15l6-6 6 6',
      save: 'M4 3h12l5 5v13H3V3zM7 3v6h9V3M7 21v-8h10v8',
      settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
      tag: 'M3 3h9l9 9-9 9-9-9zM8 8h.5', fit: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M7 8h10v8H7z',
      zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6M7 10h6M10 7v6',
      tools: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
      board: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM3 9h18M10 9v12',
      down: 'm6 9 6 6 6-6', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18',
      assets: 'M3 4h18v16H3zM3 17l5-5 4 4 5-6 4 5M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
      tasks: 'M10 6h11M10 12h11M10 18h11M2 5l2 2 3-4M2 11l2 2 3-4M2 17l2 2 3-4',
      arrange: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
      export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
      more: 'M5 12h.1M12 12h.1M19 12h.1',
      expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
      shrink: 'M10 4v6H4M20 10h-6V4M14 20v-6h6M4 14h6v6',
      folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11H3zM3 10h18',
      search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5',
      refresh: 'M20 9a8 8 0 1 0-.5 7M20 4v6h-6'
    };
    function benchIcon(kind, size = 17) {
      return React.createElement('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: kind === 'more' ? 3.6 : 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        React.createElement('path', { d: workbenchPaths[kind] }));
    }
    // Keep navigation in reading order without changing the scene's stacking order.
    function imagesInReadingOrder(elements) {
      const images = elements.filter(el => el.type === 'image' && !el.isDeleted && el.fileId &&
        !el.customData?.dshPlaceholder && el.customData?.dshChatGenState !== 'processing')
        .sort((a, b) => a.y - b.y);
      const rows = [];
      let row;
      for (const image of images) {
        if (!row || image.y - row[0].y > Math.max(2, row[0].height * .35)) {
          row = [];
          rows.push(row);
        }
        row.push(image);
      }
      return rows.flatMap(items => items.sort((a, b) => a.x - b.x));
    }

    // The 198px history group and 42px help button sit inside the frame.
    // Allocate the remaining width continuously. At the narrowest sizes the
    // strip moves one row up, retaining the same controls and thumbnail count.
    function stripCapacity(width) {
      return Math.max(3, Math.min(10, Math.floor((width - 472) / 36)));
    }

    // The strip subscribes to scene changes independently. Pan/zoom and drag frames
    // never travel through React state, and only the visible thumbnails are decoded.
    function ImageStrip({ bridge, snapshot, token, post, hidden, panelWidth }) {
      const E = React.createElement;
      const [items, setItems] = React.useState([]);
      const [ids, setIds] = React.useState([]);
      const [collapsed, setCollapsed] = React.useState(false);
      const [cursor, setCursor] = React.useState('');
      const strip = React.useRef(null);
      React.useLayoutEffect(() => {
        const select = (next) => {
          setIds(old => old.length === next.length && old.every((v, i) => next[i] === v) ? old : next);
          if (next.length) setCursor(old => next.includes(old) ? old : next[next.length - 1]);
        };
        const update = (scene) => {
          const files = scene?.files || {};
          const next = imagesInReadingOrder(scene?.elements || [])
            .map(el => ({ id: el.id, name: el.customData?.dshFileName || '图片', url: files[el.fileId]?.dataURL || '' }));
          setItems(old => next.length === old.length && next.every((v, i) =>
            v.id === old[i].id && v.name === old[i].name && v.url === old[i].url) ? old : next);
          select(next.filter(v => scene?.appState?.selectedElementIds?.[v.id]).map(v => v.id));
        };
        bridge.current = { update, select };
        update(snapshot.current);
        return () => { bridge.current = null; };
      }, [bridge, snapshot]);
      if (hidden || !items.length) return null;
      const count = items.length;
      const index = items.findIndex(v => v.id === cursor);
      const capacity = panelWidth < 300 ? 2 : stripCapacity(panelWidth);
      const start = Math.max(0, Math.min(index - Math.floor(capacity / 2), count - capacity));
      const focus = (i, event, fit = false) => {
        const item = items[(i + count) % count];
        setCursor(item.id);
        post({ type: 'focus-image', id: item.id, token: token.current, fit,
          additive: !!(event?.shiftKey || event?.metaKey || event?.ctrlKey) });
      };
      const step = (delta, event) => focus(index < 0 ? (delta < 0 ? count - 1 : 0) : index + delta, event);
      const control = (icon, text, onClick, extra) => E('button', { type: 'button', title: text, 'aria-label': text, onClick, ...extra }, benchIcon(icon, 16));
      return E('nav', { className: 'cw-strip' + (collapsed ? ' is-folded' : ''), ref: strip, 'aria-label': '图片导航',
        onKeyDown: e => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault(); e.stopPropagation();
          strip.current.focus({ preventScroll: true });
          step(e.key === 'ArrowLeft' ? -1 : 1, e);
        }, tabIndex: -1 },
        collapsed ? E('button', { title: '展开图片导航', 'aria-label': '展开图片导航', onClick: () => setCollapsed(false) },
          benchIcon('assets'), count, benchIcon('up', 13)) : E(React.Fragment, null,
          count > 1 && control('left', '上一张图片', e => step(-1, e)),
          items.slice(start, start + capacity).map((item, i) => E('button', {
            type: 'button', className: 'cw-thumb', key: item.id, 'aria-pressed': ids.includes(item.id),
            'aria-label': '定位第 ' + (start + i + 1) + ' 张图片 ' + item.name,
            title: item.name + ' · 单击定位，双击放大，按住 Shift 多选',
            onClick: e => { if (e.detail < 2) focus(start + i, e); },
            onDoubleClick: () => focus(start + i, null, true)
          }, item.url ? E('img', { src: item.url, alt: '', draggable: false, decoding: 'async' }) : benchIcon('assets'))),
          count > 1 && control('right', '下一张图片', e => step(1, e)),
          E('span', { className: 'cw-count', 'aria-live': 'polite' }, ids.length > 1 ? '已选 ' + ids.length : (index >= 0 ? (index + 1) + ' / ' + count : count + ' 张')),
          control('fit', '适应全部内容', () => post({ type: 'fit-artboard', token: token.current })),
          control('down', '收起图片导航', () => setCollapsed(true))
        ));
    }

    function MaterialViewer({ item, items, dir, onChange, onClose, onInsert, compare }) {
      const E = React.createElement;
      const [reference, setReference] = React.useState(compare ? items[0] : null);
      const [zoom, setZoom] = React.useState(false);
      const dialog = React.useRef(null);
      const keyOf = image => image.id || image.name;
      const index = items.findIndex(v => keyOf(v) === keyOf(item));
      const move = delta => {
        if (items.length < 2) return;
        let i = (index + delta + items.length) % items.length;
        if (reference && keyOf(items[i]) === keyOf(reference)) i = (i + delta + items.length) % items.length;
        onChange(items[i]);
        setZoom(false);
      };
      React.useLayoutEffect(() => {
        const origin = document.activeElement;
        dialog.current.focus({ preventScroll: true });
        return () => { if (origin?.isConnected) origin.focus({ preventScroll: true }); };
      }, []);
      const button = (name, icon, action, className, text) => E('button', {
        title: name, 'aria-label': name, onClick: action, className, type: 'button'
      }, benchIcon(icon, 17), text);
      const photo = (image, pinned) => E('figure', { className: 'cw-view-photo' + (zoom ? ' is-large' : ''), key: keyOf(image),
        onDoubleClick: () => setZoom(v => !v), title: '双击切换原始尺寸' },
        E('img', { src: compare ? image.url : '/dsh-canvas/image?path=' + encodeURIComponent(dir + '/' + image.name), alt: image.name, draggable: false }),
        reference && E('figcaption', null, (pinned ? '参考 · ' : '') + image.name));
      return E('div', { className: 'dsh-materials-preview'+(compare?' cw-compare':''), role: 'dialog', 'aria-modal': !compare, 'aria-label': compare ? '画布图片对比' : '素材预览',
        ref: dialog, tabIndex: -1, onClick: onClose, onKeyDown: event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault(); event.stopPropagation(); move(event.key === 'ArrowLeft' ? -1 : 1);
          }
          if (!compare && event.key === 'Tab') {
            const list = dialog.current.querySelectorAll('button');
            const i = Array.from(list).indexOf(document.activeElement);
            event.preventDefault();
            list[(i + (event.shiftKey ? -1 : 1) + list.length) % list.length]?.focus();
          }
        } },
        E('div', { className: 'dsh-materials-preview-card', onClick: e => e.stopPropagation() },
          E('header', { className: 'cw-view-head' },
            E('strong', { title: item.name }, item.name),
            button(zoom ? '适应窗口' : '原始尺寸', zoom ? 'fit' : 'zoom', () => setZoom(v => !v)),
            button('关闭预览', 'close', onClose)),
          E('div', { className: 'cw-view-stage' }, reference && photo(reference, true), photo(item, false)),
          E('div', { className: 'dsh-materials-preview-bar' },
            items.length > (reference ? 2 : 1) && button('上一张素材', 'left', () => move(-1)),
            E('span', { 'aria-live': 'polite' }, (index + 1) + ' / ' + items.length),
            items.length > (reference ? 2 : 1) && button('下一张素材', 'right', () => move(1)),
            !compare && E('span', { className: 'dsh-materials-preview-info' },
              (item.width && item.height ? item.width + ' × ' + item.height + ' · ' : '') + Math.max(1, Math.round(item.size / 1024)) + ' KB'),
            E('span', { className: 'cw-spacer' }),
            items.length > 1 && E('button', { 'aria-pressed': !!reference, title: reference ? '结束对比' : '固定当前图片，与其他图片对比',
              onClick: () => {
                if (reference) setReference(null);
                else { setReference(item); move(1); }
              } }, reference ? '结束对比' : '对比'),
            onInsert && button('加入画布', 'plus', () => onInsert(item), 'cw-primary', '加入画布'))));
    }

    function CanvasOverlay() {
      const [on, setOn] = React.useState(getMode());
      const [automationOpen, setAutomationOpen] = React.useState(false);
      const [automationActive, setAutomationActive] = React.useState(0);
      const liveControl=React.useRef(null),graphControl=React.useRef(null);
      const [controlProgress,setControlProgress]=React.useState(null);
      const automationCommandsRef = React.useRef(new Map());
      const liveBatch = React.useRef(null);
      const selectionSeq = React.useRef(0);
      const [batchSelection, setBatchSelection] = React.useState([]);
      const [exportCount, setExportCount] = React.useState(0);
      const [guideOpen, setGuideOpen] = React.useState(false);
      const stagedDesign = React.useRef(null);
      const [batchStatus, setBatchStatus] = React.useState(null);
      const [batchHidden, setBatchHidden] = React.useState('');
      const [initialOperation, setInitialOperation] = React.useState('');
      const syncSelection = ids => {
        setBatchSelection(prev => ids.length === prev.length && ids.every((id, i) => id === prev[i]) ? prev : ids);
      };
      const minimumChatWidth = 520;
      const clampPanelWidth = React.useCallback((value) => {
        const viewport = Math.max(720, window.innerWidth || 0);
        const maxByChat = Math.max(320, viewport - minimumChatWidth);
        return Math.max(320, Math.min(Math.round(value), Math.round(viewport * 0.75), maxByChat));
      }, []);
      const [width, setWidth] = React.useState(() => {
        let saved = 0;
        try { saved = Number(window.localStorage.getItem(PANEL_WIDTH_KEY) || 0); } catch (err) {}
        return clampPanelWidth(saved > 0 ? saved : window.innerWidth * 0.5);
      });
      const [expanded, setExpanded] = React.useState(false);
      const [videoMode, setVideoMode] = React.useState(false);
      const [transfer, setTransfer] = React.useState(null);
      const [comparing, setComparing] = React.useState(null);
      const imagePicker = React.useRef(null), pickerToken = React.useRef(null);
      const transferLock = React.useRef(false);
      const [sendingImages,setSendingImages] = React.useState(false);
      // Keep both canvases and the dock in sync without changing DSH itself.
      const manualTheme = React.useRef(null);
      const [videoDim, setVideoDim] = React.useState(() => {
        try {
          const prior = localStorage.getItem('dsh.video.dark');
          if (prior && localStorage.getItem('dsh-canvas-bg-follow-system') !== '1') manualTheme.current = prior !== 'no';
        } catch {}
        return manualTheme.current ?? document.body.hasAttribute('data-ds-dark-theme');
      });
      const toggleVideoDim = () => {
        manualTheme.current = !videoDim;
        bgFollowSystemRef.current = false;
        setCanvasBgFollowSystem(false);
        setVideoDim(!videoDim);
        try {
          localStorage.setItem('dsh.video.dark', videoDim ? 'no' : 'yes');
          localStorage.setItem('dsh-canvas-bg-follow-system','0');
        } catch {}
        pushDshTheme();
      };
      const [videoTarget, setVideoTarget] = React.useState(null);
      const [videoOpened, setVideoOpened] = React.useState(false);
      const videoBridge = React.useRef(null);
      const [chatMode, setChatMode] = React.useState('compose');
      const [savePhase, setSavePhase] = React.useState('');
      const [projectSearch, setProjectSearch] = React.useState('');
      const [sceneBusy, setSceneBusy] = React.useState(false);
      const [status, setStatus] = React.useState('loading');
      const [feedback, setFeedback] = React.useState('');
      const [removal,setRemoval] = React.useState(null);
      const [importProgress,setImportProgress] = React.useState(null);
      const [removeProgress, setRemoveProgress] = React.useState(null);
      const [projectInfo, setProjectInfo] = React.useState({ cwd: activeChatCwd, sessionId: activeChatSessionId, project: chosenProject(activeChatCwd, activeChatSessionId) });
      activeCanvasProjectPath = String(projectInfo.project || '');
      React.useEffect(() => {
        activeCanvasProjectPath = String(projectInfo.project || '');
        activeChatContextRevision += 1;
        window.dispatchEvent(new CustomEvent('dsh-canvas:project-context', {
          detail: { cwd: activeChatCwd, sessionId: activeChatSessionId, project: activeCanvasProjectPath }
        }));
      }, [projectInfo.project]);
      // 聊天生图状态轮询:宿主是生成起止与产出路径的唯一权威来源。
      // 自动上画布开启时:active 增长 → 在画布里创建与「编辑图片」同款的
      // 按请求比例预留位置的生成卡片;完成路径
      // → 原位替换为真实图片;active 归零后的孤儿占位 → 标记失败。
      // 没有占位可替换时(占位被用户删掉)回退到普通自动加入。
      const chatPendingRef = React.useRef([]);
      const chatHandledRef = React.useRef(new Set());
      const chatProjectAskedRef = React.useRef({ sessionId: '', asked: false });
      const openProjectListRefHolder = React.useRef(null);
      // 判重用文件指纹:失败返回 ''(视为无法确认,不拦截,宁可多上不漏图)。
      const fileDigestOf = (p) => fetch('/dsh-canvas/file-digest?path=' + encodeURIComponent(p), { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => (d && d.ok && d.md5) ? String(d.md5) : '')
        .catch(() => '');
      React.useEffect(() => {
        if (!on) { chatPendingRef.current = []; return; }
        let stopped = false;
        const tokenOf = () => Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
        const slotIdFor = (s) => 'e_chat_pending_' + s.batchId + '_' + s.index;
        const slotState = new Map();
        const tick = async () => {
          if (tick.active || switchingProject.current) return;
          tick.active = true;
          const scope = projectRef.current;
          const scene = canvasLoadToken.current;
          try {
            const query = new URLSearchParams({ sessionId: scope.sessionId || '', project: scope.project || '' });
            const res = await fetch('/dsh-canvas/generation-status?' + query, { headers: { accept: 'application/json' } });
            if (!res.ok) return;
            const data = await res.json();
            if (stopped || scene !== canvasLoadToken.current || scope.sessionId !== projectRef.current.sessionId) return;
            const active = Number(data.active) || 0;
            const pending = chatPendingRef.current;
            const chatCtx = projectRef.current || {};
            const unbound = !chatCtx.project;
            const dismissedThisSession = chatProjectAskedRef.current.sessionId === chatCtx.sessionId && chatProjectAskedRef.current.dismissed;
            const unprocessed = Array.isArray(data.completed)
              ? data.completed.filter((item) => item && item.path && !chatHandledRef.current.has(String(item.path))).length
              : 0;
            // 未绑定画布项目:在聊天输入区(设计模式开关旁)显示询问横幅,不弹画布模态框
            // (模态会盖住画布阻断交互)。横幅期间占位与自动上画暂缓,绑定后自动补上;
            // 点「本次手动加入」后,本会话的完成路径标记为已处理,回纯手动模式。
            const askShow = canvasAutoAddEnabled() && unbound && !dismissedThisSession && (active > 0 || unprocessed > 0);
            const askState = JSON.stringify({ show: askShow, active });
            if (window.__dshCanvasGenAskState !== askState) {
              window.__dshCanvasGenAskState = askState;
              window.dispatchEvent(new CustomEvent('dsh-canvas:gen-state', { detail: { show: askShow, active } }));
            }
            if (canvasAutoAddEnabled() && unbound && !dismissedThisSession && (active > 0 || unprocessed > 0)) return;
            if (canvasAutoAddEnabled() && unbound && dismissedThisSession && Array.isArray(data.completed)) {
              for (const item of data.completed) {
                if (item && item.path) chatHandledRef.current.add(String(item.path));
              }
              // 手动模式下其他渠道队列同样作废——否则用户点了「本次手动加入」
              // 后再绑定项目,积压的队列会把整批图倒进画布,违背用户选择。
              if (otherChannelImageQueue.length) otherChannelImageQueue.splice(0, otherChannelImageQueue.length);
              return;
            }
            if (Array.isArray(data.completed) && canvasAutoAddEnabled()) {
              for (const item of data.completed) {
                if (!item || !item.path) continue;
                const path = String(item.path);
                // 宿主的完成记录是环形列表,每轮轮询都会重放:同一路径无论走
                // 占位原位替换还是兜底加入,只处理一次,否则会出现两张一样的图。
                if (chatHandledRef.current.has(path)) continue;
                chatHandledRef.current.add(path);
                // 整页重载后 chatHandledRef / autoAddDispatched 都会清零，而宿主的
                // 完成记录环形列表仍会重放近期路径：按画布已有元素兜底去重。
                // 注意物化副本会撞名改名（name-2.png）：元素指向 assets 缓存路径、
                // 文件名带 -N 后缀，与重放的归档原始路径/原始名都对不上——路径
                // 之外再按「剥掉末尾 -数字 后缀的归一化文件名」比对，两个维度
                // 任一命中即视为已在画布，阻断重放链路的重复加入。
                const dispatchName = String(imageName(path) || '').toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                // 主干同名只是「疑似重复」:重新生成的图(Z01-2.png)与已有(Z01.png)
                // 同主干但内容全新,只按名字跳过会漏图(实测误伤整轮重新生成)。
                // 路径相同 → 已在画布;主干相同时再按文件 md5 字节级确认——一致
                // (物化缓存副本)才跳过,不一致(重新生成)放行。md5 取不到时不拦。
                let alreadyOnCanvas = false;
                for (const item of (latestSnapshot.current || {}).elements || []) {
                  if (!item || item.type !== 'image' || item.isDeleted || !item.customData) continue;
                  const elPath = String(item.customData.dshSourcePath || '');
                  if (elPath === path) { alreadyOnCanvas = true; break; }
                  const elName = String(item.customData.dshFileName || '').toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                  if (dispatchName && elName === dispatchName) {
                    const digests = await Promise.all([fileDigestOf(path), elPath ? fileDigestOf(elPath) : Promise.resolve('')]);
                    if (stopped || scene !== canvasLoadToken.current) { chatHandledRef.current.delete(path); return; }
                    if (digests[0] && digests[0] === digests[1]) { alreadyOnCanvas = true; break; }
                  }
                }
                if (alreadyOnCanvas) continue;
                const name = imageName(path) || '聊天生成.png';
                // Separate concurrent requests can finish out of order.
                const slotIndex = item.batchId && Array.isArray(data.slots) ? pending.indexOf(slotIdFor(item)) : 0;
                const slotId = slotIndex >= 0 ? pending.splice(slotIndex, 1)[0] : null;
                if (slotId) {
                  post({ type: 'chat-gen-resolve', id: slotId, url: '/dsh-canvas/image?path=' + encodeURIComponent(path), path, name });
                } else {
                  dispatchGeneratedToCanvas(path);
                }
                clearFailedChatPlaceholders();
              }
              if (chatHandledRef.current.size > 500) {
                chatHandledRef.current = new Set([...chatHandledRef.current].slice(-500));
              }
            }
            // 其他渠道产出(agent 换工具/换通道重试成功的图):事件流登记的
            // 绝对路径按 mtime 新鲜度过滤后,走与 generation-status 完全相同
            // 的槽位/判重管线——失败后换渠道重试的图此前一张也上不了画布。
            if (canvasAutoAddEnabled() && otherChannelImageQueue.length) {
              const batch = otherChannelImageQueue.splice(0, otherChannelImageQueue.length);
              for (const entry of batch) {
                const path = String(entry.path || '');
                if (!path || chatHandledRef.current.has(path) || autoAddDispatched.has(path)) continue;
                chatHandledRef.current.add(path);
                // 文件必须真实存在,且 mtime 不早于本轮开始(留 2 秒文件系统
                // 容差):read_image 读旧图、回复里提旧路径都不自动上画布。
                let fresh = false;
                try {
                  const stat = await fetch('/dsh-canvas/image-status?path=' + encodeURIComponent(path), { cache: 'no-store' });
                  const data = await stat.json();
                  // startTime 缺失时以页面加载时间为基线:绝不让"无轮次时间戳"
                  // 的条目旁路新鲜度检查(历史回放无时间戳时会把全部旧图灌上画布)。
                  const baseline = entry.startTime || clientLoadedAt;
                  fresh = !!(data && data.ok && typeof data.mtime === 'number' && data.mtime >= baseline - 2000);
                } catch (err) {}
                if (!fresh) continue;
                const dispatchName = String(imageName(path) || '').toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                let alreadyOnCanvas = false;
                for (const item of (latestSnapshot.current || {}).elements || []) {
                  if (!item || item.type !== 'image' || item.isDeleted || !item.customData) continue;
                  const elPath = String(item.customData.dshSourcePath || '');
                  if (elPath === path) { alreadyOnCanvas = true; break; }
                  const elName = String(item.customData.dshFileName || '').toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                  if (dispatchName && elName === dispatchName) {
                    const digests = await Promise.all([fileDigestOf(path), elPath ? fileDigestOf(elPath) : Promise.resolve('')]);
                    if (digests[0] && digests[0] === digests[1]) { alreadyOnCanvas = true; break; }
                  }
                }
                if (alreadyOnCanvas) continue;
                const name = imageName(path) || '聊天生成.png';
                const slotId = pending.shift();
                if (slotId) {
                  post({ type: 'chat-gen-resolve', id: slotId, url: '/dsh-canvas/image?path=' + encodeURIComponent(path), path, name });
                } else {
                  dispatchGeneratedToCanvas(path);
                }
                clearFailedChatPlaceholders();
              }
            }
            if (canvasAutoAddEnabled()) {
              // Scope by batch, not a global FIFO. Keep in-flight placeholders through archive latency.
              for (const id of slotState.keys()) if (!pending.includes(id)) slotState.delete(id);
              const slots = Array.isArray(data.slots) ? data.slots : [];
              for (const slot of slots) {
                const id = slotIdFor(slot);
                if (!pending.includes(id)) {
                  post({ type: 'chat-gen-placeholder', id, ...slot });
                  pending.push(id);
                } else if (slotState.get(id) === true && !slot.queued) {
                  post({type: 'chat-gen-start', id, startedAt: slot.startedAt});
                }
                slotState.set(id, slot.queued);
              }
              while (!slots.length && pending.length < active) {
                const id = 'e_chat_pending_' + tokenOf();
                post({type: 'chat-gen-placeholder', id, imageSize: chatRatioSettings.snapshot().imageSize});
                pending.push(id);
              }
            }
            // 生成全部结束但仍有占位:完成环里还有未处理路径说明结果正在归档/在途,
            // 不能判死;只有确实没有任何在途结果时才留观 10 秒后标记失败
            // (外置盘归档 + v4 会话写入可能超过旧 4 秒窗口,曾把好占位误判成失败)。
            if (active === 0 && pending.length) {
              if (unprocessed > 0) {
                if (tick.settleTimer) { window.clearTimeout(tick.settleTimer); tick.settleTimer = null; }
              } else if (!tick.settleTimer) {
                tick.settleTimer = window.setTimeout(() => {
                  tick.settleTimer = null;
                  const rest = chatPendingRef.current;
                  if (rest.length && !stopped) {
                    chatPendingRef.current = [];
                    for (const id of rest) post({ type: 'chat-gen-fail', id, message: '生成已结束但没有等到结果——删除后重新生成即可' });
                  }
                }, 10000);
              }
            } else if (tick.settleTimer) {
              window.clearTimeout(tick.settleTimer);
              tick.settleTimer = null;
            }
          } catch (err) {} finally { tick.active = false; }
        };
        const cycle = async () => {
          await tick();
          if (!stopped) timer = window.setTimeout(cycle, chatPendingRef.current.length ? 750 : 1850);
        };
        let timer;
        cycle();
        return () => {
          stopped = true;
          window.clearTimeout(timer);
          chatPendingRef.current = [];
          if (tick.settleTimer) window.clearTimeout(tick.settleTimer);
        };
      }, [on, projectInfo.sessionId, projectInfo.project]);
      const [projectDialog, setProjectDialog] = React.useState(null);
      const [projectList, setProjectList] = React.useState({ loading: false, items: [], error: '' });
      const [moreMenuOpen, setMoreMenuOpen] = React.useState(false);
      const [updateInfo, setUpdateInfo] = React.useState(null);
      const [updating, setUpdating] = React.useState(false);
      const refreshUpdateInfo = (silent) => {
        fetch('/dsh-canvas/update-check', { cache: 'no-store' }).then((r) => r.json()).then((d) => {
          setUpdateInfo(d);
          if (!silent && !d?.ok && !d?.current) { setFeedback('⚠ 未能获取更新信息'); return; }
          if (!silent && d) {
            setFeedback(d.hasUpdate ? '发现新版本 ' + d.latest + '（更多菜单可一键更新）' : '✓ 已是最新版 ' + (d.current || ''));
          }
        }).catch(() => { if (!silent) setFeedback('⚠ 检查更新失败，请稍后重试'); });
      };
      React.useEffect(() => {
        let last = 0;
        try { last = Number(window.localStorage.getItem('dsh-canvas-update-checked-at') || 0); } catch (err) {}
        if (Date.now() - last < 24 * 60 * 60 * 1000) return undefined;
        try { window.localStorage.setItem('dsh-canvas-update-checked-at', String(Date.now())); } catch (err) {}
        const timer = window.setTimeout(() => refreshUpdateInfo(true), 6000);
        return () => window.clearTimeout(timer);
      }, []);
      // Adobe 桥接安装状态：默认按"已装"处理不显示安装按钮，打开「更多」菜单时查一次实际状态，
      // 缺菜单脚本 / CEP 面板才显示对应安装入口（装完按钮即消失，避免常驻三个一次性动作）。
      const [adobeInstall, setAdobeInstall] = React.useState({ scriptsInstalled: true, cepInstalled: true });
      const [imageSettings, setImageSettings] = React.useState(null);
      const [modelDialog, setModelDialog] = React.useState('');
      const [incomingSetup, setIncomingSetup] = React.useState(null);
      const [modelSetup, setModelSetup] = React.useState(null);
      const handledSetup = React.useRef('');
      const imageSettingsRequest = React.useRef(0);
      const closeModelSettings = () => {
        setModelSetup(null);
        imageSettingsRequest.current++;
        setImageSettings(null);
        setModelDialog('');
      };
      const openVideoSettings = () => { setMoreMenuOpen(false); setModelDialog('video'); };
      const openVoiceSettings = () => { setMoreMenuOpen(false); setModelDialog('voice'); };
      React.useEffect(() => {
        closeModelSettings();
        setIncomingSetup(item => item?.sessionId === projectInfo.sessionId ? item : null);
      }, [projectInfo.sessionId]);
      React.useEffect(() => {
        if (!on) { closeModelSettings(); return; }
        window.addEventListener('dsh-canvas:open-video-settings', openVideoSettings);
        window.addEventListener('dsh-canvas:open-voice-settings', openVoiceSettings);
        return () => {
          window.removeEventListener('dsh-canvas:open-video-settings', openVideoSettings);
          window.removeEventListener('dsh-canvas:open-voice-settings', openVoiceSettings);
        };
      }, [on]);
      const [toolchain, setToolchain] = React.useState(null);
      React.useEffect(() => {
        fetch('/dsh-canvas/toolchain-status').then((r) => r.json()).then((d) => { if (d && d.ok) setToolchain(d.status); }).catch(() => {});
      }, []);
      const [imageSettingsBusy, setImageSettingsBusy] = React.useState(false);
      const [autoAddOn, setAutoAddOnState] = React.useState(canvasAutoAddEnabled());
      const [textRebuild, setTextRebuild] = React.useState(null);
      const [layeredImage, setLayeredImage] = React.useState(null);
      const projectRef = React.useRef({ cwd: activeChatCwd, sessionId: activeChatSessionId, project: chosenProject(activeChatCwd, activeChatSessionId) });
      const projectSwitchToken = React.useRef(0);
      // 场景令牌：每次向 iframe 发 load 都换新值；iframe 回传的 changed 必须携带
      // 当前令牌，否则视为上一个场景的迟到消息丢弃。防止 600ms 防抖的 changed
      // 跨项目切换后触发，把 A 项目场景合并进 B 项目（会清空 files、误触
      // scheduleRemovedImages 把图片移入画布回收站）。
      const canvasLoadToken = React.useRef('');
      const newLoadToken = () => 'lt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const postSceneLoad = (snapshot) => {
        switchingProject.current = true;
        setImportProgress(null);
        setRemoval(null);
        setExportCount(0);
        if (!frameReady.current) return; // ready 会读取当前绑定，不能在 Excalidraw 初始化前还原。
        setSceneBusy(true);
        setStatus('ready');
        canvasLoadToken.current = newLoadToken();
        if (stagedDesign.current) {
          if (sameDesignTarget(stagedDesign.current.target,projectRef.current) && !stagedDesign.current.token)
            stagedDesign.current.token = canvasLoadToken.current;
          else stagedDesign.current = null;
        }
        photoshopWatch.current = null;
        setTextRebuild(null);
        if (removeProgressTimer.current) {
          clearInterval(removeProgressTimer.current);
          removeProgressTimer.current = null;
          setRemoveProgress(null);
        }
        committed.current = canvasSaveCursor(snapshot, canvasLoadToken.current);
        setSavePhase(committed.current.revision ? 'saved' : '');
        // 加载侧清扫(与落盘侧剥离同一原则,1.9.2「瞬时态绝不随快照复活」的补全):
        // 历史快照里存活的聊天生图「生成中/失败」占位卡是上一会话的瞬时态——
        // 用户删除失败卡后切换/重启,删除在保存竞赛中丢失会致其整批还魂。加载时
        // 直接滤除(存量文件因此自愈);完成态 complete 是真实图片,保留。
        let elements = snapshot && Array.isArray(snapshot.elements) ? snapshot.elements : null;
        if (elements) {
          const live = elements.filter((item) => {
            if (!item || item.type !== 'image') return true;
            const genState = item.customData && item.customData.dshChatGenState;
            return genState !== 'processing' && genState !== 'failed';
          });
          if (live.length !== elements.length) snapshot = { ...snapshot, elements: live };
        }
        post({ type: 'load', snapshot, deltaFiles:true, token: canvasLoadToken.current });
      };
      const switchingProject = React.useRef(false);
      // —— 素材库：独立于画布项目的自定义目录，支持最近访问与双向拖拽 ——
      const [materials, setMaterials] = React.useState(null);
      const [materialLibrary, setMaterialLibrary] = React.useState(() => {
        try {
          const saved = JSON.parse(window.localStorage.getItem(MATERIAL_LIBRARY_KEY) || '{}');
          return { current: typeof saved.current === 'string' ? saved.current : '', recent: Array.isArray(saved.recent) ? saved.recent.filter((path) => typeof path === 'string' && path).slice(0, 8) : [] };
        } catch (err) { return { current: '', recent: [] }; }
      });
      // —— 画布整理：排序方式与颜色标记范围（发给 iframe 的 arrange-images 消息） ——
      const [canvasArrangeOpen, setCanvasArrangeOpen] = React.useState(false);
      // 画布背景模式：跟随 DSH 主题（默认）或跟随系统外观；ref 同步给定时器闭包。
      const [canvasBgFollowSystem, setCanvasBgFollowSystem] = React.useState(() => {
        try { return window.localStorage.getItem('dsh-canvas-bg-follow-system') === '1'; } catch (error) { return false; }
      });
      const bgFollowSystemRef = React.useRef(canvasBgFollowSystem);
      const [canvasArrangeOrder, setCanvasArrangeOrder] = React.useState('name');
      const [canvasArrangeTag, setCanvasArrangeTag] = React.useState('');
      const [materialQuery, setMaterialQuery] = React.useState('');
      const [materialSelection, setMaterialSelection] = React.useState([]);
      const [materialSelectMode, setMaterialSelectMode] = React.useState(false);
      const [materialPreview, setMaterialPreview] = React.useState(null);
      const previewTimer = React.useRef(null);
      React.useEffect(() => () => clearTimeout(previewTimer.current), [materials?.dir, materialSelectMode, on]);
      const [materialDropActive, setMaterialDropActive] = React.useState(false);
      const [materialControlsOpen, setMaterialControlsOpen] = React.useState(false);
      // —— 素材整理：排序方式（本地记忆）+ 颜色标记与按色筛选 ——
      const [materialSort, setMaterialSort] = React.useState(() => {
        try { return JSON.parse(window.localStorage.getItem(MATERIAL_SORT_KEY) || 'null') || 'time'; } catch (err) { return 'time'; }
      });
      const [materialTagFilter, setMaterialTagFilter] = React.useState('');
      const [materialTags, setMaterialTags] = React.useState({});
      const [materialTagMenu, setMaterialTagMenu] = React.useState(null);
      const materialRead = React.useRef(0);
      const latestMaterialSave = React.useRef(null);
      const closeMaterials = () => {
        materialRead.current++;
        setMaterials(null);
        setMaterialPreview(null);
        setMaterialTagMenu(null);
        setMaterialDropActive(false);
      };
      const canvasMaterialDrag = React.useRef([]);
      const rememberMaterialDirectory = (dir) => {
        const path = String(dir || '').trim();
        if (!path) return;
        setMaterialLibrary((prev) => {
          const next = { current: path, recent: [path].concat((prev.recent || []).filter((item) => item !== path)).slice(0, 8) };
          try { window.localStorage.setItem(MATERIAL_LIBRARY_KEY, JSON.stringify(next)); } catch (err) {}
          return next;
        });
      };
      const loadMaterialDirectory = async (dir, options) => {
        const current = projectRef.current;
        const request = ++materialRead.current;
        const params = new URLSearchParams();
        if (dir) params.set('dir', dir);
        else if (current.cwd) params.set('cwd', current.cwd);
        if (!params.toString()) throw new Error('请先选择素材库文件夹');
        setMaterials(prev => prev && { ...prev, busy: true, error: '' });
        try {
          const r = await fetch('/dsh-canvas/materials?' + params.toString());
          const data = await r.json();
          if (!r.ok || !data.ok) throw new Error(data.error || '读取失败');
          if (materialRead.current !== request) return;
          rememberMaterialDirectory(data.dir);
          setMaterialTags({});
          setMaterialTagMenu(null);
          if (dir !== materials?.dir) { setMaterialTagFilter(''); setMaterialQuery(''); }
          setMaterialSelection([]);
          setMaterialPreview(null);
          setMaterials({ dir: data.dir, files: data.files || [], busy: false, error: '' });
          // 颜色标记按目录读取；读取失败不阻断列表，仅退化为无标记状态。
          try {
            const tr = await fetch('/dsh-canvas/materials/tags?dir=' + encodeURIComponent(data.dir));
            const td = await tr.json();
            if (request !== materialRead.current) return;
            setMaterialTags(tr.ok && td.ok && td.tags ? td.tags : {});
          } catch (err) { if (request !== materialRead.current) return; setMaterialTags({}); }
          if (!(options && options.silent)) setFeedback('✓ 已切换素材库：' + basename(data.dir));
          return data;
        } catch (err) {
          if (request === materialRead.current) setMaterials(prev => prev && { ...prev, busy: false, error: String(err.message || err) });
        }
      };
      const openMaterials = async () => {
        const current = projectRef.current;
        if (!materialLibrary.current && !current.cwd) { setFeedback('⚠ 请先选择素材库文件夹'); return; }
        setMaterialQuery('');
        setMaterialSelection([]);
        setMaterialSelectMode(false);
        setMaterialPreview(null);
        setMaterialControlsOpen(false);
        setMaterialTagFilter('');
        setMaterialTagMenu(null);
        setMaterials({ dir: '', files: [], busy: true, error: '' });
        try {
          await loadMaterialDirectory(materialLibrary.current, { silent: true });
        } catch (err) { setMaterials({ dir: '', files: [], busy: false, error: String(err.message || err) }); }
      };
      const refreshMaterials = async (dirOverride) => {
        const current = projectRef.current;
        const dir = typeof dirOverride === 'string' ? dirOverride : (materials && materials.dir) || materialLibrary.current;
        if (!dir && !current.cwd) return;
        try {
          await loadMaterialDirectory(dir, { silent: true });
        } catch (err) {}
      };
      const chooseMaterialDirectory = async () => {
        const request = materialRead.current;
        try {
          const r = await fetch('/dsh-canvas/materials/select', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          const data = await r.json();
          if (request !== materialRead.current) return;
          if (!r.ok || !data.ok) throw new Error(data.error || '选择失败');
          setMaterials((prev) => prev ? { ...prev, busy: true, error: '' } : prev);
          await loadMaterialDirectory(data.dir);
        } catch (err) {
          if (!/取消选择文件夹/.test(String(err.message || err))) setFeedback('⚠ 选择素材库失败：' + String(err.message || err));
        }
      };
      const openMaterialsFolder = async () => {
        const current = projectRef.current;
        try {
          const r = await fetch('/dsh-canvas/materials/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dir: materials && materials.dir, cwd: current.cwd }) });
          const data = await r.json();
          if (!r.ok || !data.ok) throw new Error(data.error || '打开失败');
          setFeedback('✓ 已打开素材目录');
        } catch (err) { setFeedback('⚠ 无法打开素材目录：' + String(err.message || err)); }
      };
      const saveMaterialItems = async (items, sourceLabel) => {
        const request = materialRead.current;
        const current = projectRef.current;
        const dir = (materials && materials.dir) || materialLibrary.current;
        if (!dir && !current.cwd) throw new Error('请先选择素材库文件夹');
        const valid = (Array.isArray(items) ? items : []).filter((item) => item && item.dataURL);
        if (!valid.length) throw new Error('没有可保存的图片数据');
        let saved = 0;
        for (const item of valid) {
          const r = await fetch('/dsh-canvas/materials/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dir, cwd: current.cwd, name: item.name, dataURL: item.dataURL }) });
          const data = await r.json();
          if (!r.ok || !data.ok) throw new Error(data.error || '保存失败');
          saved += 1;
        }
        setFeedback('✓ ' + (sourceLabel || '已存入当前素材库') + ' ' + saved + ' 项');
        if (materialRead.current !== request) return saved;
        if (materials) await refreshMaterials(dir);
        else await openMaterials();
        return saved;
      };
      latestMaterialSave.current = saveMaterialItems;
      const addSelectedToLibrary = async () => {
        const current = projectRef.current;
        if (!current.project) { setFeedback('⚠ 请先打开一个画布项目'); return; }
        setMaterials((prev) => prev ? { ...prev, busy: true, error: '' } : prev);
        try {
          const snapshot = await requestLiveSnapshot();
          if (!snapshot) throw new Error('画布暂不可用，请稍后重试');
          const appState = snapshot && snapshot.appState ? snapshot.appState : {};
          const selectedIds = appState.selectedElementIds || {};
          const selected = (snapshot.elements || []).filter((x) => x && x.type === 'image' && !x.isDeleted && selectedIds[x.id]);
          if (!selected.length) throw new Error('请先在画布中选中图片');
          const items = [];
          for (const el of selected) {
            const file = (snapshot.files || {})[el.fileId];
            if (!file || !file.dataURL) continue;
            items.push({ name: (el.customData && el.customData.dshFileName) || ('素材-' + Date.now() + '-' + items.length + '.png'), dataURL: file.dataURL });
          }
          await saveMaterialItems(items, '已把画布选中图片存入当前素材库');
        } catch (err) { setMaterials((prev) => prev ? { ...prev, busy: false, error: String(err.message || err) } : prev); }
      };
      const sendMaterialToCanvas = (item) => {
        if (!item) return;
        if (!projectRef.current.project) { setFeedback('请先打开画布项目'); return; }
        const path = materials.dir + '/' + item.name;
        pendingRef.current.push({ url: '/dsh-canvas/image?path=' + encodeURIComponent(path), path, name: item.name, managed: true });
        flushPending();
        closeMaterials();
      };
      const selectedMaterials = materials ? materials.files.filter((item) => materialSelection.includes(item.name)) : [];
      // 应用标记颜色过滤与排序：默认按修改时间倒序（服务端顺序），
      // 可切换按类型（同类型内仍按时间）、像素数、文件大小、文件名整理。
      const materialPixels = (item) => (item.width && item.height ? item.width * item.height : 0);
      const materialExt = (item) => ((/\.[a-z0-9]+$/i.exec(item.name) || [''])[0] || '').toLowerCase();
      const filteredMaterials = React.useMemo(() => materials ? materials.files
        .filter((item) => {
          const query = materialQuery.trim().toLocaleLowerCase();
          if (query && !item.name.toLocaleLowerCase().includes(query)) return false;
          if (materialTagFilter && (materialTags[item.name] || '') !== materialTagFilter) return false;
          return true;
        })
        .sort((materialSort === 'name'
          ? (a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true })
          : materialSort === 'type'
            ? (a, b) => (materialExt(a) === materialExt(b) ? (b.mtime || 0) - (a.mtime || 0) : materialExt(a).localeCompare(materialExt(b)))
            : materialSort === 'pixels'
              ? (a, b) => (materialPixels(b) - materialPixels(a)) || ((b.mtime || 0) - (a.mtime || 0))
              : materialSort === 'bytes'
                ? (a, b) => ((b.size || 0) - (a.size || 0)) || ((b.mtime || 0) - (a.mtime || 0))
                : (a, b) => (b.mtime || 0) - (a.mtime || 0))
        ) : [], [materials?.files, materialQuery, materialTagFilter, materialTags, materialSort]);
      const applyMaterialTag = async (names, color) => {
        const request = materialRead.current;
        if (!materials || !materials.dir || !Array.isArray(names) || !names.length) return;
        try {
          const r = await fetch('/dsh-canvas/materials/tag', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dir: materials.dir, names, color })
          });
          const data = await r.json();
          if (!r.ok || !data.ok) throw new Error(data.error || '标记失败');
          if (request !== materialRead.current) return;
          setMaterialTags(data.tags || {});
          setFeedback('✓ 已' + (color ? '标记为 ' + ((MATERIAL_TAG_COLORS.find((c) => c.id === color) || {}).label || color) + '色 ' : '清除标记 ') + names.length + ' 项');
        } catch (err) { setFeedback('⚠ 更新颜色标记失败：' + String((err && err.message) || err)); }
      };
      const toggleMaterialSelection = (item) => {
        if (!item || !materialSelectMode) return;
        // “多选”本身就是显式模式：每次点击都追加或取消当前项，
        // 不再要求用户额外按住 Command/Ctrl/Shift。
        setMaterialSelection((prev) => prev.includes(item.name) ? prev.filter((name) => name !== item.name) : prev.concat(item.name));
      };
      const addSelectedMaterialsToCanvas = () => {
        if (!selectedMaterials.length) return;
        if (!projectRef.current.project) { setFeedback('请先打开画布项目'); return; }
        for (const item of selectedMaterials) {
          const path = materials.dir + '/' + item.name;
          pendingRef.current.push({ url: '/dsh-canvas/image?path=' + encodeURIComponent(path), path, name: item.name, managed: true });
        }
        flushPending();
        closeMaterials();
      };
      const attachSelectedMaterialsToChat = async () => {
        if (!selectedMaterials.length) return;
        try {
          const images = [];
          for (const item of selectedMaterials) {
            const path = materials.dir + '/' + item.name;
            const response = await fetch('/dsh-canvas/image?path=' + encodeURIComponent(path));
            if (!response.ok) throw new Error(item.name + ' 读取失败');
            const blob = await response.blob();
            const dataURL = await new Promise((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(fr.result);
              fr.onerror = () => reject(new Error(item.name + ' 读取失败'));
              fr.readAsDataURL(blob);
            });
            images.push({ dataURL, name: item.name });
          }
          window.dispatchEvent(new CustomEvent('dsh-canvas:attach-selection', { detail: { images } }));
          setFeedback('✓ 已附加到聊天输入框 ' + images.length + ' 项');
        } catch (err) { setFeedback('⚠ 发送到聊天失败：' + String(err.message || err)); }
      };
      const deleteSelectedMaterials = async () => {
        if (!selectedMaterials.length || !window.confirm('永久删除素材库中的源文件，共 ' + selectedMaterials.length + ' 项？\n仍引用这些文件的画布可能无法显示对应图片。')) return;
        const current = projectRef.current;
        const request = materialRead.current;
        setMaterials((prev) => prev ? { ...prev, busy: true, error: '' } : prev);
        try {
          for (const item of selectedMaterials) {
            const r = await fetch('/dsh-canvas/materials/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dir: materials.dir, cwd: current.cwd, name: item.name }) });
            const data = await r.json();
            if (!data.ok) throw new Error(data.error || (item.name + ' 删除失败'));
          }
          setMaterialSelection([]);
          setFeedback('✓ 已从素材库删除 ' + selectedMaterials.length + ' 项');
          if (request === materialRead.current) await refreshMaterials();
        } catch (err) { setMaterials((prev) => prev ? { ...prev, busy: false, error: String(err.message || err) } : prev); }
      };
      const materialTransferHas = (dataTransfer, type) => Array.from(dataTransfer && dataTransfer.types || []).includes(type);
      const readDroppedFile = (file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ name: file.name || ('素材-' + Date.now() + '.png'), dataURL: reader.result });
        reader.onerror = () => reject(new Error((file.name || '图片') + ' 读取失败'));
        reader.readAsDataURL(file);
      });
      const onMaterialDragOver = (event) => {
        const transfer = event.dataTransfer;
        if (!materialTransferHas(transfer, 'application/x-dsh-canvas-image') && !materialTransferHas(transfer, 'Files')) return;
        event.preventDefault();
        event.stopPropagation();
        transfer.dropEffect = 'copy';
        setMaterialDropActive(true);
      };
      const onMaterialDrop = async (event) => {
        const transfer = event.dataTransfer;
        if (!materialTransferHas(transfer, 'application/x-dsh-canvas-image') && !materialTransferHas(transfer, 'Files')) return;
        event.preventDefault();
        event.stopPropagation();
        setMaterialDropActive(false);
        try {
          let items = canvasMaterialDrag.current.slice();
          const files = Array.from(transfer.files || []).filter((file) => /^image\//i.test(file.type || '') || /\.(?:png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(file.name || ''));
          if (files.length) items = await Promise.all(files.map(readDroppedFile));
          // 高清 Base64 从 srcdoc iframe 传到父窗口可能比拖拽手势晚几十到数百毫秒。
          // 松手后短暂等待数据到达，避免快速拖放被误判为“没有可保存的图片”。
          if (!files.length && !items.length && materialTransferHas(transfer, 'application/x-dsh-canvas-image')) {
            for (let attempt = 0; attempt < 12 && !items.length; attempt += 1) {
              await new Promise((resolve) => setTimeout(resolve, 50));
              items = canvasMaterialDrag.current.slice();
            }
          }
          await saveMaterialItems(items, files.length ? '已导入本地图片到当前素材库' : '已把画布图片拖入当前素材库');
          canvasMaterialDrag.current = [];
        } catch (err) {
          setFeedback('⚠ 拖入素材库失败：' + String(err.message || err));
        }
      };
      const startMaterialDrag = (event, item) => {
        const path = materials.dir + '/' + item.name;
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData('application/x-dsh-material', JSON.stringify({ url: '/dsh-canvas/image?path=' + encodeURIComponent(path), path, name: item.name, size: item.size || 0 }));
        event.dataTransfer.setData('text/plain', item.name);
      };
      const frameRef = React.useRef(null);
      const frameReady = React.useRef(false);
      const stateLoaded = React.useRef(false);
      const pendingRef = React.useRef([]);
      const imageStrip = React.useRef(null);
      const [editorVisible, setEditorVisible] = React.useState(false);
      const latestSnapshot = React.useRef(null);
      const committed = React.useRef({ token: '', revision: 0 });
      const saveTimer = React.useRef(null);
      const saveInFlight = React.useRef(null);
      const saveChain = React.useRef(Promise.resolve());
      const snapshotRequestSeq = React.useRef(0);
      const snapshotWaiters = React.useRef(new Map());
      const saveQueued = React.useRef(false);
      const projectSyncBusy = React.useRef(false);
      const missingSources = React.useRef(new Set());
      const knownDiskPaths = React.useRef(null);
      const queuedDiskPaths = React.useRef(new Set());
      const photoshopWatch = React.useRef(null);
      // 项目目录新文件的自动上画布基线：持久化到 localStorage（键含项目路径），
      // 重启不重拍——否则重启前刚生成/拷入的新文件会被当成历史、永远不再上画布。
      const autoAddBaseline = React.useRef(null);
      const materializingImages = React.useRef(new Set());
      const importQueue = React.useRef(Promise.resolve());
      const finderRemovingIds = React.useRef(new Set());
      const archivedImages = React.useRef(new Map());
      const restoringImages = React.useRef(new Set());
      const pendingArchiveTimers = React.useRef(new Map());
      // 重命名先更新画布快照、后更新磁盘文件；项目轮询期间不能把旧路径
      // 的短暂不存在误判成用户删除，尤其是 SVG/PDF/AI 这类源文件。
      const pendingRenames = React.useRef(new Map());
      const clearInProgress = React.useRef(false);
      const removeProgressTimer = React.useRef(null);

      React.useEffect(() => subscribeMode(setOn), []);
      // 首次挂载可能只能通过“工作目录最近项目”恢复；一旦当前会话 ID 已知，
      // 立即提升为精确绑定，后续切换到其它聊天再切回来仍能独立恢复。
      React.useEffect(() => {
        const current = projectRef.current;
        if (current.cwd && current.sessionId && current.project) {
          rememberProject(current.cwd, current.project, current.sessionId);
        }
      }, []);

      // 设计模式开：聊天内容让出右侧 width 像素（真实分栏，不遮挡）
      React.useEffect(() => {
        if (on && !expanded) applyFramePadding(width);
        else applyFramePadding(0);
      }, [on, width, expanded]);
      // Host 端聊天 imagegen 代理据此决定是否接管请求，以及把生成原图
      // 归档到哪个画布项目。切换聊天、项目或设计模式后立即刷新上下文。
      React.useEffect(() => {
        if (!projectInfo.sessionId) return;
        fetch('/dsh-canvas/chat-context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: projectInfo.sessionId, cwd: projectInfo.cwd || '', project: projectInfo.project || '', designMode: !!on, modelSelection: activeChatModelSelection || undefined })
        }).catch(() => {});
      }, [on, projectInfo.cwd, projectInfo.project, projectInfo.sessionId]);
      React.useEffect(() => {
        const publish = event => {
          const current = projectRef.current, selected = event?.detail;
          if (!current.sessionId || selected?.sessionId && selected.sessionId !== current.sessionId) return;
          fetch('/dsh-canvas/chat-context', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current,
            designMode: getMode(), modelSelection: selected?.selection || activeChatModelSelection || undefined }) }).catch(() => {});
        };
        window.addEventListener('dsh-canvas:model-selection', publish); publish();
        return () => window.removeEventListener('dsh-canvas:model-selection', publish);
      }, [projectInfo.sessionId, projectInfo.project]);
      React.useEffect(() => {
        try { window.localStorage.setItem(PANEL_WIDTH_KEY, String(width)); } catch (err) {}
      }, [width]);
      React.useEffect(() => () => { applyFramePadding(0); }, []);
      React.useEffect(() => {
        const onViewportResize = () => setWidth((current) => clampPanelWidth(current));
        window.addEventListener('resize', onViewportResize);
        return () => window.removeEventListener('resize', onViewportResize);
      }, [clampPanelWidth]);

      // Acknowledge a delivered output only after the source board has durably
      // saved it. Replaying an interrupted delivery must not recreate a deleted result.
      React.useEffect(() => {
        const { project, sessionId } = projectInfo;
        setBatchStatus(null); setBatchHidden('');
        if (!on || !project || !sessionId || sceneBusy || status !== 'ready') return;
        const token = canvasLoadToken.current;
        const controller = new AbortController();
        const active = () => !controller.signal.aborted && !switchingProject.current && token === canvasLoadToken.current &&
          project === projectRef.current.project && sessionId === projectRef.current.sessionId;
        const scope = { project, sessionId };
        const endpoint = '/dsh-canvas/automation/live';
        const pending = new Map(), saved = new Set(), savedPaths = new Set(), seen = new Set();
        let timer, busy = false, again = false, signature = '', notified = 0, finishedAt = 0;
        const remember = snapshot => {
          savedPaths.clear();
          for (const item of snapshot?.elements || []) {
            const data = item.customData;
            if (item.isDeleted) continue;
            if (data?.dshAutomationOutputId) saved.add(data.dshAutomationOutputId);
            if (data?.dshSourcePath) savedPaths.add(data.dshSourcePath);
          }
        };
        remember(latestSnapshot.current);
        const wake = (ms = 40) => {
          if (!active()) return;
          if (busy) { again = true; return; }
          clearTimeout(timer);
          timer = setTimeout(sync, ms);
        };
        const sync = async () => {
          if (!active() || busy) return;
          busy = true;
          let interval = 1900;
          try {
            const res = await fetch(endpoint + '?' + new URLSearchParams(scope), { cache: 'no-store', signal: controller.signal });
            const data = await res.json();
            if (!active() || !data.ok || !Array.isArray(data.value)) return;
            const cards = [], now = Date.now();
            let running = 0, review = 0, importing = 0;
            const jobs = data.value;
            const elements = jobs.length ? latestSnapshot.current?.elements || [] : [];
            const ids = new Set(elements.filter(e => !e.isDeleted).map(e => e.id));
            const byOutput = new Map(elements.filter(e => e.customData?.dshAutomationOutputId).map(e => [e.customData.dshAutomationOutputId, e]));
            const acknowledgements = [];
            let slots = 3 - [...pending.values()].filter(v => v.deadline > now && !v.error).length;
            for (const job of jobs) {
              const outputIds = [];
              for (const item of job.items) {
                const card = { ...item, id: job.id + '-' + item.id };
                delete card.outputs;
                if (['queued', 'running', 'cancelling'].includes(item.status)) running++;
                else if (item.status !== 'completed') review++;
                for (const output of item.outputs) {
                  if (saved.has(output.id) || savedPaths.has(output.path)) {
                    outputIds.push(output.id);
                    pending.delete(output.id);
                    continue;
                  }
                  importing++;
                  const attempt = pending.get(output.id);
                  if (!ids.has(item.sourceId) || attempt?.error && attempt.deadline > now) {
                    card.status = 'needs_review';
                    card.detail = attempt?.error || '原图已移除，可在任务中打开结果';
                    review++;
                    continue;
                  }
                  if (byOutput.has(output.id) || attempt?.deadline > now || slots <= 0) continue;
                  slots--;
                  pending.set(output.id, { deadline: now + 30000 });
                  const path = output.path;
                  const url = '/dsh-canvas/' + (/\.(psd|ai|pdf|svg)$/i.test(path) ? 'preview' : 'image') + '?path=' + encodeURIComponent(path);
                  post({ ...output, type: 'automation-output', token, sourceId: item.sourceId, url });
                }
                if (card.status !== 'completed' && ids.has(item.sourceId)) cards.push(card);
              }
              if (outputIds.length) acknowledgements.push({ ...scope, id: job.id, outputIds });
            }
            const key = jobs.map(j => j.id).join(',');
            const next = JSON.stringify(cards);
            if (signature !== next) {
              signature = next;
              post({ type: 'automation-progress', items: cards, token });
            }
            if (running || importing || review) {
              interval = running || importing > review ? 520 : 2500;
              const status = { key, running, importing, review, count: notified };
              setBatchStatus(prev => prev && Object.keys(status).every(k => prev[k] === status[k]) ? prev : status);
            } else if (notified && now - finishedAt < 8500) {
              setBatchStatus(prev => prev?.done === notified ? prev : { key: 'done-' + finishedAt, done: notified });
            } else {
              setBatchStatus(null); notified = 0;
            }
            for (const body of acknowledgements) {
              if (!active()) return;
              const response = await fetch(endpoint + '-ack', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body), signal: controller.signal });
              if (response.ok) interval = 180;
            }
          } catch { /* Temporary host disconnects keep unconfirmed outputs replayable. */ }
          finally {
            busy = false;
            if (active()) wake(again ? 40 : interval);
            again = false;
          }
        };
        liveBatch.current = { wake,
          saved(snapshot) { if (!active()) return; remember(snapshot); if (pending.size) wake(); },
          result(d) {
            if (!active() || token !== d.token || !pending.has(d.id)) return;
            if (d.ok) {
              if (!seen.has(d.id)) { notified++; finishedAt = Date.now(); seen.add(d.id); }
            } else pending.set(d.id, { error: d.error || '暂时无法打开结果', deadline: Date.now() + 30000 });
            wake(200);
          }
        };
        wake(50);
        return () => {
          controller.abort(); clearTimeout(timer); liveBatch.current = null;
          post({ type: 'automation-progress', token, items: [] });
        };
      }, [on, projectInfo.sessionId, projectInfo.project, sceneBusy, status]);

      // 所有 canvas.json 写入都串行化。特别是同一项目被两个聊天窗口
      // 先后打开时，不能让较早的旧快照在较新的快照之后完成写入。
      // 基线是最后一次由主机确认的版本，不能使用还在防抖队列里的编辑时间。
      const queueStateSave = (snapshot, cwd, project) => {
        const cursor = committed.current;
        const revision = Number(snapshot?.dshMeta?.revision || 0);
        const task = saveChain.current.then(async () => {
          if (!project || !snapshot || cursor !== committed.current || switchingProject.current) return;
          if (revision && revision <= cursor.revision) return;
          setSavePhase('saving');
          const value = await saveState({ ...snapshot, dshMeta: { ...snapshot.dshMeta, baseRevision: cursor.revision } }, cwd, project, cursor);
          cursor.revision = Number(value.savedAt || revision);
          if (value.ok && !value.stale && cursor === committed.current) liveBatch.current?.saved(snapshot);
          if (cursor === committed.current) setSavePhase(latestSnapshot.current?.dshMeta?.revision > cursor.revision ? 'dirty' : 'saved');
          return value;
        });
        saveChain.current = task.catch(err => {
          if (cursor !== committed.current) return;
          setSavePhase('error');
          setFeedback('⚠ 未保存：' + String(err.message || err));
        });
        return task;
      };
      const saveNow = () => {
        const current = projectRef.current;
        if (!latestSnapshot.current || !current.project) return;
        // 同一项目只允许一个完整 canvas.json 写入进行中；图片较多时，
        // 连续拖拽/缩放不会并发触发多次大文件序列化和磁盘写入。
        if (saveInFlight.current) {
          saveQueued.current = true;
          return;
        }
        const snapshot = latestSnapshot.current;
        const cwd = current.cwd;
        const project = current.project;
        let flight;
        flight = queueStateSave(snapshot, cwd, project).catch(() => {}).finally(() => {
          if (saveInFlight.current !== flight) return;
          saveInFlight.current = null;
          if (saveQueued.current) {
            saveQueued.current = false;
            scheduleSave();
          }
        });
        saveInFlight.current = flight;
        return flight;
      };
      const scheduleSave = () => {
        setSavePhase('dirty');
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(saveNow, 1500);
      };
      // 切换项目/聊天前的同步保存：等待正在进行的写入完成，再把最新快照
      // 追加到同一串行队列。这样不会出现旧请求后完成、覆盖新请求的情况。
      const flushSave = () => {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
        const current = projectRef.current;
        if (!latestSnapshot.current || !current.project || switchingProject.current) return Promise.resolve();
        const cursor = committed.current;
        const liveSnapshot = requestLiveSnapshot();
        const waiting = saveInFlight.current || Promise.resolve();
        saveQueued.current = false;
        let flight;
        flight = Promise.resolve(liveSnapshot).then((snapshot) => {
          if (cursor !== committed.current || switchingProject.current) return;
          if (!snapshot && frameRef.current) throw new Error('画布快照读取超时，请重试');
          if (snapshot && typeof snapshot === 'object') {
            // iframe 返回的是纯实时快照，不带父层的版本元数据；保留父层
            // 当前版本，避免切换瞬间把版本信息抹掉并绕过并发冲突检查。
            clearTimeout(saveTimer.current);
            const currentMeta = latestSnapshot.current && latestSnapshot.current.dshMeta;
            latestSnapshot.current = currentMeta && typeof currentMeta === 'object'
              ? { ...snapshot, dshMeta: currentMeta }
              : snapshot;
          }
          return waiting.catch(() => {});
        }).then(() => {
          const latest = latestSnapshot.current;
          const now = projectRef.current;
          if (cursor !== committed.current || switchingProject.current || !latest || now.project !== current.project || now.cwd !== current.cwd) return undefined;
          if (!latest.dshMeta?.revision) latestSnapshot.current = markCanvasChanged(latest, latest);
          return queueStateSave(latestSnapshot.current, current.cwd, current.project);
        }).finally(() => {
          if (saveInFlight.current !== flight) return;
          saveInFlight.current = null;
          if (saveQueued.current) {
            saveQueued.current = false;
            scheduleSave();
          }
        });
        saveInFlight.current = flight;
        return flight;
      };
      const saveExplicitly = async (close) => {
        if (switchingProject.current && projectRef.current.project) { setFeedback('画布正在恢复，请稍后再试'); return; }
        const current = projectRef.current;
        try {
          await flushSave();
          if (current !== projectRef.current) return;
          if (close) { setExpanded(false); setMode(false); }
          else setFeedback('✓ 已保存当前画布');
        } catch (error) {
          setSavePhase('error');
          setFeedback('⚠ 未保存：' + String(error.message || error));
        }
      };
      // DSH 切换会话时可能卸载整个 overlay；退出/重启时也尽量把最后快照落盘。
      // 离开时同样走实时快照屏障，不能只写父页面上一次 onChange 的缓存，
      // 否则刚删除的元素可能在切换聊天时重新出现。
      React.useEffect(() => {
        const persistOnLeave = () => { void flushSave().catch(error => setFeedback('⚠ 未保存：' + error.message)); };
        const persistOnHidden = () => { if (document.visibilityState === 'hidden') persistOnLeave(); };
        window.addEventListener('pagehide', persistOnLeave);
        window.addEventListener('beforeunload', persistOnLeave);
        document.addEventListener('visibilitychange', persistOnHidden);
        return () => {
          window.removeEventListener('pagehide', persistOnLeave);
          window.removeEventListener('beforeunload', persistOnLeave);
          document.removeEventListener('visibilitychange', persistOnHidden);
          persistOnLeave();
        };
      }, []);
      const post = (msg) => {
        const w = frameRef.current && frameRef.current.contentWindow;
        if (w) w.postMessage(msg, '*');
      };
      // 新图真正上画布后清掉残留的失败占位:换渠道重试成功时,旧的
      // "生成失败"卡已无意义(此前要用户手动删)。iframe 侧只清 failed 态。
      const clearFailedChatPlaceholders = () => { try { post({ type: 'chat-gen-clear-failed' }); } catch (err) {} };
      // —— DSH 主题同步到画布 ——
      // iframe 是独立文档，DSH 的 CSS 变量进不去；画布背景原跟 prefers-color-scheme，
      // DSH 切浅色而系统深色时整块画布仍是黑的。这里读取 DSH 令牌的实时值推给 iframe。
      const lastPushedTheme = React.useRef('');
      const realSystemDarkRef = React.useRef(null);
      // 令牌可能挂在 html/body 或更深的 DSH 容器上，逐层找；全找不到时退回
      // body 实际背景色。暗色判定优先主题标记，缺失时按颜色亮度推断。
      const isDarkColorValue = (value) => {
        const text = String(value || '').trim();
        let r; let g; let b;
        const rgb = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(text);
        const hex = /^#?([0-9a-f]{3,8})$/i.exec(text);
        if (rgb) { r = +rgb[1]; g = +rgb[2]; b = +rgb[3]; }
        else if (hex) {
          const digits = hex[1].length >= 6 ? hex[1].slice(0, 6) : hex[1].split('').map((c) => c + c).join('');
          r = parseInt(digits.slice(0, 2), 16); g = parseInt(digits.slice(2, 4), 16); b = parseInt(digits.slice(4, 6), 16);
        } else return false;
        return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) && (0.2126 * r + 0.7152 * g + 0.0722 * b) < 128;
      };
      const pushDshTheme = () => {
        if (!frameReady.current) return;
        const dark = manualTheme.current ?? (bgFollowSystemRef.current
          ? realSystemDarkRef.current ?? !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
          : document.documentElement.hasAttribute('data-ds-dark-theme') || document.body.hasAttribute('data-ds-dark-theme') ||
            isDarkColorValue(getComputedStyle(document.body).getPropertyValue('--dsw-alias-bg-base').trim() || getComputedStyle(document.body).backgroundColor));
        const snapshot = dark ? 'dark' : 'light';
        if (snapshot === lastPushedTheme.current) return;
        lastPushedTheme.current = snapshot;
        setVideoDim(dark);
        post({type:'set-theme-background',dark,
          color:dark?'#191a1e':'#f5f6f8',fg:dark?'#f2f3f6':'#222936',
          surface:dark?'#26272c':'#ffffff',line:dark?'#3e4048':'#dde1e8',
          hover:dark?'#ffffff0e':'#182d5310'});
      };
      React.useEffect(() => {
        const observer = new MutationObserver(pushDshTheme);
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
        const timer = window.setInterval(pushDshTheme, 4000);
        return () => { observer.disconnect(); window.clearInterval(timer); };
      }, []);
      // 系统外观切换与模式切换时立即重推；系统模式下另以 3 秒轮询主机进程
      // 获取真实系统外观（页面媒体查询会被 Electron 按应用主题覆盖）。
      React.useEffect(() => {
        pushDshTheme();
        if (!bgFollowSystemRef.current) return;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => pushDshTheme();
        if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange);
        else if (typeof media.addListener === 'function') media.addListener(onChange);
        const timer = window.setInterval(() => {
          fetch('/dsh-canvas/system-appearance', { cache: 'no-store' })
            .then((response) => response.json())
            .then((data) => {
              if (data && data.ok && data.known && typeof data.dark === 'boolean' && realSystemDarkRef.current !== data.dark) {
                realSystemDarkRef.current = data.dark;
                pushDshTheme();
              }
            })
            .catch(() => {});
        }, 3000);
        return () => {
          if (typeof media.removeEventListener === 'function') media.removeEventListener('change', onChange);
          else if (typeof media.removeListener === 'function') media.removeListener(onChange);
          window.clearInterval(timer);
        };
      }, [canvasBgFollowSystem]);
      // tldraw 的 onChange 经过短暂防抖，切换瞬间 latestSnapshot 可能还没收到
      // 最后一次删除/移动。切换前主动向 iframe 索取内存中的当前快照。
      // 大画布的 files 可能达到几十 MB；序列化并跨 iframe postMessage 需要
      // 留出时间，1.2 秒会把“正在删除后切换”误判成无响应并回退旧缓存。
      const requestLiveSnapshot = (timeoutMs = 5000) => {
        if (!frameReady.current || !frameRef.current) return Promise.resolve(null);
        const requestId = 'snapshot-' + (++snapshotRequestSeq.current);
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            snapshotWaiters.current.delete(requestId);
            resolve(null);
          }, Math.max(500, Number(timeoutMs) || 5000));
          snapshotWaiters.current.set(requestId, (value) => {
            clearTimeout(timer);
            resolve(value || null);
          });
          post({ type: 'snapshot-request', requestId, deltaFiles:true });
        });
      };
      const flushPending = () => {
        if (!frameReady.current) return;
        // 切换/导入项目时，iframe 还在 resetScene + restore；此时加入的图片
        // 会被后续恢复动作覆盖。保留队列，等 iframe 发出 loaded 再统一加入。
        if (switchingProject.current) return;
        if (!projectRef.current.project) {
          pendingRef.current = [];
          return;
        }
        const queue = pendingRef.current.slice().sort((a, b) => String(a.name || basename(a.path || '')).localeCompare(String(b.name || basename(b.path || '')), 'zh-CN', { numeric: true, sensitivity: 'base' }));
        pendingRef.current = [];
        const total = queue.length;
        const columns = total > 1 ? Math.min(5, Math.ceil(Math.sqrt(total * 1.35))) : 1;
        queue.forEach((item, index) => post({ type: 'add-image', explicit: true, uniqueSource: item.uniqueSource === true, url: item.url, path: item.path || '', name: item.name || basename(item.path || ''), mtime: item.mtime || 0, size: item.size || 0, kind: item.kind || 'image', managed: item.managed, batchIndex: total > 1 ? index : undefined, batchTotal: total, batchColumns: columns, atX: item.atX, atY: item.atY, customData: item.customData && typeof item.customData === 'object' ? item.customData : undefined }));
      };
      const loadProject = (next, requireExisting, initialFiles) => {
        next = { ...next, sessionId: next.sessionId || projectRef.current.sessionId || activeChatSessionId };
        const token = ++projectSwitchToken.current;
        clearTimeout(saveTimer.current);
        const previous = projectRef.current;
        const previousPath = previous.project || '';
        const nextPath = next.project || '';
        const sameProject = previousPath === nextPath;
        // 同一个项目被不同聊天打开时也必须先保存当前聊天的快照；
        // 仅比较路径会跳过保存，导致 B 聊天重新读到 A 删除前的旧内容。
        const sameBinding = sameProject && previous.cwd === next.cwd && previous.sessionId === next.sessionId;
        // 必须先完成保存再 GET 新快照；否则 GET 可能先读到磁盘旧内容，
        // 随后即使保存成功，界面仍会把旧 snap 恢复回去。
        const preserve = !sameBinding && latestSnapshot.current && previous.project
          ? flushSave()
          : Promise.resolve();
        return Promise.resolve(preserve).then(() => loadState(next.cwd, next.project)).then((snap) => {
          if (token !== projectSwitchToken.current) return;
          if (requireExisting && !snap) { setFeedback('⚠ 项目中没有可加载的 canvas.json，当前画布未改变'); return; }
          return Promise.resolve().finally(() => {
            if (token !== projectSwitchToken.current) return;
            for (const timer of pendingArchiveTimers.current.values()) clearTimeout(timer);
            pendingArchiveTimers.current.clear();
            archivedImages.current.clear();
            queuedDiskPaths.current.clear();
            knownDiskPaths.current = null;
            switchingProject.current = true;
            projectRef.current = next;
            rememberProject(next.cwd, next.project, next.sessionId);
            setProjectInfo(next);
            stagedDesign.current = initialFiles?.length ? { target:next, files:initialFiles } : null;
            const targetSnapshot = snap || { elements: [], appState: { viewBackgroundColor: canvasDefaultBackground() }, files: {} };
            latestSnapshot.current = targetSnapshot;
            postSceneLoad(targetSnapshot);
            setFeedback(snap ? '✓ 已加载画布项目' : '新画布项目');
          });
        }).catch((err) => {
          if (token !== projectSwitchToken.current) return;
          if (switchingProject.current) { setSceneBusy(false); setStatus('error'); }
          setFeedback('⚠ 加载项目失败，当前画布未改变：' + String((err && err.message) || err));
        });
      };
      React.useEffect(() => {
        if (!projectInfo.sessionId) return undefined;
        let stopped = false, timer, executing; const controller = new AbortController();
        const json = async (suffix, body) => {
          const r = await fetch('/dsh-canvas/automation/' + suffix, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
          const d = await r.json(); if (!r.ok || !d.ok) throw new Error(d.error || '后台结果读取失败'); return d.value;
        };
        const poll = async () => {
          try {
            const current = projectRef.current;
            if (!current.sessionId || current.sessionId !== projectInfo.sessionId) return;
            if (getMode() && frameReady.current && !switchingProject.current) post({ type: 'automation-context-request', token: canvasLoadToken.current });
            const query = new URLSearchParams({ sessionId: current.sessionId, summary: 'true' });
            const responses = await Promise.all([fetch('/dsh-canvas/automation/events?' + query, { cache: 'no-store', signal: controller.signal }),
              fetch('/dsh-canvas/automation/jobs?' + query, { cache: 'no-store', signal: controller.signal })]);
            const [events, jobs] = await Promise.all(responses.map(r => r.json()));
            if (stopped || projectRef.current.sessionId !== current.sessionId) return;
            if (jobs.ok) setAutomationActive((jobs.value || []).filter(j => ['queued','running','cancelling'].includes(j.status)).length);
            if (!events.ok || executing) return;
            // Settings belong to the chat, never to a project. Consume the
            // proposal separately so it cannot trigger loadProject or a patch.
            const incoming = events.value.find(e => e.kind === 'model-setup' && e.sessionId === current.sessionId);
            events.value = events.value.filter(e => e.kind !== 'model-setup');
            if (incoming && incoming.deadline > Date.now()) {
              if (handledSetup.current !== incoming.id) {
                handledSetup.current = incoming.id;
                setIncomingSetup(incoming);
                if (!getMode()) setMode(true);
              }
              void json('ack', {id:incoming.id, sessionId:current.sessionId}).catch(()=>{});
            }
            const control = events.value.find(e=>e.kind==='control' && e.project===current.project && e.sessionId===current.sessionId);
            if (control && !automationCommandsRef.current.size && !events.value.some(e=>e.kind!=='control')) {
              executing=receiveCanvasControl(control,json,()=>liveControl.current,controller.signal,setControlProgress,setFeedback)
                .catch(()=>{}).finally(()=>{executing=null;});
              return;
            }
            const commands = (events.value || []).filter(e => e.kind === 'patch');
            for (const command of commands) {
              if (automationCommandsRef.current.has(command.id)) continue;
              const revision = Number(latestSnapshot.current?.dshMeta?.revision || 0);
              if (command.deadline <= Date.now() || projectRef.current.project !== command.project || revision !== command.baseRevision || !frameReady.current || switchingProject.current) {
                await json('canvas-result', { id: command.id, sessionId: current.sessionId, error: '画布或版本已变化，请重新读取对象后调整' }); continue;
              }
              const record = { project: command.project, sessionId: current.sessionId, timer: null };
              record.timer = setTimeout(() => { automationCommandsRef.current.delete(command.id); }, 11000);
              automationCommandsRef.current.set(command.id, record);
              post({ type: 'automation-patch', commandId: command.id, patches: command.patches, deadline: command.deadline, sceneStamp: command.sceneStamp, token: canvasLoadToken.current });
            }
            if (automationCommandsRef.current.size) return;
            const displays = (events.value || []).filter(e => e.kind !== 'patch' && e.kind !== 'control' && (!e.videoFrame || e.project === current.project));
            if (displays.length) {
              const event = displays[displays.length - 1]; setMode(true);
              await loadProject({ cwd: event.cwd || current.cwd, sessionId: current.sessionId, project: event.project }, true);
              if (!stopped && projectRef.current.project === event.project && projectRef.current.sessionId === current.sessionId) {
                if (event.kind === 'review' && event.taskId) {
                  setAutomationOpen(false);
                  setLayeredImage({ key: 'automation-review-' + event.revision, project: { cwd: event.cwd || current.cwd, project: event.project, sessionId: current.sessionId },
                    data: {}, initialTaskId: event.taskId, automationLimits: { generationAllowed: event.generationAllowed, maxImageRequests: event.maxImageRequests } });
                }
                setFeedback('✓ ' + (event.message || '已展示工作台处理结果'));
                for (const item of displays) await json('ack', { id: item.id, revision: item.revision });
              }
            }
          } catch (error) { /* A transient UI failure never cancels a host-owned job. */ }
          finally { if (!stopped) timer = setTimeout(poll, 2000); }
        };
        poll(); return () => {
          stopped = true; controller.abort(); clearTimeout(timer);
          for (const [id, record] of automationCommandsRef.current) if (record.sessionId === projectInfo.sessionId) {
            clearTimeout(record.timer); automationCommandsRef.current.delete(id);
            fetch('/dsh-canvas/automation/canvas-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, sessionId: record.sessionId, error: '聊天已切换，请重新读取画布核对结果' }) }).catch(() => {});
          }
        };
      }, [projectInfo.sessionId]);
      const startProject = () => {
        if (!projectRef.current.cwd) { setFeedback('⚠ 请先在聊天中选择工作区'); return; }
        setProjectDialog({ mode: 'new', value: '' });
      };
      const pickDesign = () => {
        pickerToken.current = { target:projectRef.current, token:canvasLoadToken.current };
        imagePicker.current?.click();
      };
      const importDesign = (files, ticket) => {
        if (!files.length) return;
        const current = projectRef.current;
        if (!sameDesignTarget(ticket?.target,current) || (current.project && ticket.token!==canvasLoadToken.current)) {
          setFeedback('⚠ 项目已切换，请在目标项目重新选择文件');
          return;
        }
        if (!current.cwd) return setFeedback('⚠ 请先在聊天中选择工作区');
        const { accepted, ignored } = designFileSelection(files);
        if (!accepted.length) return setFeedback('⚠ 请选择非空的图片、PSD、AI、PDF 或 SVG 文件');
        if (!current.project) {
          setVideoMode(false);
          setProjectDialog({ mode:'new', files:accepted, ignored:ignored.length, value:suggestedDesignName(accepted[0], projectList.items) });
          return;
        }
        if (switchingProject.current || !frameReady.current)
          return setFeedback('⚠ 画布正在恢复，请在加载完成后重试');
        setFeedback('正在导入 ' + accepted.length + ' 个文件…' + (ignored.length ? ' 已跳过 ' + ignored.length + ' 个不支持或为空的文件' : ''));
        post({type:'import-images',token:ticket.token,files:accepted,ignored:ignored.length});
      };
      const createProject = async () => {
        const title = projectDialog.value.trim();
        if (designNameProblem(title) || projectDialog.busy) return;
        const current = projectRef.current;
        const ticket = projectSwitchToken.current;
        setProjectDialog({ ...projectDialog, busy: true, error: '' });
        try {
          const response = await fetch('/dsh-canvas/create-project', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cwd: current.cwd, name: title })
          });
          const result = await response.json();
          if (current !== projectRef.current || ticket !== projectSwitchToken.current) return;
          if (!response.ok || !result.ok) throw new Error(result.error || '新建项目失败');
          setProjectDialog(null);
          await loadProject({ ...current, project: result.project }, true, projectDialog.files);
        } catch (err) {
          setProjectDialog(prev => prev?.mode === 'new' ? { ...prev, busy: false, error: String(err.message || err) } : prev);
        }
      };
      React.useEffect(() => {
        if (!on || projectInfo.project || !projectInfo.cwd || sceneBusy) return;
        let active = true;
        setProjectList({ loading: true, items: [], error: '' });
        listProjects(projectInfo.cwd).then(result => {
          if (active) setProjectList({ loading: false, items: result.projects || [], error: result.error || '' });
        }).catch(() => { if (active) setProjectList({ loading: false, items: [], error: '' }); });
        return () => { active = false; };
      }, [on, projectInfo.cwd, projectInfo.project, sceneBusy]);
      const openProjectList = () => {
        setProjectSearch('');
        if (!projectInfo.cwd) { setFeedback('⚠ 当前聊天没有工作目录'); return; }
        setMoreMenuOpen(false);
        setProjectDialog({ mode: 'list' });
        setProjectList({ loading: true, items: [], error: '' });
        const cwd = projectInfo.cwd;
        listProjects(cwd).then((result) => {
          if (projectRef.current.cwd !== cwd) return;
          setProjectList({ loading: false, items: Array.isArray(result.projects) ? result.projects : [], error: result.error || '' });
        }).catch((err) => setProjectList({ loading: false, items: [], error: String((err && err.message) || err) }));
      };
      openProjectListRefHolder.current = openProjectList;
      const browseDir = (path) => {
        setProjectDialog({ mode: 'browse', path, loading: true, entries: [], error: '' });
        fetch('/dsh-canvas/list-directories?path=' + encodeURIComponent(path)).then((r) => r.json()).then((result) => {
          const entries = ((result && result.entries) || []).filter((item) => item.type === 'directory' && !String(item.name || '').startsWith('.'));
          setProjectDialog(prev => prev?.mode === 'browse' && prev.path === path ? { ...prev, loading: false, entries, error: result.error || '' } : prev);
        }).catch(err => setProjectDialog(prev => prev?.mode === 'browse' && prev.path === path ? { ...prev, loading: false, entries: [], error: String(err.message || err) } : prev));
      };
      const openProjectFolder = () => {
        const current = projectRef.current;
        setFeedback('正在系统文件管理器中打开项目目录…');
        fetch('/dsh-canvas/open-project', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(current) })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '打开失败');
            setFeedback('✓ 已在系统文件管理器中打开项目目录');
          })
          .catch((err) => setFeedback('⚠ 无法打开项目目录：' + String((err && err.message) || err)));
      };
      const openImageSettings = () => {
        setMoreMenuOpen(false);
        setModelDialog('image');
        if (imageSettings) return;
        const request = ++imageSettingsRequest.current;
        setImageSettings({ loading: true, error: '' });
        fetch('/dsh-canvas/toolchain-status').then((r) => r.json()).then((d) => { if (d && d.ok) setToolchain(d.status); }).catch(() => {});
        fetch('/dsh-canvas/image-settings')
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '读取图像引擎设置失败');
            setImageSettings(prev => request === imageSettingsRequest.current && prev?.loading ? { ...result.data, apiKey: '', loading: false, error: '', notice: '', test: null } : prev);
          })
          .catch((err) => setImageSettings(prev => request === imageSettingsRequest.current && prev?.loading ? { loading: false, error: String((err && err.message) || err) } : prev));
      };
      React.useEffect(() => {
        if (!incomingSetup) return;
        if (incomingSetup.sessionId !== projectInfo.sessionId || incomingSetup.deadline <= Date.now()) {
          setIncomingSetup(null); return;
        }
        if (!on || modelDialog || projectDialog || editorVisible) return;
        const setup = incomingSetup.setup;
        setIncomingSetup(null);
        setModelSetup(setup);
        if (setup.category === 'image') openImageSettings();
        else setModelDialog(setup.category);
      }, [incomingSetup, projectInfo.sessionId, on, modelDialog, projectDialog, editorVisible]);
      React.useEffect(() => {
        if (modelDialog !== 'image' || modelSetup?.category !== 'image' || !imageSettings || imageSettings.loading) return;
        const {baseUrl, model, apiKey} = modelSetup;
        setImageSettings(prev => {
          if (!prev) return prev;
          const keep = keyOnlySetup(modelSetup) && prev.engine === 'api';
          const address = baseUrl || (keep && prev.apiBaseUrl) || '';
          return {
            ...prev, engine:'api', apiBaseUrl:address, apiModel:model || (keep && prev.apiModel) || '',
            apiKey:apiKey || '', requireKey:true, test:null, error:'',
            notice:!address ? '请补充服务地址和模型名称，确认后保存。' :
              '已预填图像 API。请核对服务地址和模型，' + (apiKey ? '' : '填写密钥后') + '保存设置。'
          };
        });
        setModelSetup(null);
      }, [modelDialog, modelSetup, imageSettings?.loading]);
      const imageSetupIncomplete = imageSettings?.engine === 'api' &&
        (!imageSettings.apiModel?.trim() || !imageSettings.apiBaseUrl?.trim() ||
          ((imageSettings.requireKey || !imageSettings.health?.api?.configured) && !imageSettings.apiKey?.trim()));
      const askModelAgent = category => {
        if (!dshConfigurationHelper?.(modelSetupPrompt(category), true)) return false;
        closeModelSettings();
        setChatMode('compose');
        setFeedback('请在聊天框补充公开的服务信息并发送，密钥留在本机设置中填写。');
        focusCanvasComposer();
        return true;
      };
      const saveImageSettings = () => {
        if (!imageSettings || imageSettings.loading || imageSettingsBusy || imageSetupIncomplete) return;
        setImageSettingsBusy(true);
        fetch('/dsh-canvas/image-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engine: imageSettings.engine, ...(imageSettings.engine === 'api' ? {
            apiBaseUrl: imageSettings.apiBaseUrl, apiModel: imageSettings.apiModel, apiKey: imageSettings.apiKey || ''
          } : {}) })
        })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '保存图像引擎设置失败');
            setImageSettings({ ...result.data, apiKey:'', loading:false, error:'', notice:'图像引擎设置已保存。', test:null, savedAt:Date.now() });
          })
          .catch((err) => setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err) } : prev))
          .finally(() => setImageSettingsBusy(false));
      };
      const refreshImageSettings = (notice) => {
        fetch('/dsh-canvas/image-settings')
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '刷新状态失败');
            setImageSettings(prev => prev && { ...prev, health:result.data.health, error:'', notice:notice || prev.notice });
          })
          .catch((err) => setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err) } : prev));
      };
      const installDshCodex = () => {
        if (imageSettingsBusy) return;
        setImageSettingsBusy(true);
        setImageSettings((prev) => prev ? { ...prev, error: '', notice: '正在检查画布套件内的 dsh-codex 兼容版…' } : prev);
        fetch('/dsh-canvas/image-setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'install-dsh-codex' }) })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '安装失败');
            setImageSettings((prev) => prev ? { ...prev, health: result.data.health || prev.health, notice: result.data.message || '兼容版已就绪', error: '' } : prev);
          })
          .catch((err) => setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err), notice: '' } : prev))
          .finally(() => setImageSettingsBusy(false));
      };
      const startCodexLogin = () => {
        const request = imageSettingsRequest.current;
        setImageSettingsBusy(true);
        setImageSettings((prev) => prev ? { ...prev, error: '', notice: '正在打开 ChatGPT 登录页…' } : prev);
        fetch('/plugins/dsh-openai-codex/auth/login', { method: 'POST', credentials: 'same-origin', headers: { accept: 'application/json' } })
          .then((r) => r.json().catch(() => ({})).then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.url) throw new Error(result.data && result.data.error || 'dsh-codex 登录服务尚未加载，请重启 DSH 后重试');
            // 不先开空白窗再跳转(空白窗在 Electron 里会被弹窗拦截器拦)——直接开真实 URL;
            // 若仍被拦,退化为 <a> 标签模拟点击(用户手势上下文内不会被拦)。
            let popup = window.open(result.data.url, '_blank');
            if (!popup) {
              const link = document.createElement('a');
              link.href = result.data.url;
              link.target = '_blank';
              link.rel = 'noopener';
              document.body.appendChild(link);
              link.click();
              link.remove();
            }
            setImageSettings((prev) => prev ? { ...prev, notice: '请在新窗口完成 ChatGPT 授权；本页会自动刷新登录状态。', error: '' } : prev);
            let attempts = 0;
            const timer = window.setInterval(() => {
              if (request !== imageSettingsRequest.current) { window.clearInterval(timer); return; }
              attempts += 1;
              fetch('/dsh-canvas/image-settings').then((r) => r.json()).then((data) => {
                if (data && data.health && data.health.dshCodex && data.health.dshCodex.authenticated) {
                  window.clearInterval(timer);
                  setImageSettings(prev => request === imageSettingsRequest.current && prev ? { ...prev, health:data.health, error:'', notice:'✓ ChatGPT 登录完成，dsh-codex 图像能力已就绪。' } : prev);
                } else if (attempts >= 120) {
                  window.clearInterval(timer);
                  setImageSettings((prev) => prev ? { ...prev, notice: '等待登录超时；完成授权后可点击“刷新状态”。' } : prev);
                }
              }).catch(() => {});
            }, 1500);
          })
          .catch((err) => { setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err), notice: '' } : prev); })
          .finally(() => setImageSettingsBusy(false));
      };
      const testApiSettings = () => {
        if (imageSettingsBusy || !imageSettings || imageSetupIncomplete) return;
        setImageSettingsBusy(true);
        setImageSettings((prev) => prev ? { ...prev, error: '', notice: '正在保存凭据并检测连接…', test: null } : prev);
        fetch('/dsh-canvas/image-setup', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'test-api', apiBaseUrl: imageSettings.apiBaseUrl, apiModel: imageSettings.apiModel, apiKey: imageSettings.apiKey || '' })
        })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '连接检测失败');
            const test = result.data.test || {};
            const message = test.endpointSupported === false
              ? '✓ 地址可达且凭据未被拒绝；该网关未提供 models 检测端点，首次编辑时会继续校验模型。'
              : '✓ API 连接正常，密钥分组已提供 ' + test.model + '（HTTP ' + test.status + '，' + test.latencyMs + 'ms）';
            setImageSettings((prev) => prev ? { ...prev, health: result.data.health || prev.health, apiKey: '', requireKey:false, notice: message, error: '', test, savedAt:Date.now() } : prev);
          })
          .catch((err) => setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err), notice: '', test: null } : prev))
          .finally(() => setImageSettingsBusy(false));
      };
      const askDshToConfigure = () => {
        const prompt = '请帮我检查并配置画布插件的 dsh-codex 图像引擎。请检查 dsh-codex 是否安装、ChatGPT OAuth 是否登录；未安装则指导或执行 `dsh plugin --profile web add dsh-codex`，需要重启时明确提醒，最后检查图像引擎健康状态。不要改动我现有的 DSH 模型配置。';
        try {
          if (!dshConfigurationHelper || dshConfigurationHelper(prompt) === false) throw new Error('当前聊天输入服务不可用');
          setImageSettings((prev) => prev ? { ...prev, notice: '✓ 配置请求已填入左侧聊天输入框，请检查后发送。', error: '' } : prev);
        } catch (err) {
          navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(prompt).then(() => {
            setImageSettings((prev) => prev ? { ...prev, notice: '配置请求已复制，请粘贴到 DSH 聊天框发送。', error: '' } : prev);
          }).catch(() => setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err) } : prev)) : setImageSettings((prev) => prev ? { ...prev, error: String((err && err.message) || err) } : prev);
        }
      };
      const importProject = () => {
        setProjectDialog(null);
        setFeedback('请选择要导入的项目文件夹…');
        fetch('/dsh-canvas/import-project', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '导入失败');
            const data = result.data;
            loadProject({ cwd: projectInfo.cwd, project: data.project }, false);

          })
          .catch((err) => setFeedback('⚠ 导入项目失败：' + String((err && err.message) || err)));
      };
      const renameProject = (item, name) => {
        const clean = name.trim();
        if (!item?.path || projectDialog.busy || designNameProblem(clean) || clean === item.name) return;
        setProjectDialog({...projectDialog,busy:true,error:''});
        const beforeRename = projectRef.current.project === item.path ? flushSave() : Promise.resolve();
        beforeRename.then(() => fetch('/dsh-canvas/rename-project', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cwd: projectInfo.cwd, project: item.path, name: clean }) }))
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '重命名失败');
            if (projectRef.current.project === item.path) {
              const next = { ...projectRef.current, project: result.data.project };
              projectRef.current = next;
              setProjectInfo(next);
              rememberProject(next.cwd, next.project, next.sessionId);
              clearTimeout(saveTimer.current);
              latestSnapshot.current = null;
              switchingProject.current = true;
              setSceneBusy(true);
              void loadProject(next, true);
            }
            setFeedback('✓ 项目已重命名为“' + result.data.name + '”');
            openProjectList();
          })
          .catch(err=>setProjectDialog(prev=>prev?.mode==='rename' && prev.item.path===item.path
            ? {...prev,busy:false,error:String(err?.message || err)} : prev));
      };
      const deleteProject = (item) => {
        if (!item?.path || projectDialog?.mode!=='archive' || projectDialog.busy || projectDialog.item.path!==item.path) return;
        const isCurrent = projectRef.current.project === item.path;
        setProjectDialog({...projectDialog,busy:true,error:''});
        const preserve = isCurrent && latestSnapshot.current ? flushSave() : Promise.resolve();
        Promise.resolve(preserve).then(() => fetch('/dsh-canvas/delete-project', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cwd: projectInfo.cwd, project: item.path }) }))
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '删除失败');
            if (isCurrent && projectRef.current.project === item.path) {
              const next = { cwd: projectInfo.cwd, sessionId: projectInfo.sessionId, project: '' };
              projectRef.current = next;
              setProjectInfo(next);
              rememberProject(next.cwd, '', next.sessionId);
              latestSnapshot.current = { elements: [], appState: { viewBackgroundColor: canvasDefaultBackground() }, files: {} };
              postSceneLoad(latestSnapshot.current);
            }
            setFeedback('✓ 项目已移入“已删除画布项目”，需要时可从文件管理器恢复');
            openProjectList();
          })
          .catch(err=>setProjectDialog(prev=>prev?.mode==='archive' && prev.item.path===item.path
            ? {...prev,busy:false,error:String(err?.message || err)} : prev));
      };
      const currentProjectPath = () => {
        const current = projectRef.current;
        return current.project || '';
      };
      const materializeElement = (element, file, duplicate) => {
        if (!element || !file || !file.dataURL || materializingImages.current.has(element.id)) return;
        materializingImages.current.add(element.id);
        const current = projectRef.current;
        const scene = canvasLoadToken.current;
        const name = element.customData && element.customData.dshFileName || ('画布图片-' + String(element.id).slice(-6) + '.png');
        fetch('/dsh-canvas/materialize-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, name, dataURL: file.dataURL }) })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '项目图片写入失败');
            if (scene !== canvasLoadToken.current || current.project !== projectRef.current.project) return;
            const image = result.data.image;
            // The watcher can see the new file before the iframe binds its path.
            queuedDiskPaths.current.add(image.path);
            autoAddBaseline.current?.add(image.path);
            if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
            post({ type: 'bind-managed', elementId: element.id, path: image.path, name: image.name, mtime: image.mtime, kind: image.kind, newFileId: duplicate ? ('f_copy_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7)) : '' });
          })
          .catch((err) => setFeedback('⚠ 项目图片同步失败：' + String((err && err.message) || err)))
          .finally(() => materializingImages.current.delete(element.id));
      };
      const restoreArchivedElement = (element, record) => {
        if (!element || !record || restoringImages.current.has(element.id)) return;
        restoringImages.current.add(element.id);
        const current = projectRef.current;
        const custom = element.customData || {};
        fetch('/dsh-canvas/restore-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, ...record }) })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '恢复失败');
            archivedImages.current.delete(element.id);
            if (knownDiskPaths.current) knownDiskPaths.current.add(result.data.path);
            post({ type: 'refresh-source', elementId: element.id, path: result.data.path, name: custom.dshFileName || basename(result.data.path), mtime: result.data.mtime, url: result.data.url, kind: custom.dshSourceKind || 'image' });
            setFeedback('✓ 已从画布回收站恢复图片');
          })
          .catch((err) => setFeedback('⚠ 图片恢复失败：' + String((err && err.message) || err)))
          .finally(() => restoringImages.current.delete(element.id));
      };
      const archiveRemovedImages = (removed, nextLivePaths, skipRestore) => {
        const eligible = removed.filter((item) => {
          const path = item.customData && item.customData.dshSourcePath;
          // 图层编辑的临时提取图（dshScratch）不归档：它是过程中的中间产物，
          // 归档到画布回收站只会产生垃圾并弹出误导性的“已移入画布回收站”提示。
          if (item.customData && item.customData.dshScratch === true) return false;
          return path && !nextLivePaths.has(path) && !finderRemovingIds.current.has(item.id);
        });
        for (const item of removed) finderRemovingIds.current.delete(item.id);
        if (!eligible.length) return;
        const current = projectRef.current;
        const byPath = new Map(eligible.map((item) => [item.customData.dshSourcePath, item]));
        fetch('/dsh-canvas/archive-images', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, paths: [...byPath.keys()] }) })
          .then((r) => r.json())
          .then((result) => {
            if (!result || !result.ok) return;
            for (const record of result.records || []) {
              const element = byPath.get(record.original);
              if (element && !skipRestore) {
                archivedImages.current.set(element.id, record);
                const currentLive = ((latestSnapshot.current && latestSnapshot.current.elements) || []).find((item) => item && item.id === element.id && item.type === 'image' && !item.isDeleted);
                if (currentLive) restoreArchivedElement(currentLive, record);
              }
              if (knownDiskPaths.current) knownDiskPaths.current.delete(record.original);
            }
            if ((result.records || []).length) setFeedback('✓ 已移入画布回收站，可随时恢复');
          })
          .catch((err) => setFeedback('⚠ 文件归档失败，磁盘原文件未删除：' + String((err && err.message) || err)));
      };
      const scheduleRemovedImages = (removed, nextLivePaths) => {
        for (const item of removed) {
          if (pendingArchiveTimers.current.has(item.id)) continue;
          const timer = setTimeout(() => {
            pendingArchiveTimers.current.delete(item.id);
            const currentSnapshot = latestSnapshot.current || {};
            const currentLive = (currentSnapshot.elements || []).filter((entry) => entry && entry.type === 'image' && !entry.isDeleted);
            if (currentLive.some((entry) => entry.id === item.id)) return;
            const currentPaths = new Set(currentLive.map((entry) => entry.customData && entry.customData.dshSourcePath).filter(Boolean));
            archiveRemovedImages([item], currentPaths, false);
          }, 1200);
          pendingArchiveTimers.current.set(item.id, timer);
        }
      };
      const backupAndClear = () => {
        const snapshot = latestSnapshot.current || {};
        const images = (snapshot.elements || []).filter((item) => item && item.type === 'image' && !item.isDeleted);
        const message = '将清空画布上的 ' + images.length + ' 张图片和其他元素。\n\n项目内图片不会永久删除，会移入“画布回收站”；当前 canvas.json 会先保存到“画布备份”。是否继续？';
        if (!window.confirm(message)) return;
        const current = projectRef.current;
        setFeedback('正在备份画布…');
        fetch('/dsh-canvas/backup-canvas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, snapshot }) })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '备份失败');
            const current = projectRef.current;
            const paths = [...new Set(images.map((item) => item.customData && item.customData.dshSourcePath).filter(Boolean))];
            clearInProgress.current = true;
            return fetch('/dsh-canvas/archive-images', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, paths }) });
          })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '图片归档失败');
            for (const timer of pendingArchiveTimers.current.values()) clearTimeout(timer);
            pendingArchiveTimers.current.clear();
            archivedImages.current.clear();
            post({ type: 'clear' });
            setFeedback('✓ 已备份；图片已移入画布回收站');
          })
          .catch((err) => { clearInProgress.current = false; setFeedback('⚠ 清空前保护失败，已取消清空：' + String((err && err.message) || err)); });
      };
      const exportTextRebuild = (blocks, openPhotoshop, selectedRegions, format) => {
        const current = projectRef.current;
        const requestScene = canvasLoadToken.current;
        const active = textRebuild;
        if (!active || active.busy) return;
        const regions = Array.isArray(selectedRegions) ? selectedRegions : (Array.isArray(active.selections) ? active.selections : []);
        // 字体值在数据层归一：识别来源（OCR/模型/旧会话）可能仍带着 PingFang
        // 等不可商用默认值，下拉框只在显示层掩盖它；不归一会让 PSD 拿到与
        // 界面所见不一致的字体。
        const normalizedBlocks = (blocks || []).map((item) => {
          const font = textRebuildFontValue(item);
          return { ...item, fontPostScript: font, fontFamily: font };
        });
        setTextRebuild({ ...active, busy: true, error: '' });
        fetch('/dsh-canvas/export-text-psd', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...current, format: format || 'psd', openPhotoshop: format === 'psd' ? openPhotoshop : false, openIllustrator: (format === 'svg' || format === 'ai') ? openPhotoshop !== false : undefined, elementId: active.elementId, name: active.name, imageData: active.dataURL, width: Number(active.width || 0), height: Number(active.height || 0), selection: regions.length === 1 ? regions[0] : null, selections: regions, blocks: normalizedBlocks, erasePrompt: active.erasePrompt || '', cleanBackground: true, openPhotoshop: openPhotoshop !== false })
        })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (requestScene !== canvasLoadToken.current) return;
            if (!result.ok || !result.data || !result.data.ok || !result.data.image) throw new Error(result.data && result.data.error || (format === 'psd' ? 'PSD 生成失败' : 'AI/SVG 生成失败'));
            const image = result.data.image;
            queuedDiskPaths.current.add(image.path);
            if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
            pendingRef.current.push({ ...image, explicit: true });
            flushPending();
            setTextRebuild(null);
            const cleanup = result.data.cleanedBackground ? ('；背景已由 ' + (result.data.cleanupEngine || 'image2') + ' 局部清理') : '；未完成背景清理，已保留原图';
            const suffix = format === 'svg' || format === 'ai'
              ? (result.data.ai
                  ? ('已生成原生 .ai（Illustrator 原生文字层，' + (result.data.texts || 0) + ' 个文字对象）')
                  : (result.data.illustrator ? ('已生成 SVG 并尝试用 Illustrator 打开（' + (result.data.texts || 0) + ' 个文字对象）') : ('已生成 SVG（' + (result.data.texts || 0) + ' 个文字对象，可在 Illustrator 中编辑文字）')))
              : (result.data.photoshop ? '已写入 Photoshop 文字层' : '已生成 PSD 草稿（文字层需在 Photoshop 中继续整理）');
            setFeedback('✓ ' + suffix + cleanup + '，文件已加入画布：' + image.name + (result.data.warning ? '；' + result.data.warning : ''));
          })
          .catch((err) => {
            if (requestScene !== canvasLoadToken.current) return;
            const raw = String((err && err.message) || err);
            // 长任务（image2 清洁底 + Adobe 脚本）常超 2 分钟，客户端连接可能被中途
            // 切断（Failed to fetch）：服务端仍会完成并把成品落盘，文件扫描会自动
            // 上画布。这不是生成失败——关掉对话框并明确提示，避免重复点击产出多份。
            const interrupted = /Failed to fetch|LoadFailed|networkerror|aborted/i.test(raw);
            if (interrupted) {
              setTextRebuild(null);
              setFeedback('⏳ 连接等待被中断，但任务仍在后台执行：完成后成品会自动加入画布和项目文件夹，请勿重复点击以免生成多份');
            } else {
              setTextRebuild((prev) => prev ? { ...prev, busy: false, error: '⚠ ' + (format === 'psd' ? 'PSD' : 'AI/SVG') + ' 生成失败：' + raw } : prev);
            }
          });
      };
      const detectTextRebuild = (selectedRegions) => {
        const active = textRebuild;
        if (!active || active.busy || active.loading) return;
        const regions = (Array.isArray(selectedRegions) ? selectedRegions : (active.selections || [])).filter((item) => item && Number(item.width || 0) >= 6 && Number(item.height || 0) >= 6).slice(0, 24);
        if (!regions.length) {
          setTextRebuild((prev) => prev ? { ...prev, error: '请先框选需要识别和移除的文字区域' } : prev);
          return;
        }
        const current = projectRef.current;
        const requestScene = canvasLoadToken.current;
        setTextRebuild((prev) => prev && prev.elementId === active.elementId
          ? { ...prev, loading: true, hasDetected: false, error: '', recognitionWarning: '', blocks: [], erasePrompt: '' }
          : prev);
        setFeedback('正在让当前聊天模型理解 ' + regions.length + ' 个文字选区…');
        const requestBody = { ...current, imageData: active.dataURL, name: active.name, crops: regions, ...(activeChatModelSelection || {}) };
        fetch('/dsh-canvas/ocr-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        })
          .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
          .then((result) => {
            if (requestScene !== canvasLoadToken.current) return;
            if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || 'OCR 识别失败');
            setTextRebuild((prev) => prev && prev.elementId === active.elementId
              ? { ...prev, loading: false, hasDetected: true, recognitionWarning: result.data.warning || '', tileCount: result.data.tileCount || 0, supplementedCount: result.data.supplementedCount || 0, blocks: Array.isArray(result.data.blocks) ? result.data.blocks : [], erasePrompt: result.data.erasePrompt || '', engine: result.data.engine || 'tesseract', width: Number(result.data.width || prev.width || 0), height: Number(result.data.height || prev.height || 0) }
              : prev);
            const engineLabel = result.data.engine === 'current-chat-model' ? ('当前聊天模型 ' + (result.data.model || '')) : '本地 OCR 兜底';
            setFeedback('✓ ' + engineLabel + ' 已理解选区内 ' + Number((result.data.blocks || []).length) + ' 个文字对象，请确认后执行' + (result.data.warning ? '；' + result.data.warning : ''));
          })
          .catch((err) => requestScene === canvasLoadToken.current && setTextRebuild((prev) => prev && prev.elementId === active.elementId
            ? { ...prev, loading: false, error: '⚠ OCR 失败：' + String((err && err.message) || err) }
            : prev));
      };
      const updateTextRebuildSelections = (regions) => {
        const normalized = (Array.isArray(regions) ? regions : []).filter((item) => item && Number(item.width || 0) >= 6 && Number(item.height || 0) >= 6).slice(0, 24);
        setTextRebuild((prev) => prev ? { ...prev, selection: normalized.length === 1 ? normalized[0] : null, selections: normalized } : prev);
      };
      const onFrameMessage = (event) => {
        const frame = frameRef.current;
        if (!frame || event.source !== frame.contentWindow) return;
        const d = event.data || {};
        const requestScene = canvasLoadToken.current;
        if (d.type === 'import-progress' || d.type === 'import-finished') {
          if (d.token !== requestScene || switchingProject.current) return;
          if (d.type==='import-progress') {
            setFeedback('');
            setImportProgress(prev=>({jobId:d.jobId,index:d.index,through:d.through||d.index,
              total:d.total,name:d.name,stopping:prev?.jobId===d.jobId && prev.stopping}));
          } else {
            setImportProgress(null);
            const failed = d.failed ? '，' + d.failed + ' 个失败\n' + d.examples.join('\n') : '';
            const skipped = d.ignored ? '，跳过 ' + d.ignored + ' 个重复、空白或不支持的文件' : '';
            setFeedback((failed || skipped ? '⚠ ' : '✓ ') + (d.stopped ? '已停止，' : '') +
              '已加入 ' + d.count + ' 个文件' + skipped + failed + (d.count===1 && !failed ? '，点选图片即可编辑' : ''));
          }
          return;
        }
        if (d.type === 'hint') {
          if (d.token === requestScene && typeof d.message==='string') setFeedback(d.message);
          return;
        }
        if (d.type === 'selection-menu-open' && d.token===requestScene) {
          setFeedback(value=>value.startsWith('⚠') ? value : '');
          return;
        }
        if (d.type === 'image-editor-visible') { setEditorVisible(!!d.visible); return; }
        if (d.type === 'automation-output-result') { liveBatch.current?.result(d); return; }
        if (d.type === 'open-adobe-original') {
          const current = projectRef.current;
          if (d.token !== requestScene || !current.project || switchingProject.current ||
              !['photoshop','illustrator'].includes(d.app) || !d.jobId) return;
          setFeedback('正在打开 Adobe 源稿…');
          adobeBridgeJson('/dsh-canvas/open-in-' + d.app, {
            project: current.project, cwd: current.cwd, originJobId: d.jobId
          }).then(({ok, data}) => {
            if (requestScene !== canvasLoadToken.current) return;
            if (!ok || !data.ok) throw new Error(data.error || '未找到源稿');
            setFeedback('已打开源稿，修改后可重新取' + (d.app === 'photoshop' ? '图层' : '对象'));
          }).catch(error => {
            if (requestScene === canvasLoadToken.current) setFeedback('⚠ ' + error.message);
          });
          return;
        }
        if (d.type === 'open-batch' && d.token === requestScene && Array.isArray(d.ids)) {
          syncSelection(d.ids);
          setLayeredImage(v => v ? { ...v, hidden: true } : null);
          closeMaterials(); setInitialOperation('flat_psd'); setAutomationOpen(true);
          return;
        }
        if (d.type === 'image-selection') {
          if (d.token === requestScene && Array.isArray(d.ids)) {
            setExportCount(d.objectCount ?? d.ids.length);
            imageStrip.current?.select(d.ids);
            syncSelection(d.ids);
            post({ type: 'automation-context-request', token: requestScene });
          }
          return;
        }
        if (d.type === 'choose-design-file') {
          if (d.token === requestScene && !switchingProject.current && projectRef.current.project && getMode()) pickDesign();
          return;
        }
        // 画布尚未就绪时创建占位被延后:移出待办,下一轮轮询(2s 后)自动重建,
        // 生成中的占位不会因为撞上画布冷启动窗口而丢失。
        if (d.type === 'chat-gen-placeholder-deferred' && d.id) {
          chatPendingRef.current = chatPendingRef.current.filter((id) => id !== d.id);
          return;
        }
        if (d.type === 'ready') {
          frameReady.current = true;
          setStatus('ready');
          pushDshTheme();
          if (!stateLoaded.current) {
            stateLoaded.current = true;
            const current = projectRef.current;
            if (current.project) {
              switchingProject.current = true;
              const ticket = projectSwitchToken.current;
              setSceneBusy(true);
              loadState(current.cwd, current.project).then((snap) => {
                if (ticket !== projectSwitchToken.current || current !== projectRef.current) return;
                if (snap) {
                  latestSnapshot.current = snap;
                  postSceneLoad(snap);
                } else {
                  throw new Error('未找到 canvas.json，请重新选择项目');
                }
              }).catch(error => {
                if (ticket !== projectSwitchToken.current) return;
                setSceneBusy(false); setStatus('error');
                setFeedback('⚠ ' + error.message);
              });
            } else {
              latestSnapshot.current = { elements: [], appState: { viewBackgroundColor: canvasDefaultBackground(), openMenu: null }, files: {} };
              setFeedback('请选择、新建或导入画布项目');
            }
          }
          flushPending();
        } else if (d.type === 'automation-context') {
          const current = projectRef.current;
          if (d.token !== requestScene || !current.project || !current.sessionId || switchingProject.current) return;
          selectionSeq.current = Math.max(Date.now(), selectionSeq.current + 1);
          fetch('/dsh-canvas/automation/context', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current,
            selectionSeq: selectionSeq.current, selectedIds: d.selectedIds || [], elements: d.elements || [], sceneStamp: d.sceneStamp, revision: Number(latestSnapshot.current?.dshMeta?.revision || 0) }) }).catch(() => {});
        } else if (d.type === 'automation-patch-result') {
          const record = automationCommandsRef.current.get(d.commandId); if (!record) return;
          clearTimeout(record.timer); automationCommandsRef.current.delete(d.commandId);
          const finish = error => fetch('/dsh-canvas/automation/canvas-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: d.commandId, sessionId: record.sessionId, sceneStamp: d.sceneStamp, ...(error ? { error } : {}) }) }).catch(() => {});
          if (d.error || projectRef.current.project !== record.project || !Array.isArray(d.snapshot?.elements)) { void finish(d.error || '项目已切换或快照无效，未保存调整'); return; }
          const snapshot = markCanvasChanged(d.snapshot, latestSnapshot.current || {}); latestSnapshot.current = snapshot;
          clearTimeout(saveTimer.current);
          queueStateSave(snapshot, projectRef.current.cwd, record.project).then(async value => {
            if (!value || !value.ok || value.stale) throw new Error('另一个窗口已修改画布，请重新读取对象');
            setFeedback('✓ 已调整指定画布对象'); await finish();
          }).catch(error => { setFeedback('⚠ ' + String(error.message || error)); void finish(String(error.message || error)); });
        } else if (d.type === 'size') {
          if (d.w < 100 || d.h < 100) console.error('canvas too small — tldraw CSS likely missing');
        } else if (d.type === 'snapshot-response') {
          const key = String(d.requestId || '');
          const resolve = snapshotWaiters.current.get(key);
          if (resolve) {
            snapshotWaiters.current.delete(key);
            let snapshot = d.snapshot || null;
            if (typeof snapshot === 'string') {
              try { snapshot = JSON.parse(snapshot); } catch (err) { snapshot = null; }
            }
            resolve(d.token && d.token !== canvasLoadToken.current ? null : mergeCanvasFiles(snapshot, latestSnapshot.current));
          }
        } else if (d.type === 'loaded') {
          if (d.token !== canvasLoadToken.current) return;
          switchingProject.current = false;
          setSceneBusy(false);
          // 水合会用 canvas.json 保存的旧背景色覆盖此前的主题推送；
          // 清空快照让定时器在下一拍重新推送 DSH 主题。
          lastPushedTheme.current = '';
          pushDshTheme();
          if (d.snapshot) {
            // loaded 只是“已恢复”的确认，不是一次用户编辑；保留从
            // canvas.json 读出的版本标记，避免把旧加载快照重新盖回项目。
            const loadedMeta = latestSnapshot.current && latestSnapshot.current.dshMeta;
            const restoredScene = mergeCanvasFiles(d.snapshot, latestSnapshot.current);
            latestSnapshot.current = loadedMeta && typeof loadedMeta === 'object'
              ? { ...restoredScene, dshMeta: loadedMeta }
              : restoredScene;
          }
          imageStrip.current?.update(latestSnapshot.current);
          videoBridge.current?.(latestSnapshot.current);
          const restored = latestSnapshot.current;
          setExportCount((restored?.elements || []).filter(e => !e.isDeleted && e.id !== 'dsh_theme_backdrop' && restored.appState?.selectedElementIds?.[e.id]).length);
          syncSelection((restored?.elements || []).filter(e => e.type === 'image' && !e.isDeleted && restored.appState?.selectedElementIds?.[e.id]).map(e => e.id));
          post({ type: 'automation-context-request', token: requestScene });
          if (projectRef.current.project) setFeedback('');
          flushPending();
          const staged = stagedDesign.current;
          stagedDesign.current = null;
          if (staged?.token === d.token && sameDesignTarget(staged.target,projectRef.current)) {
            setFeedback('正在导入 ' + staged.files.length + ' 个文件…');
            post({type:'import-images',token:d.token,files:staged.files});
          }
        } else if (d.type === 'diagnostic') {
          if (d.token !== canvasLoadToken.current) return;
          if (d.elements !== d.expected) { stagedDesign.current = null; setSceneBusy(false); setStatus('error'); }
          setFeedback('⚠ ' + (d.error || '画布仅恢复 ' + d.elements + '/' + d.expected + ' 个元素，请重新打开项目'));
        } else if (d.type === 'added') {
          setFeedback('✓ 已加入画布' + (d.name ? '：' + d.name : ''));
        } else if (d.type === 'rename-image') {
          const current = projectRef.current;
          pendingRenames.current.set(d.id, { oldPath: d.sourcePath || '', requestedName: d.newName || '' });
          fetch('/dsh-canvas/rename-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current, fileId: d.fileId, oldName: d.oldName, newName: d.newName, sourcePath: d.sourcePath || '' }) })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '重命名失败');
              if (projectRef.current !== current) return;
              const resultPath = result.data.sourcePath || result.data.path || d.sourcePath || '';
              // 先修补父页面缓存，再通知 iframe 更新 Excalidraw。这样
              // saveNow() 即使早于 iframe 的 changed 事件执行，也不会把旧源
              // 路径写回 canvas.json。
              if (latestSnapshot.current && Array.isArray(latestSnapshot.current.elements)) {
                latestSnapshot.current = {
                  ...latestSnapshot.current,
                  elements: latestSnapshot.current.elements.map((item) => item && item.id === d.id
                    ? { ...item, customData: { ...(item.customData || {}), dshFileName: result.data.name || d.newName, dshSourcePath: resultPath } }
                    : item)
                };
              }
              // 保留短暂保护窗口，覆盖“磁盘已改名、iframe 尚未收到
              // rename-result、项目轮询先返回”的最后一个竞态。
              pendingRenames.current.set(d.id, { oldPath: d.sourcePath || '', requestedName: d.newName || '', expiresAt: Date.now() + 5000 });
              setFeedback('✓ 图片已重命名：' + result.data.name);
              post({ type: 'rename-result', id: d.id, name: result.data.name, sourcePath: resultPath });
              latestSnapshot.current = markCanvasChanged(latestSnapshot.current, latestSnapshot.current);
              saveNow();
            })
            .catch((err) => { pendingRenames.current.delete(d.id); setFeedback('⚠ 图片重命名失败：' + String((err && err.message) || err)); });
        } else if (d.type === 'source-refreshed') {
          setFeedback('✓ 已同步源文件更新：' + String(d.name || '图片'));
        } else if (d.type === 'aspect-ratio-repaired') {
          setFeedback('✓ 已自动修复 ' + Number(d.count || 0) + ' 张 PSD 的显示比例');
        } else if (d.type === 'arranged') {
          const orderLabels = { name: '文件名', type: '文件类型', time: '修改时间', pixels: '图片尺寸', bytes: '文件大小' };
          setFeedback(d.count ? ('✓ 已按' + (orderLabels[d.order] || '文件名') + '整理 ' + d.count + ' 张图片' + (d.groups > 1 ? '，分成 ' + d.groups + ' 个格式区块' : '') + (d.tag ? '（仅整理标记图片）' : '')) : '画布中没有符合条件的可整理图片');
        } else if (d.type === 'tag-images') {
          setFeedback('✓ 已' + (d.color ? '更新 ' : '清除 ') + Number(d.count || 0) + ' 张图片的颜色标记');
        } else if (d.type === 'duplicated') {
          setFeedback('✓ 已在画布中复制 ' + Number(d.count || 0) + ' 张图片');
        } else if (d.type === 'deleted-selection') {
          // 删除操作会先于 Excalidraw 的常规 onChange 通知到达；优先使用
          // 删除事件携带的即时快照，并立刻刷新到项目文件，避免切聊天时复活。
          if (d.token !== requestScene || switchingProject.current) return;
          let deletedSnapshot = d.snapshot || null;
          if (typeof deletedSnapshot === 'string') {
            try { deletedSnapshot = JSON.parse(deletedSnapshot); } catch (err) { deletedSnapshot = null; }
          }
          if (deletedSnapshot && Array.isArray(deletedSnapshot.elements)) {
            const previous = latestSnapshot.current || {};
            latestSnapshot.current = markCanvasChanged(mergeCanvasFiles(deletedSnapshot,previous),previous);
            imageStrip.current?.update(latestSnapshot.current);
            videoBridge.current?.(latestSnapshot.current);
            syncSelection([]);
            setExportCount(0);
            post({ type: 'automation-context-request', token: requestScene });
          }
          void flushSave().catch(error => setFeedback('⚠ 未保存：' + error.message));
          const message = '✓ 已移除 ' + Number(d.count || 0) + ' 张图片';
          setRemoval({id:d.removalId,token:d.token,message});
          setFeedback(message);
        } else if (d.type === 'request-photoshop-edit') {
          const current = projectRef.current;
          setFeedback('正在 Photoshop 中打开链接图片…');
          fetch('/dsh-canvas/open-in-photoshop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...current, elementId: d.elementId, fileId: d.fileId, name: d.name, sourcePath: d.sourcePath, sourceKind: d.sourceKind, dataURL: d.dataURL })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (requestScene !== canvasLoadToken.current) return;
              if (!result.ok || !result.data || !result.data.ok || !result.data.image) throw new Error(result.data && result.data.error || 'Photoshop 打开失败');
              const image = result.data.image;
              queuedDiskPaths.current.add(image.path);
              if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
              post({ type: 'bind-managed', elementId: d.elementId, path: image.path, name: image.name, mtime: image.mtime, size: image.size, kind: image.kind, managed: image.managed });
              photoshopWatch.current = result.data.photoshopWatch || null;
              setFeedback('✓ 已在 Photoshop 打开' + (image.kind === 'psd' ? ' PSD 母版' : '链接图片') + '；保存后切回画布即自动检查更新');
            })
            .catch((err) => requestScene === canvasLoadToken.current && setFeedback('⚠ Photoshop 打开失败：' + String((err && err.message) || err)));
        } else if (d.type === 'request-illustrator-edit') {
          const current = projectRef.current;
          setFeedback('正在 Illustrator 中打开源文件…');
          fetch('/dsh-canvas/open-in-illustrator', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...current, elementId: d.elementId, name: d.name, sourcePath: d.sourcePath, sourceKind: d.sourceKind })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (requestScene !== canvasLoadToken.current) return;
              if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || 'Illustrator 打开失败');
              setFeedback('✓ 已在 Illustrator 打开' + (d.name ? '「' + d.name + '」' : '源文件') + '，保存后画布约 8 秒内更新');
            })
            .catch((err) => requestScene === canvasLoadToken.current && setFeedback('⚠ Illustrator 打开失败：' + String((err && err.message) || err)));
        } else if (d.type === 'request-bridge-return') {
          // 画布「→Ps / →Ai」：写入项目 ADOBE桥接/发件箱，由 PS/AI 的 DSH画布桥接 面板置入（adobe-bridge/PROTOCOL.md §4）。
          void requestAdobeBridgeReturn(projectRef.current, d, setFeedback);
        } else if (d.type === 'material-drag-start') {
          canvasMaterialDrag.current = Array.isArray(d.items) ? d.items.filter((item) => item && item.dataURL) : [];
          setMaterialDropActive(false);
        } else if (d.type === 'material-drag-end') {
          setTimeout(() => { canvasMaterialDrag.current = []; setMaterialDropActive(false); }, 1200);
        } else if (d.type === 'save-to-materials') {
          latestMaterialSave.current(d.items || [], d.source === 'context-menu' ? '右键所选图片已加入当前素材库' : '画布所选图片已加入当前素材库')
            .catch((err) => setFeedback('⚠ 加入当前素材库失败：' + String(err.message || err)));
        } else if (d.type === 'request-layered-image') {
          if (!projectRef.current.project && !projectRef.current.cwd) { setFeedback('请先打开画布项目'); return; }
          setLayeredImage(previous => previous && previous.hidden && previous.data.elementId === d.elementId && previous.data.imageData === (d.imageData || '') && previous.project.project === projectRef.current.project && previous.project.cwd === projectRef.current.cwd
            ? { ...previous, hidden: false }
            : { key: Date.now(), project: { ...projectRef.current }, data: { elementId: d.elementId, name: d.name || '画布图片.png', imageData: d.imageData || '' } });
        } else if (d.type === 'request-text-rebuild') {
          const base = { elementId: d.elementId, name: d.name || '当前图片', dataURL: d.imageData || '', loading: false, busy: false, hasDetected: false, blocks: [], erasePrompt: '', selection: null, selections: [], width: 0, height: 0, error: '' };
          setTextRebuild(base);
          setFeedback('');
        } else if (d.type === 'request-text-rebuild-export') {
          const current = projectRef.current;
          const active = textRebuild;
          if (!active || active.busy) return;
          setTextRebuild({ ...active, busy: true, error: '' });
          fetch('/dsh-canvas/export-text-psd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...current, elementId: active.elementId, name: active.name, imageData: active.dataURL, width: Number(active.width || 0), height: Number(active.height || 0), selection: active.selection || null, selections: Array.isArray(active.selections) ? active.selections : [], blocks: d.blocks || [], erasePrompt: active.erasePrompt || '', cleanBackground: true, openPhotoshop: d.openPhotoshop !== false })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (requestScene !== canvasLoadToken.current) return;
              if (!result.ok || !result.data || !result.data.ok || !result.data.image) throw new Error(result.data && result.data.error || 'PSD 生成失败');
              const image = result.data.image;
              queuedDiskPaths.current.add(image.path);
              if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
              pendingRef.current.push({ ...image, explicit: true });
              flushPending();
              setTextRebuild(null);
              const cleanup = result.data.cleanedBackground ? ('；背景已由 ' + (result.data.cleanupEngine || 'image2') + ' 局部清理') : '；未完成背景清理，已保留原图';
              const suffix = result.data.photoshop ? '已写入 Photoshop 文字层' : '已生成 PSD 草稿（文字层需在 Photoshop 中继续整理）';
              setFeedback('✓ ' + suffix + cleanup + '，文件已加入画布：' + image.name + (result.data.warning ? '；' + result.data.warning : ''));
            })
            .catch((err) => {
              if (requestScene !== canvasLoadToken.current) return;
              const raw = String((err && err.message) || err);
              // 同上：连接中断 ≠ 生成失败，服务端会完成并自动上画布。
              const interrupted = /Failed to fetch|LoadFailed|networkerror|aborted/i.test(raw);
              if (interrupted) {
                setTextRebuild(null);
                setFeedback('⏳ 连接等待被中断，但任务仍在后台执行：完成后成品会自动加入画布和项目文件夹，请勿重复点击以免生成多份');
              } else {
                setTextRebuild((prev) => prev ? { ...prev, busy: false, error: '⚠ PSD 生成失败：' + raw } : prev);
              }
            });
        } else if (d.type === 'request-remove-background') {
          const current = projectRef.current;
          const origin = canvasLoadToken.current;
          if (removeProgressTimer.current) {
            const message = '已有去背景任务正在进行，请稍候…';
            post({ type: 'image-remove-bg-error', requestId: d.requestId, placeholderId: d.placeholderId, elementId: d.elementId, message });
            setFeedback(message);
            return;
          }
          const jobId = 'bg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
          const progressUrl = '/dsh-canvas/remove-background-progress?cwd=' + encodeURIComponent(current.cwd || '') + '&project=' + encodeURIComponent(current.project || '') + '&jobId=' + encodeURIComponent(jobId);
          const updateProgress = (progress) => {
            if (!progress || removeProgressTimer.current !== timer || origin !== canvasLoadToken.current) return;
            setRemoveProgress(progress);
            post({ type: 'placeholder-progress', placeholderId: d.placeholderId, percent: progress.percent, stage: progress.stage, message: progress.message });
            if (progress.stage !== 'complete' && progress.stage !== 'error') setFeedback(String(progress.message || '本地去背景处理中…'));
          };
          setRemoveProgress({ ok: true, jobId, stage: 'starting', message: '正在启动本地 rembg…', percent: 1 });
          setFeedback('正在准备本地去背景…');
          const timer = removeProgressTimer.current = window.setInterval(() => {
            fetch(progressUrl, { cache: 'no-store' })
              .then((r) => r.json())
              .then(updateProgress)
              .catch(() => {});
          }, 700);
          fetch('/dsh-canvas/remove-background', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...current, jobId, elementId: d.elementId, fileId: d.fileId, name: d.name, imageData: d.imageData, imagePath: d.imagePath })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '本地去背景失败');
              if (removeProgressTimer.current !== timer) return;
              clearInterval(timer);
              removeProgressTimer.current = null;
              if (origin !== canvasLoadToken.current) { setRemoveProgress(null); return; }
              setRemoveProgress({ ok: true, jobId, stage: 'complete', message: '去背景完成', percent: 100 });
              if (result.data.image && result.data.image.path) {
                queuedDiskPaths.current.add(result.data.image.path);
                if (knownDiskPaths.current) knownDiskPaths.current.add(result.data.image.path);
              }
              post({ type: 'image-remove-bg-result', requestId: d.requestId, placeholderId: d.placeholderId, elementId: d.elementId, ...result.data });
              setFeedback('✓ 去背景完成（rembg ' + (result.data.model || 'birefnet-general-lite') + '），已生成透明 PNG');
              window.setTimeout(() => setRemoveProgress(progress => progress?.jobId === jobId ? null : progress), 1600);
            })
            .catch((err) => {
              if (removeProgressTimer.current !== timer) return;
              clearInterval(timer);
              removeProgressTimer.current = null;
              if (origin !== canvasLoadToken.current) { setRemoveProgress(null); return; }
              const message = String((err && err.message) || err);
              setRemoveProgress({ ok: false, jobId, stage: 'error', message, percent: null });
              post({ type: 'image-remove-bg-error', requestId: d.requestId, placeholderId: d.placeholderId, elementId: d.elementId, message });
              setFeedback('⚠ 去背景失败：' + message);
              window.setTimeout(() => setRemoveProgress(progress => progress?.jobId === jobId ? null : progress), 5000);
            });
        } else if (d.type === 'request-vectorize') {
          const current = projectRef.current;
          const origin = canvasLoadToken.current;
          setFeedback('正在分析图片复杂度并选择本地矢量化程序…');
          fetch('/dsh-canvas/vectorize-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...current, elementId: d.elementId, fileId: d.fileId, name: d.name, imageData: d.imageData, imagePath: d.imagePath, backend: d.backend || 'auto', vectorMode: d.vectorMode || 'flat' })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (origin !== canvasLoadToken.current) return;
              if (!result.ok || !result.data || !result.data.ok || !result.data.image) throw new Error(result.data && result.data.error || '本地矢量化失败');
              const image = result.data.image;
              queuedDiskPaths.current.add(image.path);
              if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
              post({ type: 'image-vectorized-result', requestId: d.requestId, elementId: d.elementId, ...result.data });
              const complexity = result.data.complexity && result.data.complexity.class ? '（' + result.data.complexity.class + '）' : '';
              const modeLabel = result.data.vectorMode === 'flat' ? '结构化模式' : (result.data.vectorMode === 'silhouette' ? '轮廓模式' : '全量模式');
              const quality = result.data.quality || {};
              const qualityLabel = quality.pathCount ? '（' + quality.pathCount + ' 条路径）' : '';
              const qualityWarning = Array.isArray(quality.warnings) && quality.warnings.length ? '；' + quality.warnings[0] : '';
              setFeedback('✓ 已用 ' + modeLabel + ' + ' + String(result.data.backend || '本地程序') + ' 生成 SVG' + complexity + qualityLabel + '，已加入画布' + qualityWarning);
            })
            .catch((err) => origin === canvasLoadToken.current && setFeedback('⚠ 转矢量失败：' + String((err && err.message) || err)));
        } else if (d.type === 'import-external-file') {
          if (d.token && d.token !== requestScene) return;
          // 外部拖入是用户明确操作，允许导入；普通 agent 工具结果不会发送此消息。
          if (d.explicit !== true) {
            setFeedback('已忽略非用户发起的文件导入');
            return;
          }
          const current = projectRef.current;
          if (!current.project) {
            if (d.requestId) post({type:'design-preview',requestId:d.requestId,token:requestScene,error:'请先打开画布项目'});
            else setFeedback('请先打开项目，再导入设计稿');
            return;
          }
          // Reserve these writes before the directory watcher can see any of
          // their files. Only one large upload is held in the host at a time.
          const pending = Symbol('source import');
          materializingImages.current.add(pending);
          importQueue.current = importQueue.current.then(async () => {
            if (requestScene !== canvasLoadToken.current) return;
            if (!d.requestId) setFeedback('正在导入 ' + String(d.name || '文件') + ' 并生成预览…');
            const binary = d.kind === 'psd' && d.file instanceof Blob;
            if (binary && (!d.file.size || d.file.size > 128 * 1024 * 1024)) throw new Error('源文件为空或超过 128MB');
            const headers = binary ? {
              'Content-Type': 'application/octet-stream',
              'X-Canvas-PSD': encodeURIComponent(JSON.stringify({ cwd: current.cwd, project: current.project, name: d.name, size: d.file.size }))
            } : { 'Content-Type': 'application/json' };
            const response = await fetch('/dsh-canvas/import-file', {
              method: 'POST', headers,
              body: binary ? d.file : JSON.stringify({ ...current, sourcePath: d.sourcePath || '', name: d.name || '', kind: d.kind || '', dataURL: d.dataURL || '' })
            });
            const result = await response.json();
            if (requestScene !== canvasLoadToken.current) return;
            if (!response.ok || !result?.ok || !result.image) throw new Error(result?.error || '文件导入失败');
            const image = result.image;
            autoAddBaseline.current?.add(image.path);
            queuedDiskPaths.current.add(image.path);
            knownDiskPaths.current?.add(image.path);
            if (d.requestId) {
              post({type:'design-preview',requestId:d.requestId,token:requestScene,image});
              return;
            }
            pendingRef.current.push({ ...image, explicit: true, uniqueSource: true });
            flushPending();
            setFeedback('✓ 已导入 ' + image.name + '，画布会随文件修改自动刷新');
          }).catch(err => {
            if (requestScene !== canvasLoadToken.current) return;
            if (d.requestId) post({type:'design-preview',requestId:d.requestId,token:requestScene,error:String(err.message||err)});
            else setFeedback('⚠ 导入文件失败：' + String(err.message || err));
          }).finally(() => materializingImages.current.delete(pending));
        } else if (d.type === 'request-image-edit') {
          const current = projectRef.current;
          // 引擎路由由画布图像引擎设置决定（dsh-codex 或 api），这里只如实显示当前选中的引擎。
          fetch('/dsh-canvas/image-settings').then((r) => r.json()).then((s) => (s && s.engine) || '').catch(() => '').then((engineName) => {
            if (requestScene !== canvasLoadToken.current) return;
            const via = engineName === 'api' ? 'image2 API' : engineName === 'dsh-codex' ? 'Codex' : '图像引擎';
            setFeedback((d.mode === 'erase' ? '智能擦除' : '图片编辑') + '处理中：使用 ' + via + '（不占用聊天上下文）…');
          });
          fetch('/dsh-canvas/edit-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(20 * 60 * 1000),
            body: JSON.stringify({ ...current, elementId: d.elementId, fileId: d.fileId, name: d.name, imageData: d.imageData, imagePath: d.imagePath, editRootPath: d.editRootPath, editHistory: d.editHistory, editDepth: d.editDepth, mode: d.mode, prompt: d.prompt, maskData: d.maskData, width: d.width, height: d.height })
          })
            .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
            .then((result) => {
              if (requestScene !== canvasLoadToken.current) return;
              if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '图片编辑失败');
              if (result.data.image && result.data.image.path) {
                queuedDiskPaths.current.add(result.data.image.path);
                if (knownDiskPaths.current) knownDiskPaths.current.add(result.data.image.path);
              }
              post({ type: 'image-edit-result', requestId: d.requestId, placeholderId: d.placeholderId, elementId: d.elementId, ...result.data });
              const engineLabel = result.data.engine === 'api' ? 'image2 API' : result.data.engine === 'dsh-codex' ? 'Codex' : String(result.data.engine || '');
              setFeedback('✓ ' + (d.mode === 'erase' ? '智能擦除' : '图片编辑') + '完成（' + engineLabel + '），已生成新图');
            })
            .catch((err) => {
              if (requestScene !== canvasLoadToken.current) return;
              const message = String((err && err.message) || err);
              post({ type: 'image-edit-error', requestId: d.requestId, placeholderId: d.placeholderId, elementId: d.elementId, message, retryItem: { mode: d.mode, id: d.elementId, fileId: d.fileId, name: d.name, dataURL: d.imageData, width: d.width, height: d.height, sourcePath: d.imagePath, editRootPath: d.editRootPath, editHistory: d.editHistory, editDepth: d.editDepth, prompt: d.prompt, maskData: d.maskData, retryToken: Date.now() } });
              setFeedback('⚠ 图片编辑失败：' + message);
            });
        } else if (d.type === 'image-edit-added') {
          setFeedback('✓ 新图片已加入画布：' + String(d.name || '编辑结果'));
        } else if (d.type === 'request-send-selection-item') {
          if (d.token && d.token !== requestScene) return;
          if (d.image && d.image.dataURL) {
            window.dispatchEvent(new CustomEvent('dsh-canvas:attach-selection', {
              detail: { images: [d.image], batchId: d.batchId || '', index: Number(d.index || 1), total: Number(d.total || 1) }
            }));
            if (!frame.closest('.cw-full')) setFeedback('✓ 正在发送图片到聊天输入框：' + Number(d.index || 1) + '/' + Number(d.total || 1));
          } else {
            setFeedback('⚠ 第 ' + Number(d.index || 1) + ' 张所选图片无法读取');
          }
        } else if (d.type === 'request-send-selection') {
          // 优先使用 iframe 从当前 Excalidraw 实例直接读取的数据。旧逻辑仅凭
          // element id 查询节流后的 latestSnapshot，刚导入、刚刷新 PSD 或切换
          // 项目时快照可能尚未带上 files，导致“发送至聊天”无响应。
          let images = Array.isArray(d.images) ? d.images.filter((item) => item && item.dataURL) : [];
          if (!images.length) {
            const ids = new Set(Array.isArray(d.ids) ? d.ids : []);
            const snap = latestSnapshot.current || {};
            const imageEls = (snap.elements || []).filter((item) => item && item.type === 'image' && !item.isDeleted && ids.has(item.id));
            images = imageEls.map((item, index) => {
              const selectedFile = snap.files && snap.files[item.fileId];
              const fileName = item.customData && item.customData.dshFileName;
              return selectedFile && selectedFile.dataURL ? { dataURL: selectedFile.dataURL, name: fileName || ('canvas-selection-' + (index + 1) + '-' + String(item.id).slice(-6)) } : null;
            }).filter(Boolean);
          }
          if (images.length) {
            window.dispatchEvent(new CustomEvent('dsh-canvas:attach-selection', { detail: { images } }));
            setFeedback('✓ 已发送 ' + images.length + ' 张到聊天输入框');
          } else {
            setFeedback('⚠ 所选图片暂时无法读取，请稍后重试');
          }
        } else if (d.type === 'chat-gen-resolve-failed' && d.path) {
          // 占位替换失败(占位被删/画布重载等):立即把成图按兜底路径放上画布
          // (沿用聊天生图的排列位置 + 240 盒装,与其它生成图同规格),不再等文件扫描慢半拍地救回。
          dispatchGeneratedToCanvas(String(d.path));
          setFeedback('⚠ ' + (d.message || '占位替换失败') + '，成图已重新加入画布');
        } else if (d.type === 'object-png-copied') {
          setFeedback('✓ ' + (d.message || '已复制对象 PNG 原图'));
        } else if (d.type === 'chat-gen-soft-error') {
          // 聊天生图占位/上画布的可恢复失败:只提示,不打成全局「加载失败」
          setFeedback('⚠ ' + (d.message || '聊天生图未能上画布'));
        } else if (d.type === 'error') {
          if (d.token && d.token !== canvasLoadToken.current) return;
          if (!frameReady.current || /^恢复画布失败/.test(d.message || '')) { setSceneBusy(false); setStatus('error'); }
          setFeedback('⚠ ' + (d.message || 'iframe 错误'));
          console.error('canvas iframe error:', d.message);
        } else if (d.type === 'changed') {
          if (switchingProject.current) return;
          if (!d.token || d.token !== canvasLoadToken.current) { console.warn('[canvas] 丢弃跨场景迟到 changed，token 不匹配'); return; }
          const previous = latestSnapshot.current || {};
          // files 增量合并：iframe 的 changed 快照只带 usedFileIds 与新增/变化
          // 文件，与父层已有 files 按“在用集合”合并成完整文件表；旧版全量
          // 快照（无 usedFileIds 字段）保持原行为兼容。删除图片时 usedFileIds
          // 不再包含其 fileId，合并结果自动收缩，与旧全量语义一致。
          const incomingSnapshot = d.snapshot || {};
          // 选中、平移、切换主题会触发 onChange。只更新内存视图，避免无编辑时反复写盘或抢占版本。
          if (isCanvasViewChange(incomingSnapshot, previous)) {
            latestSnapshot.current = { ...previous, appState: incomingSnapshot.appState };
            return;
          }
          if (!Array.isArray(incomingSnapshot.usedFileIds)) {
            // 旧版全量快照兼容 + 防清空守卫：任何"存活图片元素"的 fileId 若在
            // incoming.files 中缺失（如还原失败/部分场景），一律从 previous.files
            // 补齐——文件表只允许因元素被删除而收缩，不允许因数据缺失而收缩。
            const prevFiles = previous.files || {};
            const incFiles = incomingSnapshot.files || {};
            let filled = false;
            (incomingSnapshot.elements || []).forEach((item) => {
              if (!item || item.type !== 'image' || item.isDeleted || !item.fileId) return;
              if (!incFiles[item.fileId] && prevFiles[item.fileId]) { incFiles[item.fileId] = prevFiles[item.fileId]; filled = true; }
            });
            if (filled) incomingSnapshot.files = incFiles;
          }
          const snap = markCanvasChanged(mergeCanvasFiles(incomingSnapshot, previous), previous);
          setRemoval(null);
          setFeedback(v=>v.startsWith('✓ 已移除 ')?'':v);
          const previousLive = (previous.elements || []).filter((item) => item && item.type === 'image' && !item.isDeleted);
          const liveImages = (snap.elements || []).filter((item) => item && item.type === 'image' && !item.isDeleted);
          const liveIds = new Set(liveImages.map((item) => item.id));
          const nextLivePaths = new Set(liveImages.map((item) => item.customData && item.customData.dshSourcePath).filter(Boolean));
          const removed = previousLive.filter((item) => !liveIds.has(item.id));
          if (removed.length && !clearInProgress.current) scheduleRemovedImages(removed, nextLivePaths);

          const projectPath = currentProjectPath();
          const assetsRoot = projectPath ? projectPath.replace(/[\\/]+$/, '') + '/assets' : '';
          const seenPaths = new Set();
          const seenFiles = new Set();
          for (const item of liveImages) {
            const pendingTimer = pendingArchiveTimers.current.get(item.id);
            if (pendingTimer) { clearTimeout(pendingTimer); pendingArchiveTimers.current.delete(item.id); }
            const custom = item.customData || {};
            const path = custom.dshSourcePath || '';
            const sourceKind = String(custom.dshSourceKind || '').toLowerCase();
            const sourceExtMatch = String(path).toLowerCase().match(/\.([a-z0-9]+)$/);
            const sourceExt = sourceExtMatch ? sourceExtMatch[1] : '';
            const isDocumentSource = ['svg', 'pdf', 'ai', 'psd'].indexOf(sourceKind) >= 0 || ['svg', 'pdf', 'ai', 'psd'].indexOf(sourceExt) >= 0;
            const fileDataURL = snap.files && snap.files[item.fileId] && snap.files[item.fileId].dataURL || '';
            const fileMimeMatch = String(fileDataURL).match(/^data:([^;]+)/i);
            const fileMime = fileMimeMatch ? String(fileMimeMatch[1]).toLowerCase() : '';
            const isRasterFile = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'].indexOf(fileMime) >= 0;
            const duplicate = (path && seenPaths.has(path)) || (item.fileId && seenFiles.has(item.fileId));
            const needsManagedFile = custom.dshManaged === true && (!path || !canvasPathWithin(assetsRoot, path));
            const archived = archivedImages.current.get(item.id);
            if (archived) {
              restoreArchivedElement(item, archived);
            } else if (!isDocumentSource && isRasterFile && (duplicate || needsManagedFile)) {
              // SVG/PDF/AI 的 file.dataURL 是预览或矢量内容，不是栅格图片；
              // 不能再送进 materialize-image 的栅格解码器，否则会报“图片数据无效”。
              // 这些源文件已经由导入/矢量化流程落在项目 assets 中，直接保留源路径。
              materializeElement(item, snap.files && snap.files[item.fileId], duplicate);
            }
            if (path) seenPaths.add(path);
            if (item.fileId) seenFiles.add(item.fileId);
          }
          latestSnapshot.current = snap;
          imageStrip.current?.update(snap);
          videoBridge.current?.(snap);
          if (clearInProgress.current && !liveImages.length) clearInProgress.current = false;
          // 删除必须立即进入写入队列；仅靠 1.5 秒防抖会给切换聊天/卸载
          // 留出窗口，导致另一个聊天读到删除前的旧快照。
          const previousIds = new Set(previousLive.map(e => e.id));
          const delivered = liveImages.some(e => e.customData?.dshAutomationOutputId && !previousIds.has(e.id));
          if (removed.length || delivered) saveNow();
          else scheduleSave();
        } else if (d.type === 'exported') {
          if (d.dataUrl) {
            const a = document.createElement('a');
            a.href = d.dataUrl;
            a.download = d.name || '对象.png';
            document.body.appendChild(a);
            a.click();
            a.remove();
            if (d.index + 1 === d.total) setFeedback('✓ 已请求下载 ' + d.total + ' 个 PNG 文件');
          } else if (d.error && d.error !== 'empty') {
            console.error('canvas export failed:', d.error);
          }
        }
      };

      React.useEffect(() => {
        const onAdd = (e) => {
          const detail = e.detail || {};
          if (!detail.url || detail.explicit !== true || detail.token !== CANVAS_ADD_TOKEN) return;
          setMode(true);
          if (!projectRef.current.project) {
            setFeedback('请先新建或切换画布项目，再加入图片');
            return;
          }
          pendingRef.current.push(detail);
          flushPending();
          // 手动/菜单加入成功进入队列时同样清一次失败占位(自动上画布关闭时,
          // 换渠道重试的图靠菜单手动加入,失败卡此时也应退场)。
          clearFailedChatPlaceholders();
        };
        window.addEventListener('dsh-canvas:add-image', onAdd);
        const openProjectListRef = { current: null };
        const onProjectPick = () => { if (openProjectListRefHolder.current) openProjectListRefHolder.current(); };
        const onProjectNew = () => { setMoreMenuOpen(false); startProject(); };
        const onProjectDismiss = () => {
          const current = projectRef.current || {};
          chatProjectAskedRef.current = { sessionId: current.sessionId || '', dismissed: true };
          window.__dshCanvasGenAskState = '';
          window.dispatchEvent(new CustomEvent('dsh-canvas:gen-state', { detail: { show: false } }));
        };
        window.addEventListener('dsh-canvas:project-pick', onProjectPick);
        window.addEventListener('dsh-canvas:project-new', onProjectNew);
        window.addEventListener('dsh-canvas:project-dismiss', onProjectDismiss);
        const onProjectContext = (event) => {
          // 会话切换会重新挂载聊天输入区，即使 cwd 未变也必须重新测量分栏。
          notifySplitLayout();
          const cwd = event.detail && typeof event.detail.cwd === 'string' ? event.detail.cwd : '';
          const sessionId = event.detail && event.detail.sessionId ? String(event.detail.sessionId) : '';
          if (!cwd) return;
          const current = projectRef.current;
          if (current.cwd === cwd && current.sessionId === sessionId) return;
          const ticket = ++projectSwitchToken.current;
          stagedDesign.current = null;
          setGuideOpen(false);
          setProjectDialog(null);
          setProjectSearch('');
          const project = chosenProject(cwd, sessionId, !current.cwd && !current.sessionId);
          if (project) {
            // On startup a moved or missing project must not leave the
            // picker without a workspace. Only bind the actual canvas after
            // loading it, and never replace a live board with a blank one.
            if (!current.project) {
              projectRef.current = { cwd, sessionId, project: '' };
              setProjectInfo(projectRef.current);
            }
            loadProject({ cwd, sessionId, project }, true);
            return;
          }
          clearTimeout(saveTimer.current);
          const preserve = latestSnapshot.current && current.project ? flushSave() : Promise.resolve();
          // 即使目标聊天没有绑定项目，也必须等当前项目写入完成后再清空界面。
          // 否则用户马上切回原聊天时，loadState 可能先读到删除前的旧快照。
          Promise.resolve(preserve).then(() => {
            // 保存期间可能又切回了原聊天；过期的清空动作不能覆盖当前画布。
            if (ticket !== projectSwitchToken.current || activeChatCwd !== cwd || activeChatSessionId !== sessionId) return;
            const emptySnapshot = { elements: [], appState: { viewBackgroundColor: canvasDefaultBackground(), openMenu: null }, files: {} };
            projectRef.current = { cwd, sessionId, project: '' };
            setProjectInfo({ cwd, sessionId, project: '' });
            latestSnapshot.current = emptySnapshot;
            switchingProject.current = true;
            postSceneLoad(emptySnapshot);
            setFeedback('');
          }).catch(err => setFeedback('⚠ 未切换，当前画布保存失败：' + err.message));
        };
        window.addEventListener('dsh-canvas:project-context', onProjectContext);
        window.addEventListener('message', onFrameMessage);
        // 不依赖两个独立 React 插槽的 effect 执行先后；画布晚挂载时主动补领当前会话上下文。
        if (activeChatCwd) onProjectContext({ detail: { cwd: activeChatCwd, sessionId: activeChatSessionId } });
        return () => {
          window.removeEventListener('dsh-canvas:add-image', onAdd);
          window.removeEventListener('dsh-canvas:project-pick', onProjectPick);
          window.removeEventListener('dsh-canvas:project-new', onProjectNew);
          window.removeEventListener('dsh-canvas:project-dismiss', onProjectDismiss);
          window.removeEventListener('dsh-canvas:project-context', onProjectContext);
          window.removeEventListener('message', onFrameMessage);
          clearTimeout(saveTimer.current);
          clearInterval(removeProgressTimer.current);
          removeProgressTimer.current = null;
          saveQueued.current = false;
          for (const timer of pendingArchiveTimers.current.values()) clearTimeout(timer);
          pendingArchiveTimers.current.clear();
        };
      }, []);

      React.useEffect(() => {
        if (!on) return undefined;
        let disposed = false;
        let pollTimer = 0;
        let activeController = null;
        // Require two consecutive direct checks for the same binding. A save can
        // temporarily unlink the old file just before the replacement is ready.
        let previousMissing = new Map();
        knownDiskPaths.current = null;
        autoAddBaseline.current = null;
        queuedDiskPaths.current.clear();
        const scheduleNext = () => {
          clearTimeout(pollTimer);
          pollTimer = 0;
          if (disposed || document.visibilityState !== 'visible' || !currentProjectPath()) return;
          pollTimer = setTimeout(() => {
            pollTimer = 0;
            syncProjectFiles();
          }, PROJECT_SYNC_INTERVAL);
        };
        const syncProjectFiles = () => {
          clearTimeout(pollTimer);
          pollTimer = 0;
          if (disposed || document.visibilityState !== 'visible') return;
          if (projectSyncBusy.current || clearInProgress.current) { scheduleNext(); return; }
          const current = projectRef.current;
          if (!currentProjectPath()) return;
          const snapshot = latestSnapshot.current || {};
          const liveImages = (snapshot.elements || []).filter((item) => item && item.type === 'image' && !item.isDeleted);
          const projectRoot = currentProjectPath();
          // Chat images initially point at an archive excluded from the folder scan.
          // During materialization the same element is rebound to its assets copy.
          const isScanExcluded = (path) => canvasPathWithin(projectRoot + '/outputs/图片拆层', path)
            || canvasPathWithin(projectRoot + '/DSH聊天生成图片', path);
          const sourceElements = [];
          const externalSourceElements = [];
          for (const item of liveImages) {
            const path = item.customData?.dshSourcePath;
            if (!path || materializingImages.current.has(item.id)) continue;
            if (canvasPathWithin(projectRoot, path) && !isScanExcluded(path)) sourceElements.push(item);
            else externalSourceElements.push(item);
          }
          const scanToken = canvasLoadToken.current;
          const scanIsCurrent = () => !disposed && scanToken === canvasLoadToken.current && currentProjectPath() === projectRoot;
          const liveSources = () => new Map((latestSnapshot.current?.elements || [])
            .filter(item => item && item.type === 'image' && !item.isDeleted).map(item => [item.id, item]));
          const lastMissing = previousMissing;
          const nextMissing = new Map();
          previousMissing = nextMissing;
          const confirmedMissing = (source) => {
            const key = JSON.stringify([scanToken, projectRoot, source.fileId, source.customData.dshSourcePath]);
            nextMissing.set(source.id, key);
            return lastMissing.get(source.id) === key;
          };
          const sameSource = (original, live) => {
            const pending = pendingRenames.current.get(original.id);
            if (pending?.expiresAt && pending.expiresAt <= Date.now()) pendingRenames.current.delete(original.id);
            const item = live.get(original.id);
            return item && original.fileId === item.fileId && !materializingImages.current.has(item.id)
              && item.customData?.dshSourcePath === original.customData.dshSourcePath && !pendingRenames.current.has(item.id);
          };
          const sourcePaths = new Set(sourceElements.map((item) => item.customData.dshSourcePath));
          for (const path of sourcePaths) queuedDiskPaths.current.delete(path);
          projectSyncBusy.current = true;
          activeController = new AbortController();
          const requestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(current), signal: activeController.signal };
          const collectPhotoshopOutputs = () => {
            const watch = photoshopWatch.current;
            if (!watch || !watch.directory) return Promise.resolve();
            return fetch('/dsh-canvas/photoshop-outputs', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...current, directory: watch.directory, baseline: watch.baseline || [] }),
              signal: activeController && activeController.signal
            }).then((r) => r.json()).then((checked) => {
              if (disposed || !checked || !checked.ok || !Array.isArray(checked.outputs)) return;
              const projectRoot = currentProjectPath();
              const linkedPaths = new Set(((latestSnapshot.current && latestSnapshot.current.elements) || []).filter((item) => item && item.type === 'image' && !item.isDeleted).map((item) => item.customData && item.customData.dshSourcePath).filter(Boolean));
              checked.outputs.forEach((output) => {
                // Existing linked PSDs are refreshed by refresh-source above.
                // This watcher is only responsible for a new Photoshop Save As
                // result, otherwise saving an already-linked PSD would duplicate it.
                if (!output || !output.path || linkedPaths.has(output.path) || queuedDiskPaths.current.has(output.path)) return;
                queuedDiskPaths.current.add(output.path);
                // Update the baseline immediately so the same Save As result is
                // never enqueued twice while its preview is loading.
                const baseline = Array.isArray(watch.baseline) ? watch.baseline : [];
                const previous = baseline.find((item) => item && item.path === output.path);
                if (previous) { previous.mtime = output.mtime; previous.size = output.size; }
                else baseline.push({ path: output.path, mtime: output.mtime, size: output.size });
                watch.baseline = baseline;
                if (canvasPathWithin(projectRoot, output.path)) {
                  pendingRef.current.push({ ...output, explicit: true });
                  flushPending();
                  setFeedback('✓ Photoshop 新建/保存的 PSD 已加入画布：' + output.name);
                  return;
                }
                fetch('/dsh-canvas/import-file', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ ...current, sourcePath: output.path, name: output.name, kind: 'psd' })
                }).then((r) => r.json().then((data) => ({ ok: r.ok, data }))).then((result) => {
                  if (!result.ok || !result.data || !result.data.ok || !result.data.image) throw new Error(result.data && result.data.error || 'PSD 导入失败');
                  const image = result.data.image;
                  queuedDiskPaths.current.add(image.path);
                  if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
                  pendingRef.current.push({ ...image, explicit: true });
                  flushPending();
                  setFeedback('✓ Photoshop 新建/保存的 PSD 已加入画布：' + image.name);
                }).catch((err) => {
                  queuedDiskPaths.current.delete(output.path);
                  setFeedback('⚠ Photoshop PSD 同步失败：' + String((err && err.message) || err));
                });
              });
            });
          };
          fetch('/dsh-canvas/project-files', requestInit)
            .then((r) => r.json())
            .then(async (result) => {
              if (!scanIsCurrent() || !result || !result.ok || !Array.isArray(result.images)) return;
              const live = liveSources();
              const filesByPath = new Map(result.images.map((item) => [item.path, item]));
              const diskPaths = new Set(filesByPath.keys());
              for (const path of [...queuedDiskPaths.current]) if (!diskPaths.has(path)) queuedDiskPaths.current.delete(path);
              const updates = new Map();
              const missingIds = [];
              for (const element of sourceElements) {
                const source = element.customData || {};
                if (!sameSource(element, live)) continue;
                // 图层编辑的临时提取图（dshScratch）落在 outputs/ 下，而项目素材扫描在 depth 0
                // 就跳过 outputs/，它永远不会出现在 project-files 列表里。若不跳过，这里的
                // “访达删除对账”会在加入画布约 2 秒后就把元素移除，提交编辑时报“原图已不在画布中”。
                // 图层编辑的两类残留自愈：占位图（dshEditState=processing）与临时提取图
                // （dshScratch）的源文件都在 outputs/.图片编辑临时/ 下、不在 project-files
                // 列表里（扫描跳过 outputs/）。写回成功的清理消息偶尔被时序吞掉——这里
                // 兜底：占位图存活超过 10 分钟直接移除；临时提取图超过 30 分钟也移除。
                const nowMs = Date.now();
                if (source.dshEditState === 'processing') {
                  const started = Number(source.dshEditStartedAt || 0);
                  if (!started || nowMs - started > 10 * 60 * 1000) { finderRemovingIds.current.add(element.id); missingIds.push(element.id); continue; }
                }
                if (source.dshScratch === true) {
                  const born = Number(source.dshSourceMtime || 0);
                  if (!born || nowMs - born > 30 * 60 * 1000) { finderRemovingIds.current.add(element.id); missingIds.push(element.id); continue; }
                  continue;
                }
                const disk = filesByPath.get(source.dshSourcePath);
                if (!disk) {
                  // A capped or concurrent directory listing is never proof of deletion.
                  externalSourceElements.push(element);
                  continue;
                }
                if (Math.abs(Number(disk.mtime || 0) - Number(source.dshSourceMtime || 0)) > 1 || (Number(source.dshSourceSize || 0) > 0 && Number(disk.size || 0) !== Number(source.dshSourceSize || 0))) {
                  updates.set(element.id, disk.mtime);
                  post({ type: 'refresh-source', elementId: element.id, ...disk, expectedPath: source.dshSourcePath });
                }
              }
              if (missingIds.length) {
                post({ type: 'remove-sources', ids: missingIds, expectedPaths: Object.fromEntries(missingIds.map(id => [id, live.get(id).customData.dshSourcePath])) });
              }
              // 项目目录新增文件 → 自动加入画布（对齐「文件夹实时刷新」的心智模型：
              // Illustrator/Photoshop 另存、访达拷贝进项目的新图，画布自动长出来）。
              // 基线快照法：首轮只建立基线不加；之后仅“基线外 + mtime 近 15 分钟 + 画布未挂”的才加，
              // 避免把历史文件一次性全倒上画布，也避免复活用户刚从画布删掉的旧图。
              try {
                const linked = new Set();
                // 画布把元素图像缓存进 assets（materialize-image），文件名取自元素的
                // dshFileName；这些缓存副本的路径不等于元素源路径，仅按路径判会漏。
                // 按文件名一并排除，避免缓存副本被当成"项目新增文件"重复上画布。
                // 主干同名 → 元素源路径的映射:主干命中只算「疑似重复」,随后按
                // 文件 md5 字节级确认——重新生成的图(Z01-2.png)与已有(Z01.png)
                // 同主干但内容全新,必须放行;只有同字节的物化缓存副本才拦。
                const linkedStemPaths = new Map();
                for (const el of (latestSnapshot.current || {}).elements || []) {
                  if (el && el.type === 'image' && !el.isDeleted && el.customData && el.customData.dshSourcePath) linked.add(el.customData.dshSourcePath);
                  if (el && el.type === 'image' && !el.isDeleted && el.customData && el.customData.dshFileName && el.customData.dshSourcePath) {
                    const stem = String(el.customData.dshFileName).toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                    if (stem && !linkedStemPaths.has(stem)) linkedStemPaths.set(stem, String(el.customData.dshSourcePath));
                  }
                }
                if (!autoAddBaseline.current) {
                  try {
                    const stored = localStorage.getItem('dsh-canvas-autoadd-baseline:' + currentProjectPath());
                    autoAddBaseline.current = stored ? new Set(JSON.parse(stored)) : new Set(diskPaths);
                  } catch (errBase) { autoAddBaseline.current = new Set(diskPaths); }
                } else if (!materializingImages.current.size) {
                  // Defer discovery until the write response identifies the files owned by this scene.
                  const fresh = [];
                  const verifyQueue = [];
                  for (const item of result.images || []) {
                    if (!item || !item.path) continue;
                    // ADOBE桥接/ 下的文件由桥接轮询器按清单上画布（要打出处印、要 ack），这里跳过以免重复添加。
                    if (isAdobeBridgePath(item.path)) continue;
                    // These are delivered with the saved scene, including stable node IDs.
                    if (/^dsh-shot-[a-f0-9-]{36}\.(?:png|jpg)$/i.test(item.name || imageName(item.path))) continue;
                    if (autoAddBaseline.current.has(item.path) || linked.has(item.path) || queuedDiskPaths.current.has(item.path)) continue;
                    const stem = String(item.name || imageName(item.path)).toLowerCase().replace(/(-\d+)+(?=\.[a-z]+$)/i, '').replace(/\.[a-z0-9]+$/i, '');
                    const stemPath = linkedStemPaths.get(stem);
                    if (stemPath) { verifyQueue.push({ item, stemPath }); continue; }
                    autoAddBaseline.current.add(item.path);
                    if (Number(item.mtime || 0) > Date.now() - 15 * 60 * 1000) fresh.push(item);
                  }
                  for (const { item, stemPath } of verifyQueue) {
                    const digests = await Promise.all([fileDigestOf(item.path), fileDigestOf(stemPath)]);
                    if (!scanIsCurrent()) return;
                    if (autoAddBaseline.current.has(item.path) || queuedDiskPaths.current.has(item.path)) continue;
                    autoAddBaseline.current.add(item.path);
                    if (digests[0] && digests[0] === digests[1]) continue; // 字节一致:物化缓存副本,真重复
                    if (Number(item.mtime || 0) > Date.now() - 15 * 60 * 1000) fresh.push(item); // 内容全新:重新生成的图,放行
                  }
                  try { localStorage.setItem('dsh-canvas-autoadd-baseline:' + currentProjectPath(), JSON.stringify([...autoAddBaseline.current])); } catch (errSave) {}
                  if (fresh.length) {
                    for (const item of fresh) {
                      queuedDiskPaths.current.add(item.path);
                      if (knownDiskPaths.current) knownDiskPaths.current.add(item.path);
                      pendingRef.current.push({ ...item, explicit: true, uniqueSource: true });
                    }
                    flushPending();
                    setFeedback('✓ 检测到项目新增文件，已加入画布：' + fresh.map((f) => f.name || imageName(f.path)).join('、'));
                  }
                }
              } catch (errAuto) {}
              // 只有 iframe 成功读取新预览并更新场景后，changed 快照才会写入
              // 新 mtime。不能在这里乐观标记，否则 Photoshop 保存期间若预览
              // 暂时读取失败，后续轮询会误以为已经刷新而永不重试。
              knownDiskPaths.current = diskPaths;
            })
            .then(() => collectPhotoshopOutputs())
            .then(() => {
              if (!scanIsCurrent() || !externalSourceElements.length) return;
              const byId = new Map(externalSourceElements.map(item => [item.id, item]));
              const check = async () => {
                for (let offset = 0; offset < externalSourceElements.length && scanIsCurrent(); offset += 500) {
                  const live = liveSources();
                  const sources = externalSourceElements.slice(offset, offset + 500).filter(item => sameSource(item, live))
                    .map(({id, customData: source}) => ({elementId: id, path: source.dshSourcePath, name: source.dshFileName || '',
                      mtime: Number(source.dshSourceMtime || 0), size: Number(source.dshSourceSize || 0)}));
                  if (!sources.length) continue;
                  const res = await fetch('/dsh-canvas/check-sources', {method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({sources}), signal: activeController?.signal});
                  const checked = await res.json();
                  if (!scanIsCurrent() || !res.ok || !checked?.ok || !Array.isArray(checked.changed)) return;
                  const latest = liveSources();
                  const missing = new Map();
                  for (const changed of checked.changed) {
                    const source = byId.get(changed.elementId);
                    if (!source || !sameSource(source, latest)) continue;
                    const expectedPath = source.customData.dshSourcePath;
                    if (changed.missing) {
                      if (!confirmedMissing(source)) continue;
                      missing.set(source.id, expectedPath);
                      finderRemovingIds.current.add(source.id);
                    } else post({ type: 'refresh-source', ...changed, expectedPath });
                  }
                  if (missing.size) {
                    post({type: 'remove-sources', ids: [...missing.keys()], expectedPaths: Object.fromEntries(missing)});
                    setFeedback('✓ 已同步访达删除：画布移除 ' + missing.size + ' 张图片');
                  }
                }
              };
              return check();
            })
            .catch(() => {})
            .finally(() => {
              projectSyncBusy.current = false;
              activeController = null;
              scheduleNext();
            });
        };
        const onVisibilityChange = () => {
          if (document.visibilityState === 'visible') syncProjectFiles();
          else {
            clearTimeout(pollTimer);
            pollTimer = 0;
            if (activeController) activeController.abort();
          }
        };
        const onWindowFocus = () => syncProjectFiles();
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('focus', onWindowFocus);
        syncProjectFiles();
        return () => {
          disposed = true;
          clearTimeout(pollTimer);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('focus', onWindowFocus);
          if (activeController) activeController.abort();
          activeController = null;
          projectSyncBusy.current = false;
          knownDiskPaths.current = null;
          queuedDiskPaths.current.clear();
        };
      }, [on, projectInfo.cwd, projectInfo.project]);

      const adobePoller = React.useRef(null);
      // Adobe 桥接轮询：心跳握手 + 把 PS/AI 面板送来的图层放上画布（features/adobe-bridge/00-bridge.js）。
      // 与上面的项目轮询互不干扰：桥接文件由这里按清单添加，通用自动上画布已跳过 ADOBE桥接/。
      React.useEffect(() => {
        if (!on) return undefined;
        const poller = createAdobeBridgePoller({
          getProject: () => projectRef.current,
          isLinked: (path) => ((latestSnapshot.current && latestSnapshot.current.elements) || []).some((el) => el && el.type === 'image' && !el.isDeleted && el.customData && el.customData.dshSourcePath === path),
          isQueued: (path) => queuedDiskPaths.current.has(path),
          addImages: (items) => {
            for (const item of items) {
              queuedDiskPaths.current.add(item.path);
              if (knownDiskPaths.current) knownDiskPaths.current.add(item.path);
              pendingRef.current.push(item);
            }
            flushPending();
          },
          setFeedback
        });
        adobePoller.current = poller;
        poller.start();
        return () => { adobePoller.current = null; poller.stop(); };
      }, [on, projectInfo.cwd, projectInfo.project]);

      // 「更多」菜单打开时查桥接安装状态：缺什么才显示对应安装按钮（features/adobe-bridge/00-bridge.js）。
      React.useEffect(() => {
        if (!on || !moreMenuOpen) return undefined;
        let cancelled = false;
        fetchAdobeBridgeInstallStatus().then((state) => { if (!cancelled) setAdobeInstall(state); });
        return () => { cancelled = true; };
      }, [on, moreMenuOpen]);

      const startResize = (e) => {
        e.preventDefault();
        const target = e.currentTarget;
        // Pointer Capture：拖拽期间所有指针事件（含 pointerup）强制发给分隔条，
        // 不会被面板内的 iframe / 其它元素吞掉，松开必然结束拖拽。
        try { target.setPointerCapture(e.pointerId); } catch (err) {}
        const pointerId = e.pointerId;
        const onMove = (ev) => {
          if (ev.pointerId !== pointerId) return;
          const w = window.innerWidth - ev.clientX;
          setWidth(clampPanelWidth(w));
        };
        const onUp = (ev) => {
          if (ev.pointerId !== pointerId) return;
          try { target.releasePointerCapture(pointerId); } catch (err) {}
          target.removeEventListener('pointermove', onMove);
          target.removeEventListener('pointerup', onUp);
          target.removeEventListener('pointercancel', onUp);
        };
        target.addEventListener('pointermove', onMove);
        target.addEventListener('pointerup', onUp);
        target.addEventListener('pointercancel', onUp);
      };

      const progressPercent = removeProgress && Number.isFinite(Number(removeProgress.percent))
        ? Math.max(0, Math.min(100, Number(removeProgress.percent)))
        : null;
      const [fullWidth, setFullWidth] = React.useState(window.innerWidth);
      React.useEffect(() => {
        if (!expanded) return;
        const resize = () => setFullWidth(window.innerWidth);
        resize();
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
      }, [expanded]);
      const panelWidth = expanded ? fullWidth : width;
      const compactTools = panelWidth - (expanded && IS_MAC_DESKTOP ? 94 : 0) < 740;
      const twoRows = compactTools && !!projectInfo.project;
      // In full view let CSS resolve both dimensions on the same layout pass.
      // The resize state below only affects controls and thumbnail capacity.
      const style = expanded ? { width: '100%' }
        : { width: width + 'px', '--cw-height': twoRows ? '90px' : '56px' };
      const phaseLabel = status === 'error' ? '加载失败' : sceneBusy || status === 'loading' ? '加载中' :
        ({ dirty: '待保存', saving: '保存中', saved: '已保存', error: '未保存' }[savePhase] || '已就绪');
      const visibleProjects = projectList.items.filter(item => String(item.name).toLowerCase().includes(projectSearch.trim().toLowerCase()));
      const nameProblem = ['new','rename'].includes(projectDialog?.mode) ? designNameProblem(projectDialog.value) : '';
      const backToProjects = () => setProjectDialog({mode:'list'});
      const E = React.createElement;
      const tool = (kind, title, label, onClick, extra) => E('button', {
        type: 'button', title, 'aria-label': title, onClick, className: 'cw-action cw-' + kind, ...extra
      }, benchIcon(kind), label && E('span', null, label));
      const hideLayers = () => setLayeredImage(v => v && !v.hidden ? { ...v, hidden: true } : v);
      const dismissTools = () => { setMoreMenuOpen(false); setCanvasArrangeOpen(false); };
      const toolbarRef = React.useRef(null);
      const chatAvailable = on && !editorVisible && !materials && !automationOpen &&
        !projectDialog && !imageSettings && !modelDialog && !textRebuild && (!layeredImage || layeredImage.hidden);
      const chatAllowed = chatAvailable && expanded;
      const chatVisible = chatAllowed && chatMode !== 'hidden';
      const clipTarget = videoMode && !sceneBusy && projectInfo.project ? videoTarget : null;
      const splitVideo = !expanded && chatAvailable && !!clipTarget;
      React.useLayoutEffect(() => {
        if (!clipTarget?.request) return;
        if (expanded) setChatMode(mode => mode === 'hidden' ? 'compose' : mode);
        // The native conversation slot can be absent while opening a session.
        const timer = setTimeout(() => clipTarget.act('unavailable'), 2000);
        return () => clearTimeout(timer);
      }, [expanded, clipTarget?.request]);
      React.useLayoutEffect(() => {
        const overlay = toolbarRef.current?.closest('.dsh-canvas-overlay');
        if ((!chatVisible && !splitVideo) || !overlay) return;
        publishCanvasChat({
          overlay, sessionId: projectInfo.sessionId, mode: splitVideo ? 'split' : chatMode, setMode: setChatMode,
          videoMode, videoTarget: clipTarget, controlProgress,
          count: videoMode || sceneBusy || !projectInfo.project ? 0 : batchSelection.length,
          attach: () => post({ type: 'attach-selection', token: canvasLoadToken.current, ids: batchSelection })
        });
        return () => publishCanvasChat(null);
      }, [chatVisible, splitVideo, chatMode, videoMode, clipTarget, controlProgress, batchSelection, sceneBusy, projectInfo.sessionId, projectInfo.project]);
      React.useEffect(() => {
        if (!expanded) return;
        const reveal = event => {
          if (event.detail?.index > 1) return;
          setChatMode(mode => mode === 'hidden' ? 'compose' : mode);
          focusCanvasComposer();
        };
        window.addEventListener('dsh-canvas:attach-selection', reveal);
        return () => window.removeEventListener('dsh-canvas:attach-selection', reveal);
      }, [expanded]);
      React.useEffect(() => { setChatMode('compose'); }, [projectInfo.sessionId]);
      // Actions inside the iframe open these panels in the parent document.
      // Transfer keyboard focus as well so Escape cannot reach the drawing underneath.
      const activePanel = textRebuild ? '.dsh-text-rebuild-panel' :
        layeredImage && !layeredImage.hidden ? '.dsh-layers-panel:not(.dsh-automation-panel)' : '';
      React.useLayoutEffect(() => {
        if (!on || !activePanel) return;
        const panel = toolbarRef.current?.parentElement?.querySelector(activePanel);
        if (!panel) return;
        const origin = document.activeElement;
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
        return () => {
          if (panel.contains(document.activeElement) && origin?.isConnected) origin.focus({ preventScroll: true });
        };
      }, [on, activePanel, layeredImage?.key, textRebuild?.elementId]);
      const adobeRequest = React.useRef(null);
      const [pulling, setPulling] = React.useState('');
      const pullButton = (app, badge, target, description) => {
        const label = '取 ' + badge + ' ' + target;
        const busy = pulling === app;
        const pull = async () => {
          if (adobeRequest.current || sceneBusy) return;
          const current = projectRef.current;
          if (!current.project) { openProjectList(); return; }
          const token = canvasLoadToken.current;
          adobeRequest.current = app;
          setPulling(app);
          try {
            const received = await pullFromAdobe(current, app, message => {
              if (canvasLoadToken.current === token) setFeedback(message);
            }, app === 'illustrator' ? { dpi: 150 } : undefined);
            if (received && canvasLoadToken.current === token) adobePoller.current?.collectNow();
          } finally {
            adobeRequest.current = null;
            setPulling('');
          }
        };
        return E('button', {
          className: 'cw-pull cw-' + app, type: 'button', 'aria-label': label, 'aria-busy': busy,
          title: !projectInfo.project ? '先打开一个项目，再' + label : description,
          disabled: !!pulling || sceneBusy || (projectInfo.project && status !== 'ready'),
          onClick: pull
        }, E('b', { 'aria-hidden': true }, badge), E('span', null, busy ? '获取中' : '取' + target));
      };
      React.useEffect(() => {
        if (!on) { setExpanded(false); setGuideOpen(false); dismissTools(); return; }
        const onKey = e => {
          if (modelDialog || guideOpen || projectDialog) return;
          if (e.key === 'Escape' && document.querySelector('.dsh-canvas-overlay :is(.vg-voice,.vg-modal)')) return;
          if (e.key === 'Escape') clearTimeout(previewTimer.current);
          if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
          // Leave Escape to native command, attachment and model pickers.
          if (chatVisible && !toolbarRef.current?.closest('.dsh-canvas-overlay')?.contains(e.target)) return;
          if (moreMenuOpen || canvasArrangeOpen) dismissTools();
          else if (comparing) setComparing(null);
          else if (materialTagMenu) setMaterialTagMenu(null);
          else if (materialPreview) setMaterialPreview(null);
          else if (materials) closeMaterials();
          else if (automationOpen) setAutomationOpen(false);
          else if (textRebuild && !textRebuild.busy) {
            const zoomClose = toolbarRef.current?.parentElement?.querySelector('.dsh-text-zoom-close');
            if (zoomClose) zoomClose.click(); else setTextRebuild(null);
          }
          else if (layeredImage && !layeredImage.hidden) setLayeredImage(v => v ? { ...v, hidden: true } : null);
          else if (chatVisible && chatMode === 'history') setChatMode('compose');
          else if (expanded && !textRebuild && (!layeredImage || layeredImage.hidden)) setExpanded(false);
          else return;
          e.stopPropagation(); e.preventDefault();
        };
        const outside = event => { if (!toolbarRef.current?.contains(event.target)) dismissTools(); };
        const frameClick = () => { if (document.activeElement === frameRef.current) dismissTools(); };
        document.addEventListener('keydown', onKey, true);
        document.addEventListener('pointerdown', outside, true);
        window.addEventListener('blur', frameClick);
        return () => {
          document.removeEventListener('keydown', onKey, true);
          document.removeEventListener('pointerdown', outside, true);
          window.removeEventListener('blur', frameClick);
        };
      }, [on, moreMenuOpen, canvasArrangeOpen, !!materials, materialTagMenu, materialPreview, comparing, projectDialog, guideOpen, imageSettings, modelDialog, imageSettingsBusy, automationOpen, expanded, textRebuild, layeredImage, chatVisible, chatMode]);
      React.useEffect(() => {
        if (!feedback || removeProgress || status === 'error') return;
        const timer = setTimeout(() => setFeedback(''), feedback.startsWith('⚠') || removal?.message===feedback ? 8500 : 3100);
        return () => clearTimeout(timer);
      }, [feedback, removeProgress, status, removal]);
      const railWidth = panelWidth <= 700 ? 49 : 64;
      const imageReady = !!projectInfo.project && status === 'ready' && !sceneBusy;
      const imageIds = batchSelection;
      const selectedFrame = imageIds.length === 1 && latestSnapshot.current?.elements?.find(el =>
        el.id===imageIds[0] && !el.isDeleted)?.customData?.dshVideoFrame;
      React.useEffect(() => {
        setComparing(null); setTransfer(null);
      },[projectInfo.project,projectInfo.cwd,projectInfo.sessionId,on]);
      const switchWorkspace = async (toVideo, payload) => {
        if (editorVisible) return setFeedback('请先完成当前图片编辑');
        if (transferLock.current || toVideo === videoMode) return;
        const token=canvasLoadToken.current, current=projectRef.current;
        const valid=()=>token===canvasLoadToken.current && current.project===projectRef.current.project &&
          current.sessionId===projectRef.current.sessionId && current.cwd===projectRef.current.cwd && !switchingProject.current;
        transferLock.current=true;
        if (payload) setSendingImages(true);
        try {
          if (toVideo && current.project && (payload || savePhase==='dirty' || savePhase==='saving')) await flushSave();
          if (!valid()) return;
          if (toVideo && payload?.ids) {
            const available=new Set(videoSources(latestSnapshot.current).map(v=>v.id));
            if (payload.ids.some(id=>!available.has(id))) return setFeedback('⚠ 请选用画布中已加载的 PNG 或 JPEG 图片');
          }
          hideLayers(); closeMaterials(); dismissTools(); setAutomationOpen(false); setComparing(null);
          if (toVideo) {
            videoBridge.current?.(latestSnapshot.current);
            setVideoOpened(true);
          }
          setTransfer(toVideo && payload ? {...payload,token} : null);
          setVideoMode(toVideo);
          if (!toVideo && payload?.ids) {
            requestAnimationFrame(()=>{
              if (!valid()) return;
              post({type:'focus-image',ids:payload.ids,fit:true,token});
              setFeedback(payload.note || '已定位到图文画布');
            });
          }
        } catch (err) {
          if (valid()) setFeedback('⚠ 切换前保存失败，请重试。'+String(err?.message || ''));
        } finally {
          transferLock.current=false; setSendingImages(false);
        }
      };
      const sendImages = () => {
        if (!imageIds.length) return setFeedback('请在画布上选图，或按住 Shift 点选底部缩略图');
        if (imageIds.length > 30) return setFeedback('一次最多传送 30 张，请减少选区');
        return switchWorkspace(true,{ids:[...imageIds]});
      };
      const compareImages = (requested) => {
        const scene=latestSnapshot.current;
        const all=imagesInReadingOrder(scene?.elements||[]).map(el=>({
          id:el.id,name:el.customData?.dshFileName||'画布图片',url:scene.files?.[el.fileId]?.dataURL,
          origin:el.customData?.dshVideoFrame?.origin
        })).filter(v=>v.url);
        if (all.length<2) return setFeedback('至少需要两张图片才能对比');
        const chosen=(Array.isArray(requested)?requested:imageIds).map(id=>all.find(v=>v.id===id)).filter(Boolean);
        const original=chosen.length===1 && all.find(v=>v.id===chosen[0].origin);
        const items=original ? [original,chosen[0],...all.filter(v=>v!==original&&v!==chosen[0])] :
          chosen.length>1 ? chosen : [...chosen,...all.filter(v=>v!==chosen[0])];
        if (Array.isArray(requested) && (chosen.length!==requested.length || chosen.length<2 && !original)) return null;
        const comparison={items,item:items[1]};
        if (expanded) setChatMode(mode=>mode==='history'?'compose':mode);
        setComparing(comparison);
        return comparison;
      };
      React.useLayoutEffect(()=>{
        const closePanels=()=>{closeMaterials();setAutomationOpen(false);setComparing(null);hideLayers();dismissTools();};
        liveControl.current={
          token:canvasLoadToken.current,video:videoMode,dark:videoDim,toggleTheme:toggleVideoDim,
          valid:(token,project,sid)=>on && getMode() && imageReady && !switchingProject.current && frameReady.current &&
            canvasLoadToken.current===token && projectRef.current.project===project && projectRef.current.sessionId===sid &&
            !editorVisible && !projectDialog && !imageSettings && !modelDialog && !textRebuild && (!layeredImage || layeredImage.hidden),
          get graph(){return graphControl.current;},
          ids:imageIds,scene:()=>latestSnapshot.current,save:flushSave,switchWorkspace,closePanels,
          comparing,materials,jobs:automationOpen,
          show:op=>{closePanels();if(op==='materials')openMaterials();else setAutomationOpen(true);},
          compare:ids=>{closePanels();return compareImages(ids);},
          focusImages:ids=>{closePanels();post({type:'focus-image',token:canvasLoadToken.current,ids,fit:true});},
          fitImages:async()=>{
            closePanels();post({type:'fit-artboard',token:canvasLoadToken.current});
            if (!await requestLiveSnapshot()) throw new Error('画布未响应');
          },
          organize:(step,ids,signal)=>new Promise((resolve,reject)=>{
            const token=canvasLoadToken.current, controlId=graphId();
            const finish=(count,error)=>{
              clearTimeout(timer);
              window.removeEventListener('message',received);
              signal.removeEventListener('abort',abort);
              if (error) reject(new Error(error)); else resolve(count);
            };
            const abort=()=>finish(0,'图片整理已中止');
            const received=event=>{
              const msg=event.data;
              if (event.source!==frameRef.current?.contentWindow || msg?.controlId!==controlId || msg.token!==token) return;
              finish(msg.count,msg.error);
            };
            const timer=setTimeout(()=>finish(0,'图片整理未确认，请核对画布'),16000);
            window.addEventListener('message',received);
            signal.addEventListener('abort',abort,{once:true});
            closePanels();
            post({type:'control-organize',controlId,token,op:step.op,tag:step.color,ids,order:step.order,deadline:Date.now()+15000});
          }),
          vectorize:async(id,vectorMode,signal,check)=>{
            const scene=latestSnapshot.current;
            const el=scene.elements.find(v=>!v.isDeleted && v.id===id);
            const imageData=scene.files?.[el?.fileId]?.dataURL;
            if (!el || !/^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp);/i.test(imageData || '')) throw new Error('转矢量需要一张已加载的位图');
            const res=await fetch('/dsh-canvas/vectorize-image',{method:'POST',signal,headers:{'Content-Type':'application/json'},
              body:JSON.stringify({...projectRef.current,elementId:id,fileId:el.fileId,name:el.customData?.dshFileName || '画布图片.png',imageData,vectorMode})});
            const result=await res.json();
            check();
            if (!res.ok || !result.ok || !result.image?.path) throw new Error(result.error || '矢量化失败');
            const path=result.image.path;
            queuedDiskPaths.current.add(path);
            knownDiskPaths.current?.add(path);
            post({type:'add-image',...result.image,kind:'svg',managed:true,sourceElementId:id,explicit:true});
            return path;
          },
          adobe:async(op,direction,ids,check)=>{
            if (adobeRequest.current) throw new Error('Adobe 正在处理上一条请求');
            const app=op.endsWith('_ps')?'photoshop':'illustrator';
            adobeRequest.current=app;setPulling(app);
            try {
              return await controlAdobe(app,direction,ids,{project:projectRef.current,scene:()=>latestSnapshot.current,check,
                collect:()=>adobePoller.current?.collectNow(),feedback:setFeedback,flush:flushSave});
            } finally {adobeRequest.current=null;setPulling('');}
          }
        };
        return ()=>{liveControl.current=null;};
      });
      const imageTool=(icon,label,title,run,props={})=>E('button',{type:'button',title,'aria-label':title,
        onClick:run,...props},benchIcon(icon,19),E('span',null,label));
      const fitImages = () => post({type:'fit-artboard',token:canvasLoadToken.current});
      const exportImages = () => post({type:'export-selected',token:canvasLoadToken.current});
      const imageRail = !videoMode && imageReady && !editorVisible && E('nav',{className:'vg-rail cw-image-rail','aria-label':'图文工具'},
        imageTool('plus','导入','从本机添加图片或设计文件',pickDesign,{className:'vg-create'}),
        imageTool('assets','素材','打开项目素材库',()=>{if(materials)closeMaterials();else {hideLayers();setAutomationOpen(false);openMaterials();}},
          {'aria-expanded':!!materials}),
        imageTool('compare','对比','并排对比画布图片',compareImages),
        imageTool('fit','全览','查看全部图文内容',fitImages),
        imageTool('transfer',sendingImages?'传送中':'送视频','传送选中图片到视频画布',sendImages,
          {disabled:sendingImages,className:imageIds.length?'is-linked':''}),
        selectedFrame && imageTool('film','回原片','定位视频帧的原视频版本',()=>switchWorkspace(true,{frame:selectedFrame})),
        E('i'),
        imageTool('settings','模型','模型设置',openImageSettings,{title:'图像、视频与音频 API 设置'}),
        imageTool(videoDim?'day':'night',videoDim?'浅色':'深色',videoDim?'切换为浅色画布':'切换为深色画布',toggleVideoDim));
      const iframe = React.createElement('iframe', {
        ref: frameRef,
        srcDoc: EXCALIDRAW_SRCDOC_CLEAN,
        className: 'dsh-canvas-frame', style: videoMode ? { visibility: 'hidden' } : undefined,
        title: '无限画布', tabIndex: projectInfo.project ? 0 : -1
      });
      const hidden = !on ? ' dsh-canvas-overlay-hidden' : '';
      const titlebarSafe = IS_WINDOWS_UI ? ' dsh-canvas-overlay-below-titlebar' : IS_MAC_DESKTOP ? ' cw-mac' : '';
      // Windows:每 2 秒实测一次标题栏高度写进内联样式(应用布局稳定前可能量不到)。
      React.useEffect(() => {
        if (!IS_WINDOWS_UI) return undefined;
        let stopped = false;
        const apply = () => {
          const measured = measureWindowsTitlebar();
          const root = document.querySelector('.dsh-canvas-overlay');
          if (root && !stopped) root.style.top = measured.height + 'px';
          return measured;
        };
        const first = apply();
        fetch('/dsh-canvas/client-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform: navigator.platform,
            ua: navigator.userAgent,
            isWindowsUI: IS_WINDOWS_UI,
            titlebar: first,
            at: Date.now()
          })
        }).catch(() => {});
        const timer = window.setInterval(apply, 2000);
        return () => { stopped = true; window.clearInterval(timer); };
      }, []);

      return React.createElement('div', { className: 'dsh-canvas-overlay' + titlebarSafe + hidden + (expanded ? ' cw-full' : ''), style,
        'data-video-theme': on ? (videoDim ? 'dark' : 'light') : undefined },
        E('input',{ref:imagePicker,hidden:true,type:'file',multiple:true,accept:designFileAccept,
          onChange:e=>{
            const files=Array.from(e.target.files || []); e.target.value='';
            const ticket=pickerToken.current; pickerToken.current=null;
            importDesign(files,ticket);
          }}),
        React.createElement('div', {
          className: 'dsh-canvas-resizer',
          onPointerDown: startResize, hidden: expanded, role: 'separator', tabIndex: 0,
          'aria-label': '调整画布宽度', 'aria-orientation': 'vertical', 'aria-valuenow': width,
          'aria-valuemin': 320, 'aria-valuemax': clampPanelWidth(window.innerWidth),
          onKeyDown: event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            setWidth(clampPanelWidth(event.key === 'Home' ? 320 : event.key === 'End' ? window.innerWidth : width + (event.key === 'ArrowLeft' ? 32 : -32)));
          },
          onDoubleClick: () => setWidth(clampPanelWidth(window.innerWidth / 2)),
          title: '拖动或用左右键调整宽度，双击恢复默认'
        }),
        E('div', { className: 'dsh-canvas-toolbar cw-tools' + (twoRows ? ' is-split' : '') + (!projectInfo.project ? ' is-start' : ''), ref: toolbarRef, role: 'group', 'aria-label': '画布工具',
          onClick: event => {
            if (!event.target.closest('.cw-more,.dsh-canvas-more-menu')) setMoreMenuOpen(false);
            if (!event.target.closest('.cw-arrange,.dsh-arrange-pop')) setCanvasArrangeOpen(false);
          }
        },
          E('div',{className:'cw-primary-controls'},
          E('button', { className: 'cw-project dsh-canvas-project', title: '打开项目管理', 'aria-expanded': !!projectDialog, onClick: () => {
            if (projectDialog) { if (!projectDialog.busy) setProjectDialog(null); return; }
            hideLayers(); closeMaterials(); setAutomationOpen(false); openProjectList();
          } },
            E('span', { className: 'cw-logo' }, benchIcon('stack', 18)),
            E('span', { className: 'dsh-canvas-project-label dsh-canvas-title', title: projectInfo.project }, projectInfo.project ? basename(projectInfo.project) : '项目'),
            benchIcon('down', 13)
          ),
          projectInfo.project ? E('button', { className: 'cw-sync is-' + (status === 'error' ? 'error' : savePhase), title: phaseLabel + ' · 点击保存', 'aria-label': phaseLabel + '，保存当前画布', disabled: sceneBusy || status !== 'ready', onClick: () => saveExplicitly(false) },
            E('i'), E('span', null, phaseLabel)) : null,
          E('div', { className: 'cw-modes', role: 'group', 'aria-label': '创作模式' },
            [false, true].map(isVideo => E('button', {
              key: String(isVideo), type: 'button', 'aria-pressed': videoMode === isVideo,
              onClick: () => switchWorkspace(isVideo)
            }, benchIcon(isVideo ? 'film' : 'assets', 15), isVideo ? '视频' : '图文'))),
          E('div', { className: 'cw-spacer' }),
          !projectInfo.project && tool('settings','模型设置','模型',videoMode ? openVideoSettings : openImageSettings),
          tool('guide', '画布使用指南', '指南', () => { dismissTools(); setGuideOpen(true); },
            {'aria-haspopup':'dialog',disabled:editorVisible})),
          projectInfo.project && E('div', { className: 'cw-adobe', role: 'group', 'aria-label': '从 Adobe 导入' },
            pullButton('photoshop', 'Ps', '图层', '将 Photoshop 当前选中的图层放到画布'),
            pullButton('illustrator', 'Ai', '对象', '将 Illustrator 选中对象以 150 dpi 透明 PNG 放到画布')
          ),
          projectInfo.project && videoMode && tool('assets', '素材库', '素材库', () => {
            if (materials) return closeMaterials();
            hideLayers(); setAutomationOpen(false); setProjectDialog(null); openMaterials();
          }, { 'aria-pressed': !!materials }),
          (!!projectInfo.project || !!automationActive) && tool('tasks', '后台任务', automationActive ? '任务 ' + automationActive : '任务', () => {
            hideLayers(); closeMaterials(); setProjectDialog(null); setAutomationOpen(v => !v);
          }, { 'aria-pressed': automationOpen, 'data-busy': !!automationActive }),
          projectInfo.project && !videoMode ? E(React.Fragment, null,
            tool('arrange', '整理图片', '整理', () => setCanvasArrangeOpen(v => !v), { 'aria-expanded': canvasArrangeOpen }),
            canvasArrangeOpen ? React.createElement('div', { className: 'dsh-arrange-pop' },
              React.createElement('label', { className: 'dsh-arrange-field' }, '排序',
                React.createElement('select', { value: canvasArrangeOrder, onChange: (event) => setCanvasArrangeOrder(event.target.value) },
                  React.createElement('option', { value: 'name' }, '文件名称'),
                  React.createElement('option', { value: 'type' }, '文件类型'),
                  React.createElement('option', { value: 'time' }, '修改时间'),
                  React.createElement('option', { value: 'pixels' }, '图片尺寸'),
                  React.createElement('option', { value: 'bytes' }, '文件大小')
                )
              ),
              React.createElement('label', { className: 'dsh-arrange-field' }, '范围',
                React.createElement('select', { value: canvasArrangeTag, onChange: (event) => setCanvasArrangeTag(event.target.value) },
                  React.createElement('option', { value: '' }, '全部图片'),
                  React.createElement('option', { value: 'none' }, '仅未标记'),
                  MATERIAL_TAG_COLORS.map((color) => React.createElement('option', { key: color.id, value: color.id }, '仅' + color.label + '色标记'))
                )
              ),
              React.createElement('button', { className: 'dsh-arrange-run', onClick: () => { setCanvasArrangeOpen(false); post({ type: 'arrange-images', order: canvasArrangeOrder, tag: canvasArrangeTag }); } }, '整理'),
              React.createElement('button', { onClick: () => setCanvasArrangeOpen(false) }, '取消')
            ) : null,
            tool('export', '导出选中 PNG', exportCount>1 && !compactTools ? '导出 '+exportCount+' 项' : '导出',
              exportImages, { disabled: !imageReady || !exportCount,
                title: exportCount ? '将选中的 '+exportCount+' 个对象分别下载为 PNG' : '先选中图片、文字或图形，再导出 PNG' })
          ) : null,
          tool('more', '更多画布操作', null, () => setMoreMenuOpen(v => !v), { 'aria-expanded': moreMenuOpen }),
          E('i', { className: 'cw-divider' }),
          tool(expanded ? 'shrink' : 'expand', expanded ? '恢复分栏' : '放大画布', null, () => setExpanded(v => !v)),
          tool('close', '收起画布', null, () => saveExplicitly(true)),
          moreMenuOpen ? E('div', { className: 'dsh-canvas-more-menu', role: 'group', 'aria-label': '更多画布操作' },
            E('button', { onClick: () => { setMoreMenuOpen(false); void saveExplicitly(false); }, disabled: !projectInfo.project }, benchIcon('save', 16), '保存当前画布'),
            E('button', { onClick: () => { setMoreMenuOpen(false); openProjectFolder(); }, disabled: !projectInfo.project }, benchIcon('folder', 16), '打开项目文件夹'),
            E('div', { className: 'cw-group' }, '工作台'),
            E('button', { onClick: openImageSettings }, benchIcon('settings', 16), '图像引擎设置'),
            E('button', { onClick: openVideoSettings }, benchIcon('film', 16), '视频模型设置'),
            E('button', { onClick: openVoiceSettings }, benchIcon('mic', 16), '配音模型设置'),
            updateInfo && updateInfo.supported === false ? null : React.createElement('button', {
              title: updateInfo && updateInfo.hasUpdate ? '一键更新到 ' + updateInfo.latest + '（应用自带安装器，完成后需重启 DSH）' : '检查 npm 上的最新版本（官方源/大陆镜像自动切换）',
              disabled: updating,
              onClick: () => {
                if (!(updateInfo && updateInfo.hasUpdate)) { refreshUpdateInfo(false); return; }
                setUpdating(true);
                setFeedback('⏳ 正在更新到 ' + updateInfo.latest + '，完成后需重启 DSH…');
                fetch('/dsh-canvas/self-update', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
                  .then((r) => r.json())
                  .then((result) => {
                    setUpdating(false);
                    if (result && result.ok && result.installed) {
                      setFeedback('✓ 已更新到 ' + result.installed + '，请完全退出并重启 DSH 生效');
                      setMoreMenuOpen(false);
                    } else if (result && result.upToDate) {
                      setFeedback('✓ 已是最新版');
                    } else {
                      setFeedback('⚠ ' + String((result && result.error) || '更新失败').slice(0, 220));
                    }
                  })
                  .catch((err) => { setUpdating(false); setFeedback('⚠ 更新请求失败:' + String((err && err.message) || err)); });
              }
            }, benchIcon('refresh', 16), updating ? '更新中…' : (updateInfo && updateInfo.hasUpdate ? '更新到 ' + updateInfo.latest + '（当前 ' + updateInfo.current + '）' : '检查更新')),
            React.createElement('button', {
              title: toolchain && toolchain.items && Object.values(toolchain.items).some((v) => v && v.state === 'error')
                ? '部分工具准备失败,点此重试'
                : '查看本地工具链(Python/去背景/矢量/OCR/dsh-codex)准备状态,未就绪时一键准备',
              onClick: () => {
                setMoreMenuOpen(false);
                fetch('/dsh-canvas/toolchain-status').then((r) => r.json()).then((d) => {
                  if (!(d && d.ok)) return;
                  setToolchain(d.status);
                  const items = d.status.items || {};
                  const errors = Object.entries(items).filter(([k, v]) => v && v.state === 'error');
                  const pending = Object.entries(items).filter(([k, v]) => v && ['downloading', 'preparing', 'extracting'].includes(v.state));
                  if (pending.length) {
                    setFeedback('⏳ 工具链准备中: ' + pending.map(([k]) => k).join('、') + '…');
                  } else if (errors.length) {
                    setFeedback('⚠ 部分工具失败: ' + errors.map(([k, v]) => k + '(' + String(v.error || '').slice(0, 30) + ')').join('、') + ' — 正在重试…');
                    fetch('/dsh-canvas/toolchain-prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' } }).catch(() => {});
                  } else {
                    setFeedback(items.dshCodex?.updateWarning
                      ? 'Codex 已登录，本机组件可用。自动更新未完成，详情见图像引擎设置。'
                      : '✓ 本地工具链全部就绪');
                  }
                }).catch(() => setFeedback('⚠ 工具链状态读取失败'));
              }
            }, benchIcon('tools', 16), toolchain && toolchain.items && Object.values(toolchain.items).some((v) => v && v.state === 'error')
              ? '本地工具链(有失败,点击重试)'
              : '本地工具链状态'),
            React.createElement('button', {
              title: '图文和视频一起跟随系统外观，关闭后跟随 DSH 主题',
              onClick: () => {
                const next = !canvasBgFollowSystem;
                manualTheme.current = null;
                try { localStorage.removeItem('dsh.video.dark'); } catch {}
                bgFollowSystemRef.current = next;
                setCanvasBgFollowSystem(next);
                try { window.localStorage.setItem('dsh-canvas-bg-follow-system', next ? '1' : '0'); } catch (error) {}
                setFeedback(next ? '✓ 画布背景已改为跟随系统外观' : '✓ 画布背景已改为跟随 DSH 主题');
              }
            }, benchIcon('board', 16), '画布背景跟随系统', E('i', { className: 'cw-switch' + (canvasBgFollowSystem ? ' is-on' : '') })),
            adobeInstall.scriptsInstalled ? null : React.createElement('button', { title: '检测到 Photoshop / Illustrator 的「文件 → 脚本」菜单里还没有 DSH 桥接入口。两款应用的脚本目录都属于系统管理员，会弹出 macOS 密码对话框（密码由系统收集，插件接触不到），只需一次；装完重启 PS/AI 生效，此按钮随之消失。不装也不影响画布里的「取 Ps 图层」「→Ps」', onClick: () => { setMoreMenuOpen(false); void installAdobeBridgeScripts(setFeedback, true).then(() => fetchAdobeBridgeInstallStatus()).then(setAdobeInstall); } }, '安装 PS / AI 菜单面板（需 Mac 密码）'),
            adobeInstall.cepInstalled ? null : React.createElement('button', { title: '检测到常驻桥接面板未安装。CEP 扩展装在用户级目录不需要管理员密码，可停靠、自动轮询发件箱；适用 Illustrator（各版本，入口「窗口 → 扩展功能」）与 Photoshop ≤2024（入口「窗口 → 扩展（旧版）」）。Photoshop 2025 起 Adobe 已移除旧扩展系统，PS 2025+ 请用画布上的「取 Ps 图层」「→Ps」或菜单里的一键脚本。装好后此按钮自动消失', onClick: () => { setMoreMenuOpen(false); void installAdobeBridgeCepPanel(setFeedback).then(() => fetchAdobeBridgeInstallStatus()).then(setAdobeInstall); } }, '安装常驻面板（Illustrator / PS≤2024）'),
            React.createElement('button', { className: 'dsh-canvas-more-danger', title: '先备份画布，再把项目图片移入画布回收站', onClick: () => { setMoreMenuOpen(false); backupAndClear(); }, disabled: !projectInfo.project }, benchIcon('close', 16), '清空当前画布')
          ) : null
        ),
        importProgress && !removeProgress && !feedback.startsWith('⚠') ? E('div',{className:'cw-notice cw-import-progress',role:'status'},
          E('div',null,
            E('span',null,importProgress.stopping ? '正在完成已开始的文件…' : '正在导入 '+importProgress.index+
              (importProgress.through>importProgress.index?'–'+importProgress.through:'')+' / '+importProgress.total),
            E('small',{title:importProgress.name},importProgress.name),
            E('progress',{value:importProgress.index-1,max:importProgress.total,'aria-label':'已处理文件数'})),
          importProgress.through<importProgress.total && E('button',{
            disabled:importProgress.stopping, title:'完成已开始的文件，停止导入后续文件', onClick:()=>{
              setImportProgress(v=>v?.jobId===importProgress.jobId?{...v,stopping:true}:v);
              post({type:'stop-import',token:canvasLoadToken.current,jobId:importProgress.jobId});
            }},'停止')
        ) : feedback || removeProgress ? E('div', { className: 'cw-notice' + (feedback.startsWith('⚠') ? ' is-error' : ''), role: feedback.startsWith('⚠') ? 'alert' : 'status' },
          removeProgress ? React.createElement('span', { className: 'dsh-canvas-operation-progress', title: String(removeProgress.message || '') },
            React.createElement('span', { className: 'dsh-canvas-operation-progress-track' },
              React.createElement('span', {
                className: 'dsh-canvas-operation-progress-fill' + (progressPercent === null ? ' is-indeterminate' : ''),
                style: progressPercent === null ? undefined : { width: progressPercent + '%' }
              })
            ),
            React.createElement('span', { className: 'dsh-canvas-operation-progress-label' }, progressPercent === null ? '处理中…' : Math.round(progressPercent) + '%')
          ) : null,
          E('span', { className: 'cw-notice-text' }, feedback.replace(/^[✓⚠] /, '')),
          !removeProgress && removal?.id && removal.message===feedback && !videoMode && E('button',{
            className:'cw-notice-undo','aria-label':'撤销移除',title:'撤销移除（'+(/Mac/.test(navigator.platform)?'⌘ Z':'Ctrl Z')+'）',
            onClick:()=>{
              post({type:'undo-removal',token:removal.token,removalId:removal.id});
              setRemoval(null);setFeedback('');
            }
          },'撤销'),
          !removeProgress && tool('close', '关闭提示', null, () => setFeedback(''))
        ) : null,
        modelDialog && E(CanvasModelSettings, {
          category:modelDialog, onSelect:category => category === 'image' ? openImageSettings() : setModelDialog(category),
          imageBusy:imageSettingsBusy, imageSaved:imageSettings?.savedAt, onClose:closeModelSettings, onAsk:askModelAgent,
          setup:modelSetup, setSetup:setModelSetup, loadingImage:!!imageSettings?.loading
        }, close=>imageSettings && E('section', { className:'dsh-canvas-engine-card', hidden:modelDialog !== 'image', 'aria-label':'图像生成引擎' },
            E('div', null,
              E('div', { className:'dsh-canvas-project-dialog-title' }, '图像生成引擎'),
              E('div', { className:'dsh-canvas-project-subtitle' }, '用于生图、编辑和擦除。文字识别与拆层分析还会使用当前聊天模型。')),
            imageSettings.loading ? React.createElement('div', { className: 'dsh-canvas-engine-loading' }, '正在读取本机引擎状态…') : React.createElement(React.Fragment, null,
              React.createElement('div', { className: 'dsh-canvas-engine-options' },
                React.createElement('label', { className: 'dsh-canvas-engine-option' },
                  React.createElement('input', { type: 'radio', name: 'dsh-image-engine', checked: imageSettings.engine === 'dsh-codex', onChange: () => setImageSettings({ ...imageSettings, engine: 'dsh-codex' }) }),
                  React.createElement('span', null,
                    React.createElement('strong', null, 'Codex 订阅 ', React.createElement('em', { className: 'dsh-canvas-engine-badge ' + (imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.ready ? 'is-ready' : '') }, imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.ready ? '可用' : '待配置')),
                    React.createElement('small', null, '使用已登录的 ChatGPT 订阅额度，无需另填 API Key。当前图像模型为 ' + (imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.model || 'gpt-image-2.5') + '。')
                  )
                ),
                React.createElement('label', { className: 'dsh-canvas-engine-option' },
                  React.createElement('input', { type: 'radio', name: 'dsh-image-engine', checked: imageSettings.engine === 'api', onChange: () => setImageSettings({ ...imageSettings, engine: 'api' }) }),
                  React.createElement('span', null,
                    React.createElement('strong', null, 'API ', React.createElement('em', { className: 'dsh-canvas-engine-badge ' + (imageSettings.health && imageSettings.health.api && imageSettings.health.api.ready ? 'is-ready' : '') }, imageSettings.health && imageSettings.health.api && imageSettings.health.api.ready ? '已配置' : '待配置')),
                    React.createElement('small', null, '连接 OpenAI 兼容图片接口，适合企业网关或独立 image2 服务。')
                  )
                )
              ),
              React.createElement('div', { className: 'dsh-canvas-engine-autoadd' },
                React.createElement('label', { className: 'dsh-canvas-engine-autoadd-row' },
                  React.createElement('input', {
                    type: 'checkbox',
                    checked: autoAddOn,
                    onChange: (e) => {
                      const next = Boolean(e.target.checked);
                      setCanvasAutoAddEnabled(next);
                      setAutoAddOnState(next);
                    }
                  }),
                  React.createElement('span', null, '聊天生图完成后自动上画布',
                    React.createElement('small', null, '关闭后，可从聊天卡片手动选择要加入画布的图片。')
                  )
                )
              ),
              imageSettings.engine === 'dsh-codex' ? React.createElement('div', { className: 'dsh-canvas-engine-setup' },
                React.createElement('div', { className: 'dsh-canvas-engine-steps' },
                  React.createElement('div', { className: imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.installed ? 'is-done' : '' }, React.createElement('b', null, '1'), React.createElement('span', null, '兼容组件', React.createElement('small', null, imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.installed ? '已加载本机组件' : (imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.detail ? imageSettings.health.dshCodex.detail : '请运行画布套件安装/修复')))),
                  React.createElement('div', { className: imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.authenticated ? 'is-done' : '' }, React.createElement('b', null, '2'), React.createElement('span', null, '登录 ChatGPT', React.createElement('small', null, imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.authenticated ? 'OAuth 已登录，令牌会自动刷新' : '在浏览器完成独立 OAuth 授权'))),
                  React.createElement('div', { className: imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.ready ? 'is-done' : '' }, React.createElement('b', null, '3'), React.createElement('span', null, '开始使用', React.createElement('small', null, '用于生图、编辑、擦除和背景清理')))
                ),
                React.createElement('div', { className: 'dsh-canvas-engine-inline-actions' },
                  !(imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.installed) ? React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', disabled: imageSettingsBusy, onClick: installDshCodex }, imageSettingsBusy ? '检查中…' : '检查兼容组件') : null,
                  imageSettings.health && imageSettings.health.dshCodex && imageSettings.health.dshCodex.installed && !imageSettings.health.dshCodex.authenticated ? React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', disabled: imageSettingsBusy, onClick: startCodexLogin }, imageSettingsBusy ? '处理中…' : '使用 ChatGPT 登录') : null,
                  React.createElement('button', { className: 'dsh-canvas-tb', disabled: imageSettingsBusy, onClick: () => refreshImageSettings('状态已刷新') }, '刷新状态'),
                  React.createElement('button', { className: 'dsh-canvas-tb', disabled: imageSettingsBusy, onClick: askDshToConfigure }, '请 DSH 检查订阅')
                )
              ) : React.createElement('div', { className: 'dsh-canvas-engine-setup' },
                React.createElement('div', { className: 'dsh-canvas-engine-api-grid' },
                  React.createElement('label', { className: 'dsh-canvas-engine-field' }, React.createElement('span', null, 'API 地址', React.createElement('small', null, '须为 HTTPS，带或不带 /v1 均可')), React.createElement('input', {
                    value: imageSettings.apiBaseUrl || '', placeholder: 'https://api.example.com',
                    onFocus:e => { e.target.dataset.originalUrl = imageSettings.apiBaseUrl?.trim() || ''; },
                    onChange:e => setImageSettings({ ...imageSettings, apiBaseUrl:e.target.value, requireKey:true,
                      ...(e.target.dataset.originalUrl ? {apiKey:'', notice:'地址已变更，请重新填写 API Key。'} : {notice:''}) })
                  })),
                  React.createElement('label', { className: 'dsh-canvas-engine-field' }, React.createElement('span', null, '模型名称', React.createElement('small', null, '服务商提供的图片编辑模型 ID')), React.createElement('input', { value: imageSettings.apiModel || '', onChange: (e) => setImageSettings({ ...imageSettings, apiModel: e.target.value }), placeholder: 'gpt-image-2' })),
                  React.createElement('label', { className: 'dsh-canvas-engine-field dsh-canvas-engine-key' }, React.createElement('span', null, 'API Key', React.createElement('small', null, !imageSettings.requireKey && imageSettings.health?.api?.configured ? '已安全保存，留空保持原密钥' : '仅保存到本机用户目录，不进入项目')), React.createElement('input', { type: 'password', autoComplete: 'new-password', value: imageSettings.apiKey || '', onChange: (e) => setImageSettings({ ...imageSettings, apiKey: e.target.value }), placeholder: !imageSettings.requireKey && imageSettings.health?.api?.configured ? '••••••••（已配置）' : 'sk-…' }))
                ),
                React.createElement('div', { className: 'dsh-canvas-engine-inline-actions' },
                  React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', disabled: imageSettingsBusy || imageSetupIncomplete || (!(imageSettings.health && imageSettings.health.api && imageSettings.health.api.configured) && !String(imageSettings.apiKey || '').trim()), onClick: testApiSettings }, imageSettingsBusy ? '检测中…' : '保存并检测连接')
                )
              ),
              imageSettings.error ? E('div', {role:'alert',className:'dsh-canvas-engine-error'},imageSettings.error) : null,
              imageSettings.notice ? E('div', {role:'status',className:'dsh-canvas-engine-notice'},imageSettings.notice) : null,
              React.createElement(ToolchainCard, { toolchain, onRefresh: () => { fetch('/dsh-canvas/toolchain-status').then((r) => r.json()).then((d) => { if (d && d.ok) setToolchain(d.status); }).catch(() => {}); } }),
              E('div', {className:'dsh-canvas-engine-note'}, imageSetupIncomplete ?
                '请先补全 API 地址、模型名称和密钥。密钥仅保存在本机。' : '已保存的密钥不会显示在画布项目中。请勿在聊天中粘贴密钥。'),
              React.createElement('div', { className: 'dsh-canvas-project-actions' },
                React.createElement('button', { className: 'dsh-canvas-tb', disabled: imageSettingsBusy, onClick: close }, '关闭'),
                React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', disabled: imageSettingsBusy || imageSetupIncomplete, onClick: saveImageSettings }, imageSettingsBusy ? '保存中…' : '保存设置')
              )
            )
          )
        ),
        guideOpen && on && E(CanvasGuide, {video:videoMode,ready:imageReady,selected:imageIds.length,exportCount,
          close:()=>setGuideOpen(false), actions:{
            new:startProject, open:openProjectList, pick:pickDesign, fit:fitImages, export:exportImages,
            send:sendImages, video:()=>switchWorkspace(true), image:()=>switchWorkspace(false),
            models:openVideoSettings, settings:openImageSettings, save:()=>saveExplicitly(false)
          }}),
        projectDialog && on ? E(WorkbenchDialog, { className:'dsh-canvas-project-dialog', label:'画布项目', page:projectDialog.mode,
          onClose:()=>{
            if (projectDialog.busy) return;
            if (['rename','archive'].includes(projectDialog.mode)) backToProjects();
            else setProjectDialog(null);
          } },
          projectDialog.mode === 'new' ? React.createElement(React.Fragment, null,
            E('div', { className: 'dsh-canvas-project-dialog-title' }, projectDialog.files ? '为设计稿新建项目' : '新建画布项目'),
            projectDialog.files && E('div',{className:'cw-file-line'},
              benchIcon('assets',18),E('span',{title:projectDialog.files[0].name},projectDialog.files[0].name),
              E('strong',null,'共 '+projectDialog.files.length+' 个文件')),
            projectDialog.ignored > 0 && E('small',{role:'status'},'已跳过 '+projectDialog.ignored+' 个不支持或为空的文件'),
            E('label',{className:'cw-name-field'}, '项目名称',
              E('input', {className:'dsh-canvas-project-input', maxLength:80, 'aria-label':'项目名称', disabled:projectDialog.busy,
                'aria-invalid':!!(projectDialog.error || projectDialog.value && nameProblem),
                'aria-describedby':'cw-name-help', value:projectDialog.value, placeholder:'例如  夏季新品海报',
                onChange:e => setProjectDialog({...projectDialog,error:'',value:e.target.value}),
                onKeyDown:e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing && !e.isComposing && e.keyCode!==229){e.preventDefault();void createProject();}}})),
            E('div',{id:'cw-name-help','aria-live':'polite'},
              projectDialog.error || (nameProblem && projectDialog.value)
                ? E('div',{role:'alert',className:'dsh-canvas-project-error'},projectDialog.error || nameProblem)
                : E('div',{className:'dsh-canvas-project-subtitle'},'项目会自动保存在当前工作区，可从左上角的项目菜单找回。')),
            E('div',{className:'dsh-canvas-browser-path cw-save-path',title:projectInfo.cwd},benchIcon('folder',16),
              E('span',null,projectInfo.cwd), !nameProblem && E('strong',null,' / '+projectDialog.value.trim())),
            React.createElement('div', { className: 'dsh-canvas-project-actions' },
              React.createElement('button', { className: 'dsh-canvas-tb', disabled: projectDialog.busy, onClick: () => setProjectDialog(null) }, '取消'),
              E('button', {className:'dsh-canvas-tb dsh-canvas-project-confirm',disabled:projectDialog.busy || !!nameProblem,onClick:createProject},
                projectDialog.busy ? '创建中…' : projectDialog.files ? '创建并导入' : '创建并打开')
            )
          ) : projectDialog.mode === 'rename' ? React.createElement(React.Fragment, null,
            React.createElement('div', { className: 'dsh-canvas-project-dialog-title' }, '重命名项目'),
            React.createElement('div', { className: 'dsh-canvas-project-subtitle' }, '项目文件夹会同步改名，画布内容和图片不会改变。'),
            E('label',{className:'cw-name-field'}, '新项目名称',
              E('input',{className:'dsh-canvas-project-input',maxLength:80,disabled:projectDialog.busy,
                'aria-invalid':!!(nameProblem||projectDialog.error),'aria-describedby':'cw-rename-hint',
                value:projectDialog.value,onChange:e=>setProjectDialog({...projectDialog,value:e.target.value,error:''}),
                onKeyDown:e=>{if(e.key==='Enter' && !e.nativeEvent.isComposing && !e.isComposing && e.keyCode!==229){
                  e.preventDefault(); renameProject(projectDialog.item,projectDialog.value);
                }}})),
            E('div',{id:'cw-rename-hint','aria-live':'polite'},
              projectDialog.error || nameProblem ? E('div',{className:'dsh-canvas-project-error',role:'alert'},projectDialog.error || nameProblem)
                : E('div',{className:'dsh-canvas-project-subtitle'},'原名称　'+projectDialog.item.name)),
            React.createElement('div', { className: 'dsh-canvas-project-actions' },
              E('button',{className:'dsh-canvas-tb',disabled:projectDialog.busy,onClick:backToProjects},'取消'),
              E('button',{className:'dsh-canvas-tb dsh-canvas-project-confirm',
                disabled:projectDialog.busy || !!nameProblem || projectDialog.item.name===projectDialog.value.trim(),
                onClick:()=>renameProject(projectDialog.item,projectDialog.value)},projectDialog.busy?'重命名中…':'保存名称')
            )
          ) : projectDialog.mode === 'archive' ? E(React.Fragment,null,
            E('div',{className:'dsh-canvas-project-dialog-title'},'将项目移到回收目录？'),
            E('div',{className:'cw-archive-path'}, E('strong',null,projectDialog.item.name),E('div',null,projectDialog.item.path)),
            E('div',{className:'dsh-canvas-project-subtitle'},
              projectInfo.project===projectDialog.item.path && '当前画布会保存并关闭。',
              '项目和素材会一起移入同级的「已删除画布项目」文件夹。需要恢复时，可在文件管理器里把项目移回原目录。'),
            projectDialog.error && E('div',{className:'dsh-canvas-project-error',role:'alert'},projectDialog.error),
            E('div',{className:'dsh-canvas-project-actions'},
              E('button',{className:'dsh-canvas-tb',disabled:projectDialog.busy,onClick:backToProjects},'取消'),
              E('button',{className:'dsh-canvas-tb cw-archive-button',disabled:projectDialog.busy,
                onClick:()=>deleteProject(projectDialog.item)},projectDialog.busy?'移动中…':'移到回收目录'))
          ) : projectDialog.mode === 'list' ? React.createElement(React.Fragment, null,
            projectDialog.reason === 'auto-add' ? E('div',{className:'dsh-canvas-project-reason'},'请选择或新建项目，生成的图片会自动加入画布。关闭后，本次需手动加入。') : null,
            React.createElement('div', { className: 'dsh-canvas-project-dialog-heading' },
              React.createElement('div', null,
                React.createElement('div', { className: 'dsh-canvas-project-dialog-title' }, projectDialog.reason === 'auto-add' ? '选择画布项目' : '管理项目'),
                React.createElement('div', { className: 'dsh-canvas-project-subtitle' }, '项目独立保存，切换聊天后仍可重新打开。')
              ),
              React.createElement('button', { className: 'dsh-canvas-project-dialog-close', title: '关闭', 'aria-label':'关闭项目管理', onClick: () => setProjectDialog(null) }, '×')
            ),
            projectInfo.project ? React.createElement('div', { className: 'dsh-canvas-project-current' },
              React.createElement('span', { className: 'dsh-canvas-project-current-icon' }, benchIcon('stack')),
              React.createElement('span', { className: 'dsh-canvas-project-current-main' },
                React.createElement('small', null, '当前项目 · ' + phaseLabel),
                React.createElement('strong', null, basename(projectInfo.project)),
                React.createElement('code', { title: projectInfo.project }, projectInfo.project)
              ),
            React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-open-folder', onClick: openProjectFolder }, '打开项目文件夹')
            ) : React.createElement('div', { className: 'dsh-canvas-project-current dsh-canvas-project-current-empty' }, '尚未选择项目，可新建或从文件夹导入。'),
            React.createElement('div', { className: 'dsh-canvas-project-section-title' }, '最近项目'),
            projectList.items.length > 3 ? React.createElement('input', { className: 'dsh-canvas-project-input', type: 'search', placeholder: '搜索项目', value: projectSearch, onChange: event => setProjectSearch(event.target.value) }) : null,
            React.createElement('div', { className: 'dsh-canvas-project-list' },
              projectList.loading ? React.createElement('div', { className: 'dsh-canvas-project-empty' }, '正在查找项目…') : null,
              projectList.error ? React.createElement('div', { className: 'dsh-canvas-project-empty dsh-canvas-project-error' }, projectList.error) : null,
              !projectList.loading && !projectList.error && !projectList.items.length ? React.createElement('div', { className: 'dsh-canvas-project-empty' }, '当前目录还没有画布项目') : null,
              projectSearch && !visibleProjects.length ? React.createElement('div', { className: 'dsh-canvas-project-empty' }, '没有匹配的项目') : null,
              visibleProjects.map((item) => React.createElement('div', { key: item.path, className: 'dsh-canvas-project-card' + (projectInfo.project === item.path ? ' dsh-canvas-project-card-current' : '') },
                React.createElement('button', { className: 'dsh-canvas-project-card-open', title: '打开“' + item.name + '”', onClick: () => { if (projectInfo.project !== item.path || status === 'error') loadProject({ ...projectInfo, project: item.path }, true); setProjectDialog(null); } },
                  React.createElement('span', { className: 'dsh-canvas-project-card-icon' }, benchIcon(projectInfo.project === item.path ? 'stack' : 'folder')),
                  React.createElement('span', { className: 'dsh-canvas-project-card-main' }, React.createElement('strong', null, item.name), React.createElement('small', null, item.images + ' 张图片 · ' + item.elements + ' 个元素')),
                  React.createElement('time', null, new Date(item.updatedAt).toLocaleDateString())
                ),
                React.createElement('span', { className: 'dsh-canvas-project-card-actions' },
                  E('button',{title:'重命名项目','aria-label':'重命名“'+item.name+'”',onClick:()=>setProjectDialog({mode:'rename',item,value:item.name})},'重命名'),
                  E('button',{className:'dsh-canvas-project-card-delete',title:'移到回收目录','aria-label':'删除“'+item.name+'”',onClick:()=>setProjectDialog({mode:'archive',item})},'删除')
                )
              ))
            ),
            React.createElement('div', { className: 'dsh-canvas-project-actions' },
              React.createElement('button', { className: 'dsh-canvas-tb', title:'在选定的素材文件夹中新建画布项目', onClick: importProject }, '从文件夹建项目'),
              React.createElement('button', { className: 'dsh-canvas-tb', onClick: () => browseDir(projectInfo.cwd) }, '浏览其他文件夹'),
              React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', onClick: startProject }, '新建项目')
            )
          ) : React.createElement(React.Fragment, null,
            React.createElement('div', { className: 'dsh-canvas-project-dialog-title' }, '选择项目文件夹'),
            React.createElement('div', { className: 'dsh-canvas-browser-path', title: projectDialog.path }, projectDialog.path),
            React.createElement('div', { className: 'dsh-canvas-project-list' },
              projectDialog.loading ? React.createElement('div', { className: 'dsh-canvas-project-empty' }, '加载文件夹…') : null,
              projectDialog.error ? React.createElement('div', { className: 'dsh-canvas-project-empty dsh-canvas-project-error' }, projectDialog.error) : null,
              (projectDialog.entries || []).map((item) => React.createElement('button', { key: item.path, className: 'dsh-canvas-folder-card', onClick: () => browseDir(item.path) }, React.createElement('span', null, benchIcon('folder')), React.createElement('span', null, item.name), React.createElement('span', null, '›')))
            ),
            React.createElement('div', { className: 'dsh-canvas-project-actions' },
              React.createElement('button', { className: 'dsh-canvas-tb', onClick: openProjectList }, '返回项目列表'),
              React.createElement('button', { className: 'dsh-canvas-tb', onClick: () => { const clean = projectDialog.path.replace(/[\\/]+$/, ''); const cut = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\')); const drive = /^[a-z]:/i.test(clean); browseDir(drive && cut <= 2 ? clean.slice(0, 2) + '\\' : cut > 0 ? clean.slice(0, cut) : '/'); } }, '上一级'),
              React.createElement('button', { className: 'dsh-canvas-tb dsh-canvas-project-confirm', onClick: () => { if (projectDialog.path !== projectInfo.project || status === 'error') loadProject({ cwd: projectInfo.cwd, project: projectDialog.path }, true); setProjectDialog(null); } }, '选择此文件夹')
            )
          )
        ) : null,
        materials ? React.createElement('div', { className: 'dsh-materials-overlay' },
          React.createElement('aside', {
            className: 'dsh-materials-panel' + (materialDropActive ? ' is-drop-active' : ''),
            onDragOver: onMaterialDragOver,
            onDragEnter: onMaterialDragOver,
            onDragLeave: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMaterialDropActive(false); },
            onDrop: onMaterialDrop
          },
            React.createElement('div', { className: 'dsh-materials-head' },
              React.createElement('div', null,
                React.createElement('div', { className: 'dsh-materials-title' }, '素材库', React.createElement('span', { className: 'dsh-materials-count' }, materials.files.length + ' 项'))
              ),
              React.createElement('button', { className: 'dsh-materials-close', title: '关闭素材库', 'aria-label': '关闭素材库', onClick: closeMaterials }, benchIcon('close'))
            ),
            React.createElement('div', { className: 'dsh-materials-location' + (materialControlsOpen ? ' is-expanded' : '') },
              React.createElement('div', { className: 'dsh-materials-location-current', title: materials.dir || '' },
                React.createElement('span', { className: 'dsh-materials-location-icon', 'aria-hidden': true }, benchIcon('folder')),
                React.createElement('span', null,
                  React.createElement('strong', null, materials.dir ? basename(materials.dir) : '未选择目录'),
                  React.createElement('small', null, materials.dir || '选择一个独立文件夹作为素材库')
                )
              ),
              React.createElement('button', { onClick: chooseMaterialDirectory, disabled: !!materials.busy }, '切换'),
              React.createElement('button', { className: 'dsh-materials-location-toggle', title: materialControlsOpen ? '收起目录选项' : '展开目录选项', 'aria-expanded': materialControlsOpen ? 'true' : 'false', onClick: () => setMaterialControlsOpen((value) => !value) }, benchIcon(materialControlsOpen ? 'up' : 'down', 14))
            ),
            materialControlsOpen || materialDropActive ? React.createElement('div', { className: 'dsh-materials-extra' },
              E('form', { className: 'cw-folder-entry', onSubmit: event => {
                event.preventDefault();
                const input = event.currentTarget.elements.namedItem('directory');
                const path = input.value.trim().replace(/^["']|["']$/g, '');
                if (!path || materials.busy) return;
                loadMaterialDirectory(path).then(data => { if (data && input.isConnected) input.value = ''; });
              } },
                E('input', { name: 'directory', placeholder: '粘贴素材文件夹路径', 'aria-label': '素材文件夹路径', autoComplete: 'off', disabled: !!materials.busy }),
                E('button', { type: 'submit', disabled: !!materials.busy }, '载入目录')),
              materialLibrary.recent.length ? React.createElement('label', { className: 'dsh-materials-recent' },
                React.createElement('span', null, '最近访问'),
                React.createElement('select', { value: materials.dir || '', disabled: !!materials.busy, onChange: (event) => { if (event.target.value && event.target.value !== materials.dir) { setMaterials((prev) => prev ? { ...prev, busy: true, error: '' } : prev); loadMaterialDirectory(event.target.value).catch((err) => setMaterials((prev) => prev ? { ...prev, busy: false, error: String(err.message || err) } : prev)); } } },
                  materialLibrary.recent.map((path) => React.createElement('option', { key: path, value: path }, basename(path) + ' — ' + path))
                )
              ) : null,
              React.createElement('div', { className: 'dsh-materials-dropzone' },
                React.createElement('strong', null, materialDropActive ? '松开即可存入当前素材库' : '拖入画布图片或本地图片'),
                React.createElement('span', null, '也可把下方素材拖到左侧画布')
              )
            ) : null,
            React.createElement('div', { className: 'dsh-materials-toolbar' },
              React.createElement('label', { className: 'dsh-materials-search' },
                React.createElement('span', null, benchIcon('search',15)),
                React.createElement('input', { value: materialQuery, placeholder: '搜索文件名', onChange: (e) => setMaterialQuery(e.target.value), autoFocus: true })
              ),
              React.createElement('div', { className: 'dsh-materials-toolbar-actions' },
                React.createElement('button', { className: materialSelectMode ? 'is-active' : '', onClick: () => { setMaterialSelectMode((value) => !value); setMaterialSelection([]); }, title: materialSelectMode ? '退出多选' : '批量选择素材' }, materialSelectMode ? '完成' : '多选'),
                React.createElement('button', { onClick: addSelectedToLibrary, 'aria-label': '保存画布选中项', disabled: !!materials.busy || !projectInfo.project, title: '把当前画布中选中的一张或多张图片保存到当前素材库目录' }, benchIcon('plus', 16)),
                React.createElement('button', { onClick: refreshMaterials, 'aria-label': '刷新素材', disabled: !!materials.busy, title: '刷新素材' }, benchIcon('refresh',15)),
                React.createElement('button', { onClick: openMaterialsFolder, 'aria-label': '打开素材目录', disabled: !materials.dir, title: '打开素材目录' }, benchIcon('folder',15))
              )
            ),
            React.createElement('div', { className: 'dsh-materials-organize' },
              React.createElement('label', { className: 'dsh-materials-sort' },
                React.createElement('span', null, '整理'),
                React.createElement('select', { value: materialSort, onChange: (event) => { const next = event.target.value; setMaterialSort(next); try { window.localStorage.setItem(MATERIAL_SORT_KEY, JSON.stringify(next)); } catch (err) {} } },
                  React.createElement('option', { value: 'time' }, '修改时间'),
                  React.createElement('option', { value: 'type' }, '文件类型'),
                  React.createElement('option', { value: 'pixels' }, '图片尺寸'),
                  React.createElement('option', { value: 'bytes' }, '文件大小'),
                  React.createElement('option', { value: 'name' }, '文件名称')
                )
              ),
              React.createElement('div', { className: 'dsh-materials-tagfilter' },
                React.createElement('span', { className: 'dsh-materials-tagfilter-label' }, '标记'),
                React.createElement('button', { className: 'dsh-materials-tagall' + (materialTagFilter ? '' : ' is-active'), title: '显示全部素材', onClick: () => setMaterialTagFilter('') }, '全部'),
                MATERIAL_TAG_COLORS.map((color) => React.createElement('button', {
                  key: color.id,
                  className: 'dsh-materials-tagdot' + (materialTagFilter === color.id ? ' is-active' : ''),
                  style: { background: color.hex },
                  title: (materialTagFilter === color.id ? '取消' : '只看') + color.label + '色标记',
                  'aria-label': (materialTagFilter === color.id ? '取消' : '只看') + color.label + '色标记',
                  onClick: () => setMaterialTagFilter(materialTagFilter === color.id ? '' : color.id)
                })),
                Object.values(materialTags).length
                  ? React.createElement('span', { className: 'dsh-materials-tagfilter-count' }, Object.values(materialTags).filter(Boolean).length + ' 项已标记')
                  : null
              )
            ),
            materials.error ? React.createElement('div', { className: 'dsh-materials-error' }, materials.error) : null,
            React.createElement('div', { className: 'dsh-materials-body' },
              materials.busy && !materials.files.length
                ? React.createElement('div', { className: 'dsh-materials-empty' }, React.createElement('strong', null, '正在读取素材…'))
                : !materials.files.length
                ? React.createElement('div', { className: 'dsh-materials-empty' }, React.createElement('strong', null, '还没有常用素材'), React.createElement('span', null, '在画布中选中图片，再点击“保存画布选中项”；也可以直接把图片放进素材目录。'))
                : !filteredMaterials.length
                ? React.createElement('div', { className: 'dsh-materials-empty' }, React.createElement('strong', null, '没有匹配的素材'), React.createElement('span', null, '换个关键词，或清空搜索条件。'))
                : React.createElement('div', { className: 'dsh-materials-grid' },
                    filteredMaterials.map((item) => {
                      const tagColor = MATERIAL_TAG_COLORS.find((c) => c.id === materialTags[item.name]) || null;
                      return React.createElement('div', {
                        key: item.name,
                        className: 'dsh-materials-item' + (materialSelection.includes(item.name) ? ' is-selected' : '') + (tagColor ? ' is-tagged is-tag-' + tagColor.id : ''),
                        role: 'button', tabIndex: 0, draggable: true,
                        onDragStart: (event) => startMaterialDrag(event, item),
                        onClick: event => {
                          clearTimeout(previewTimer.current);
                          if (materialSelectMode) return toggleMaterialSelection(item);
                          if (event.metaKey || event.ctrlKey || event.shiftKey) {
                            setMaterialSelectMode(true); setMaterialSelection([item.name]); return;
                          }
                          if (event.detail > 1) return sendMaterialToCanvas(item);
                          previewTimer.current = setTimeout(() => setMaterialPreview(item), 205);
                        },
                        onPointerDown: () => clearTimeout(previewTimer.current),
                        onKeyDown: (event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); materialSelectMode ? toggleMaterialSelection(item) : setMaterialPreview(item); } },
                        title: (materialSelectMode ? '点击勾选或取消，可连续选择多张' : '拖入画布；单击预览；双击加入画布') + '\n' + (item.width && item.height ? item.width + '×' + item.height + ' · ' : '') + Math.max(1, Math.round((item.size || 0) / 1024)) + ' KB · ' + (item.mtime ? new Date(item.mtime).toLocaleString() : '')
                      },
                        React.createElement('button', {
                          className: 'dsh-materials-tagset' + (tagColor ? ' is-set' : ''),
                          style: tagColor ? { background: tagColor.hex } : undefined,
                          title: tagColor ? '当前' + tagColor.label + '色标记，点击修改' : '设置颜色标记',
                          'aria-label': '设置颜色标记 ' + item.name,
                          onClick: (event) => { event.preventDefault(); event.stopPropagation(); setMaterialTagMenu(materialTagMenu && materialTagMenu.names.length === 1 && materialTagMenu.names[0] === item.name ? null : { names: [item.name] }); }
                        }, tagColor ? '' : benchIcon('tag', 14)),
                        materialSelectMode
                          ? React.createElement('span', { className: 'dsh-materials-check', 'aria-hidden': true }, materialSelection.includes(item.name) ? '✓' : '')
                          : E(React.Fragment, null,
                            E('button', { className: 'cw-quick-add', title: '直接加入画布', 'aria-label': '加入画布 ' + item.name,
                              onClick: event => { event.stopPropagation(); sendMaterialToCanvas(item); } }, benchIcon('plus', 16)),
                            React.createElement('button', { className: 'dsh-materials-zoom', title: '放大查看', 'aria-label': '放大查看 ' + item.name, onClick: (event) => { event.preventDefault(); event.stopPropagation(); setMaterialPreview(item); } }, benchIcon('expand', 14))),
                        React.createElement('span', { className: 'dsh-materials-thumb' },
                          React.createElement('img', { src: '/dsh-canvas/image?path=' + encodeURIComponent(materials.dir + '/' + item.name), loading: 'lazy', alt: item.name })
                        ),
                        React.createElement('span', { className: 'dsh-materials-meta' },
                          React.createElement('span', { className: 'dsh-materials-item-name' }, item.name.replace(/\.[^.]+$/, '')),
                          React.createElement('span', { className: 'dsh-materials-item-info' }, (item.width && item.height ? item.width + '×' + item.height + ' · ' : '') + Math.max(1, Math.round((item.size || 0) / 1024)) + ' KB')
                        )
                      );
                    })
                  )
            ),
            materialSelectMode ? React.createElement('div', { className: 'dsh-materials-selectionbar is-visible' },
              React.createElement('div', { className: 'dsh-materials-selection-summary' },
                React.createElement('strong', null, '已选 ' + selectedMaterials.length + ' 项'),
                React.createElement('button', { onClick: () => setMaterialSelection(filteredMaterials.map(item => item.name)), disabled: !filteredMaterials.length }, '全选结果'),
                React.createElement('button', { onClick: () => setMaterialSelection([]), disabled: !selectedMaterials.length }, '取消选择')
              ),
              React.createElement('div', { className: 'dsh-materials-selection-actions' },
                React.createElement('button', { onClick: () => setMaterialTagMenu({ names: materialSelection.slice() }), disabled: !selectedMaterials.length, title: '为选中的素材设置 Mac 式颜色标记' }, '标记'),
                React.createElement('button', { className: 'is-primary', onClick: addSelectedMaterialsToCanvas, disabled: !selectedMaterials.length }, '加入画布'),
                React.createElement('button', { onClick: attachSelectedMaterialsToChat, disabled: !selectedMaterials.length }, '附加到聊天'),
                React.createElement('button', { className: 'is-danger', onClick: deleteSelectedMaterials, disabled: !selectedMaterials.length || !!materials.busy }, '删除')
              )
            ) : null,
            materialTagMenu ? React.createElement('div', { className: 'dsh-materials-tagmenu', role: 'dialog', 'aria-label': '颜色标记' },
              React.createElement('div', { className: 'dsh-materials-tagmenu-title' }, '标记 ' + materialTagMenu.names.length + ' 项'),
              React.createElement('div', { className: 'dsh-materials-tagmenu-row' },
                MATERIAL_TAG_COLORS.map((color) => React.createElement('button', {
                  key: color.id,
                  className: 'dsh-materials-tagdot',
                  style: { background: color.hex },
                  title: '标记为' + color.label + '色',
                  'aria-label': '标记为' + color.label + '色',
                  onClick: () => { const names = materialTagMenu.names.slice(); setMaterialTagMenu(null); applyMaterialTag(names, color.id); }
                }))
              ),
              React.createElement('div', { className: 'dsh-materials-tagmenu-actions' },
                React.createElement('button', { onClick: () => { const names = materialTagMenu.names.slice(); setMaterialTagMenu(null); applyMaterialTag(names, ''); } }, '清除标记'),
                React.createElement('button', { onClick: () => setMaterialTagMenu(null) }, '取消')
              )
            ) : null
          )
        ) : null,
        materialPreview && materials ? E(MaterialViewer, { item: materialPreview, items: filteredMaterials, dir: materials.dir,
          onClose: () => setMaterialPreview(null), onChange: setMaterialPreview, onInsert: sendMaterialToCanvas }) : null,
        automationOpen ? E(CanvasAutomationPanel, { project: projectInfo, selectedIds: batchSelection, selectedCount: batchSelection.length, initialOperation,
          onSubmitted: job => {
            if (projectRef.current.project !== projectInfo.project || projectRef.current.sessionId !== projectInfo.sessionId) return;
            if (job?.total < batchSelection.length) setFeedback('⚠ 已提交 ' + job.total + ' 张，另有 ' + (batchSelection.length - job.total) + ' 张不支持此操作，请查看任务明细');
            setAutomationOpen(false);
            setBatchHidden('');
            liveBatch.current?.wake(0);
          },
          onClose: () => setAutomationOpen(false)
        }) : null,
        layeredImage && layeredImage.project.project === projectRef.current.project && layeredImage.project.cwd === projectRef.current.cwd ? React.createElement(LayeredImagePanel, {
          key: layeredImage.key,
          data: layeredImage.data,
          hidden: !!layeredImage.hidden,
          project: layeredImage.project,
          initialTaskId: layeredImage.initialTaskId,
          automationLimits: layeredImage.automationLimits,
          model: activeChatModelSelection || {},
          getModel: () => activeChatModelSelection || {},
          onClose: () => setLayeredImage(previous => previous ? { ...previous, hidden: true } : null),
          onFile: (image) => {
            if (!image || !image.path || layeredImage.project.project !== projectRef.current.project || layeredImage.project.cwd !== projectRef.current.cwd) return;
            const linked = ((latestSnapshot.current || {}).elements || []).some(e => e && !e.isDeleted && e.customData && e.customData.dshSourcePath === image.path);
            if (linked || queuedDiskPaths.current.has(image.path) || knownDiskPaths.current && knownDiskPaths.current.has(image.path)) { setFeedback('该文件已在画布中：' + image.name); return; }
            queuedDiskPaths.current.add(image.path);
            if (knownDiskPaths.current) knownDiskPaths.current.add(image.path);
            pendingRef.current.push({ ...image, explicit: true }); flushPending();
            setFeedback('✓ 拆层文件已加入画布：' + image.name);
          }
        }) : null,
        textRebuild ? React.createElement(TextRebuildPanel, {
          data: textRebuild,
          onClose: () => { if (!textRebuild.busy) setTextRebuild(null); },
          onDetect: detectTextRebuild,
          onSelectionsChange: updateTextRebuildSelections,
          onExport: exportTextRebuild
        }) : null,
        chatAllowed && !chatVisible ? E('button', {
          type: 'button', className: 'cw-chat-resume', 'aria-label': '展开画布对话',
          onClick: () => { setChatMode('compose'); focusCanvasComposer(); }
        }, benchIcon('chat'), clipTarget ? clipTarget.label + (clipTarget.version ? ' '+clipTarget.version : '') :
          videoMode ? '视频对话' : '画布对话', benchIcon('up', 14)) : null,
        comparing && !videoMode && imageReady ? E(MaterialViewer,{...comparing,key:comparing.items[0]?.id,compare:true,
          onChange:item=>setComparing({...comparing,item}),onClose:()=>setComparing(null)}) : null,
        E('div', { className: 'dsh-canvas-frame-wrap',style:expanded ? undefined : {'--rail':railWidth+'px'} }, imageRail,
          E('div',{className:'cw-image-stage',inert:!imageReady || videoMode ? '' : undefined,style:{left:imageReady && !editorVisible ? 'var(--rail)' : 0}},iframe,
            imageReady ? E(ImageStrip, {
              key: projectInfo.project, bridge: imageStrip, snapshot: latestSnapshot, token: canvasLoadToken, panelWidth:panelWidth-railWidth, post,
              hidden: videoMode || !on || editorVisible || !!(materials || automationOpen || projectDialog || imageSettings || textRebuild || (layeredImage && !layeredImage.hidden))
            }) : null),
          !videoMode && batchStatus && batchStatus.key !== batchHidden && !materials && !automationOpen && !editorVisible && !projectDialog && !imageSettings && !modelDialog && !textRebuild && (!layeredImage || layeredImage.hidden) ?
            E('div', { className: 'cw-live', role: 'status' },
              E('button', { onClick: () => { setInitialOperation(''); setAutomationOpen(true); }, title: '打开批处理任务' },
                benchIcon('tasks', 16), batchStatus.done ? batchStatus.done + ' 个结果已加入画布' :
                  [batchStatus.running && batchStatus.running + ' 项处理中', batchStatus.count && batchStatus.count + ' 项已加入',
                    batchStatus.review && batchStatus.review + ' 项需查看'].filter(Boolean).join(' · ') || '正在加入画布'),
              E('button', { title: '查看全部结果', 'aria-label': '查看全部结果', onClick: () => post({ type: 'fit-artboard', token: canvasLoadToken.current }) }, benchIcon('fit', 16)),
              E('button', { title: '收起任务提示', 'aria-label': '收起任务提示', onClick: () => setBatchHidden(batchStatus.key) }, benchIcon('close', 15))) : null,
          videoOpened && projectInfo.project && status === 'ready' && !sceneBusy ? E(VideoWorkspace, {
            key: 'film-' + projectInfo.project, controlRef:graphControl, context: projectInfo, snapshot: latestSnapshot, setVideoTarget,
            dim: videoDim, toggleDim: toggleVideoDim,
            active: videoMode && on, bridge: videoBridge, selected: batchSelection, back: payload=>switchWorkspace(false,payload), saveScene: flushSave,
            transfer:transfer?.token===canvasLoadToken.current ? transfer : null,consumeTransfer:setTransfer,
            importFrame: async ({dataURL, name, frame}, signal) => {
              const binding = canvasLoadToken.current;
              const requestId = graphId();
              const check = () => {
                signal.throwIfAborted();
                if (binding !== canvasLoadToken.current || projectInfo.project !== projectRef.current.project || switchingProject.current)
                  throw new Error('项目已切换，已停止导入');
              };
              check();
              if (frame) {
                const scene=latestSnapshot.current;
                const match=imagesInReadingOrder(scene?.elements || []).find(el=>{
                  const saved=el.customData?.dshVideoFrame;
                  return saved?.id===frame.id && saved.file===frame.file && saved.time===frame.time &&
                    scene.files?.[el.fileId]?.dataURL===dataURL;
                });
                if (match) return match.id;
              }
              post({ type: 'add-image', explicit: true, url: dataURL, name, sourceElementId:frame?.origin,
                customData: { dshVideoRequest: requestId, ...(frame ? {dshVideoFrame:frame} : {}) } });
              const start = Date.now();
              while (Date.now() - start < 20000) {
                await new Promise(resolve => setTimeout(resolve, 110));
                check();
                const item = latestSnapshot.current?.elements?.find(el => !el.isDeleted && el.customData?.dshVideoRequest === requestId);
                if (!item) continue;
                await flushSave();
                check();
                videoBridge.current?.(latestSnapshot.current);
                return item.id;
              }
              throw new Error('图片未及时加入，请在图文画布核对素材');
            }
          }) : null,
          !projectInfo.project && !sceneBusy && status!=='error' && E(CanvasWelcome,{
            video:videoMode, start:startProject, open:openProjectList, choose:pickDesign,
            onFiles:files=>importDesign(files,{target:projectInfo,token:canvasLoadToken.current}), list:projectList,
            resume:item=>loadProject({...projectInfo,project:item.path},true)
          }),
          sceneBusy || status === 'error' ? E('div', { className: 'cw-loading', role: 'status' },
            status === 'error' ? E('button', { className: 'dsh-canvas-tb', onClick: openProjectList }, '恢复失败，重新打开项目') : '正在恢复画布…'
          ) : null
        )
      );
    }

