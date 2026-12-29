    // 聊天输入区的生图比例选择：值域与宿主 image-engine-settings 白名单一一对应。
    // 聊天生图和聊天编辑共用设置，画布编辑及擦除跟随原图尺寸。
    const IMAGE_RATIO_OPTIONS = [
      { value: '1024x1024', label: '1:1', px: '1024×1024', icon: [15, 15] },
      { value: '1536x1024', label: '3:2', px: '1536×1024', icon: [18, 12] },
      { value: '1024x1536', label: '2:3', px: '1024×1536', icon: [12, 18] },
      { value: '1280x960', label: '4:3', px: '1280×960', icon: [18, 13.5] },
      { value: '960x1280', label: '3:4', px: '960×1280', icon: [13.5, 18] },
      { value: '1920x1080', label: '16:9', px: '1920×1080', icon: [20, 11.25] },
      { value: '1080x1920', label: '9:16', px: '1080×1920', icon: [11.25, 20] },
      { value: '2560x1080', label: '21:9', px: '2560×1080', icon: [21, 9] },
      { value: '1080x2560', label: '9:21', px: '1080×2560', icon: [9, 21] },
      { value: '2048x1024', label: '2:1', px: '2048×1024', icon: [20, 10] },
      { value: '1024x2048', label: '1:2', px: '1024×2048', icon: [10, 20] },
      { value: '1280x1024', label: '5:4', px: '1280×1024', icon: [17, 13.6] },
      { value: '1024x1280', label: '4:5', px: '1024×1280', icon: [13.6, 17] }
    ];
    const IMAGE_COUNT_OPTIONS = [1, 2, 4, 5, 8];
    function ratioOptionLabel(option) {
      return option.label + (option.tag ? ' ' + option.tag : '');
    }

    // 这是整个应用共用的设置。输入框切换会话时可重挂载，读写顺序不能依赖单个组件。
    function createRatioSettings() {
      const listeners = new Set();
      const saved = { imageSize: 'auto', imageCount: 1 };
      const pending = {};
      const errors = {};
      let queue = Promise.resolve();
      let reading = false;
      const snapshot = () => ({
        ...saved, ...pending, saving: Object.keys(pending).length > 0,
        error: Object.values(errors).join('，')
      });
      const notify = () => listeners.forEach((fn) => fn(snapshot()));
      const request = async (options) => {
        const response = await fetch('/dsh-canvas/image-settings', options);
        const data = await response.json();
        if (!response.ok || !data || !data.ok) throw new Error('设置请求失败');
        return data;
      };
      function read() {
        if (reading) return queue;
        reading = true;
        queue = queue.then(async () => {
          try {
            const data = await request({ cache: 'no-store' });
            if (data.imageSize) saved.imageSize = data.imageSize;
            if (data.imageCount) saved.imageCount = Number(data.imageCount);
            delete errors.read;
          } catch (_) { errors.read = '无法读取生图设置'; }
          reading = false;
          notify();
        });
        return queue;
      }
      function select(key, value) {
        if (!reading && !errors.read && !errors[key] && snapshot()[key] === value) return queue;
        pending[key] = value;
        delete errors[key];
        notify();
        queue = queue.then(async () => {
          // 连点同一项时只提交最新选择。不同字段单独提交，不覆盖用户的引擎设置。
          if (pending[key] !== value) return;
          try {
            const data = await request({
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ [key]: value })
            });
            // 旧版 POST 回执不带 imageSize。
            saved[key] = data[key] ?? value;
          } catch (_) {
            if (pending[key] === value) errors[key] = (key === 'imageSize' ? '比例' : '数量') + '保存失败，请重试';
          }
          if (pending[key] === value) delete pending[key];
          notify();
        });
        return queue;
      }
      return {
        snapshot, select,
        subscribe(fn) {
          if (!listeners.size) read();
          listeners.add(fn);
          fn(snapshot());
          return () => { listeners.delete(fn); };
        },
        retryRead() { if (errors.read) read(); }
      };
    }
    const chatRatioSettings = createRatioSettings();

    function ratioPopoverStyle(rect, right, height) {
      const width = Math.min(328, Math.max(0, right - 16));
      const above = rect.top - 16;
      const below = height - rect.bottom - 16;
      return {
        left: Math.max(8, Math.min(rect.left, right - width - 8)), width,
        ...(above >= below ? { bottom: height - rect.top + 8 } : { top: rect.bottom + 8 }),
        transform: 'none', maxHeight: Math.max(0, above, below),
        overflowY: 'auto', overscrollBehavior: 'contain'
      };
    }

    const chatDesignStyles = `
      .dsh-canvas-dock {
        --cd-ink:var(--dsw-alias-label-primary,#222d41); --cd-muted:var(--dsw-alias-label-secondary,#586881);
        --cd-line:var(--dsw-alias-border-l2,#dae1ee); --cd-paper:var(--dsw-alias-bg-layer-1,#fff);
        --cd-blue:#365bd8; --cd-tint:color-mix(in srgb,var(--cd-blue) 9%,var(--cd-paper));
        --cd-soft:color-mix(in srgb,var(--cd-ink) 4%,var(--cd-paper));
        flex-wrap:wrap; gap:7px; padding:4px 0; font:12px/1.45 "PingFang SC","Microsoft YaHei",sans-serif;
      }
      [data-ds-dark-theme] .dsh-canvas-dock {
        --cd-blue:#9bb1ff; --cd-paper:var(--dsw-alias-bg-layer-1,#222733);
        --cd-ink:var(--dsw-alias-label-primary,#edf2fd); --cd-line:var(--dsw-alias-border-l2,#3a4458);
        --cd-muted:var(--dsw-alias-label-secondary,#acb7cd)
      }
      .dsh-canvas-dock :is(.dsh-canvas-mode,.dsh-canvas-ratio-chip) {
        height:30px;box-sizing:border-box;font-size:12px;font-weight:500;padding:0 9px;
        color:var(--cd-ink);background:var(--cd-paper);border:1px solid var(--cd-line);border-radius:9px;gap:6px;
      }
      .dsh-canvas-dock :is(.dsh-canvas-mode-on,.dsh-canvas-ratio-chip[aria-expanded=true]) {
        background:var(--cd-tint);border-color:color-mix(in srgb,var(--cd-blue) 32%,var(--cd-paper));color:var(--cd-blue)
      }
      .dsh-canvas-dock button:hover {border-color:var(--cd-blue);background:var(--cd-tint);color:var(--cd-blue)}
      .dsh-canvas-dock button:focus-visible {outline:2px solid var(--cd-blue);outline-offset:1px}
      .dsh-canvas-dock .dsh-canvas-mode-state {
        width:22px;height:13px;padding:2px;border-radius:20px;background:var(--cd-muted);
        opacity:1;box-sizing:border-box;display:flex
      }
      .dsh-canvas-dock .dsh-canvas-mode-state:before {content:"";width:9px;height:9px;background:white;border-radius:10px}
      .dsh-canvas-dock .dsh-canvas-mode-on .dsh-canvas-mode-state {background:#365bd8;justify-content:flex-end}
      .dsh-canvas-dock .dsh-canvas-ratio-chip-caret {display:inline-flex;transform:none}
      .dsh-canvas-ratio-chip[aria-expanded=true] .dsh-canvas-ratio-chip-caret {transform:rotate(180deg)}
      .dsh-canvas-dock .dsh-canvas-ratio-pop {
        background:var(--cd-paper);border-color:var(--cd-line);color:var(--cd-ink);text-align:left;
        gap:10px;padding:14px;border-radius:15px;box-shadow:0 12px 36px #10193120,0 2px 6px #0f193112
      }
      .dsh-canvas-dock .dsh-canvas-ratio-pop-title {
        display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--cd-ink)
      }
      .dsh-canvas-ratio-pop-title svg {color:var(--cd-blue)}
      .dsh-canvas-dock .dsh-canvas-ratio-count-row {grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;background:var(--cd-soft);border-radius:9px;padding:3px}
      .dsh-canvas-dock .dsh-canvas-ratio-count {border:1px solid transparent;color:var(--cd-muted);padding:5px 1px;white-space:nowrap}
      .dsh-canvas-dock .dsh-canvas-ratio-count.is-selected {color:white;background:#365bd8;border-color:#365bd8}
      .dsh-canvas-dock .dsh-canvas-ratio-card,.dsh-canvas-dock .dsh-canvas-ratio-auto {
        min-height:65px;gap:5px;border-color:var(--cd-line);color:var(--cd-ink);padding:6px 1px;
        font-variant-numeric:tabular-nums;border-radius:9px
      }
      .dsh-canvas-dock .dsh-canvas-ratio-auto {grid-column:span 3;min-height:32px;font-size:12px}
      @container ratio-picker (max-width:278px) {.dsh-canvas-dock .dsh-canvas-ratio-auto {grid-column:span 2}}
      @container ratio-picker (max-width:208px) {.dsh-canvas-dock .dsh-canvas-ratio-auto {grid-column:auto}}
      .dsh-canvas-dock .dsh-canvas-ratio-card-icon {box-sizing:border-box;border:1.5px solid currentColor;background:var(--cd-soft)}
      .dsh-canvas-dock .dsh-canvas-ratio-card-label {color:inherit;font-weight:600}
      .dsh-canvas-dock .dsh-canvas-ratio-card-px {color:var(--cd-muted);font-size:10px}
      .dsh-canvas-dock .dsh-canvas-ratio-pop-note {color:var(--cd-muted);font-size:11px;line-height:1.55;white-space:normal}
      .dsh-canvas-ratio-grid {container:ratio-picker / inline-size}
      .dsh-canvas-dock .dsh-canvas-ratio-grid button:is(.is-selected,:hover) {border-color:var(--cd-blue);background:var(--cd-tint);color:var(--cd-blue)}
      .dsh-canvas-dock .dsh-canvas-ratio-card.is-selected .dsh-canvas-ratio-card-label {color:inherit}
      .dsh-canvas-dock .dsh-canvas-ratio-card.is-selected .dsh-canvas-ratio-card-icon {background:color-mix(in srgb,currentColor 15%,transparent);border-color:currentColor}
      .dsh-canvas-dock .dsh-canvas-attach-state {font-size:11px;overflow-wrap:anywhere;margin:0}
      [data-ds-dark-theme] .dsh-canvas-dock .dsh-canvas-ratio-error {color:#ffac9d}
      .dsh-canvas-dock .dsh-canvas-gen-ask {width:100%;padding:8px;background:var(--cd-tint);border-color:var(--cd-line)}
      .dsh-canvas-dock .dsh-canvas-gen-ask button {color:var(--cd-blue);background:var(--cd-paper);border-color:var(--cd-line)}
    `;

    function videoEditPrompts(kind, voice) {
      if (kind==='images') return [
        ['送视频做分镜','把选中的图片送到视频画布，按顺序写分镜和运动提示词，自动连线，先保存草稿，不调用生成模型。'],
        ['批量拆层','把选中的图片分别拆成带可编辑文字的 PSD，保留原图，把结果放回画布。'],
        ['取 PS 图层','取 Photoshop 当前选中的图层，保存到图文画布并选中。'],
        ['取 AI 对象','取 Illustrator 当前选中的对象，保存到图文画布并选中。'],
        ['回原片','从这张视频帧回到对应的视频版本和播放时间。']
      ];
      if (kind==='video') return [
        ['查看版本','切到版本视图，列出这个项目的各组视频和最新版本。'],
        ['整理连线','把视频节点按创作顺序排好，保留版本和连线，保存后全览。'],
        ['合成短片','按分镜顺序选中各镜头的最新版本，用本机剪成一条带转场和中文字幕的短片，保留原片，不调用外部 API。']
      ];
      const speech = voice ? '用我在画布选好的音色和语速' : '用本机中文音色';
      const captions = ['加字幕','根据选中的视频写一句简短的中文字幕，放在下方安全区，保留原声，不加配音。'];
      const comments = ['加弹幕','给选中的视频加两条简短的中文弹幕，错开时间从右向左滚动，避开主体和字幕。'];
      if (kind === 'sequence') return [
        ['自动成片','按选中顺序把这些视频剪成一条，镜头间柔和叠化，每镜写一句中文旁白，'+speech+'配音并同步字幕。'],
        ['只加转场','按选中顺序合成一条视频，镜头间用短叠化，保留原声，不加字幕和配音。'],
        ['配字幕','按选中顺序剪成一条视频，每镜配一句简短的中文字幕，保留原声，不加配音。']
      ];
      if (kind === 'montage') return [
        ['换配音', (voice ? speech : '换一种本机中文音色')+'重新配音，保留这版剪辑的旁白文案，按新语音时长同步调整字幕。'],
        ['改转场','把选中剪辑的镜头转场改成柔和的短叠化，保留原有旁白和字幕，重新对齐时间。'],
        ['精简旁白','把这版剪辑的旁白精简成每镜一句，保留原意，'+speech+'重新配音并同步字幕。'],comments
      ];
      return [
        ['加配音','根据选中的视频写一句简短的中文旁白，'+speech+'配音并同步字幕，适当压低原声。'],
        captions,comments,['加片头','给选中的视频设计一个简短的中文片名，在开头淡入，保留原声和原时长。']
      ];
    }
    // Only write through DSH's native draft API, scoped to the same conversation
    // as the video selection. Never submit, simulate keys or replace user text.
    function fillVideoDraft(sessionId, prompt, previous, append, editor) {
      try {
        // Cordis rejects direct reads of optional services not in exports.inject.
        const sessions = typeof clientRootContext?.get === 'function' ? clientRootContext.get('sessions') : clientRootContext?.sessions;
        const active = sessions?.list?.getSnapshot?.()?.current ?? activeChatSessionId;
        if (!sessionId || active !== sessionId) return 'session';
        const binding = sessions.binding?.(sessionId);
        const scope = sessions.scope(sessionId);
        if (!editor?.isConnected || !scope || binding && binding.sessionId !== sessionId) return 'session';
        const service = scope.get?.('conversation')?.input || conversationApi?.input || clientRootContext.get?.('conversation')?.input;
        // Use the same binding and merge policy as DSH's queue dock. The
        // native editor owns @ references, quotes and attachment positions.
        if (binding && service?.requestDraftInitialization) {
          const snap = service.for?.(scope)?.state?.getSnapshot?.();
          const text = snap?.draft;
          if (text === prompt || text?.endsWith('\n'+prompt)) return 'same';
          const replace = previous && text === previous && !snap.occurrences?.length && !snap.attachmentIds?.length;
          const whenDraftExists = append ? 'append' : replace ? 'replace' : 'keep';
          const status = service.requestDraftInitialization(binding,{prompt,whenDraftExists});
          if (status === 'preserved') return 'occupied';
          if (status === 'blocked') return 'blocked';
          return status === 'applied' ? (append ? 'appended' : 'filled') : 'manual';
        }
        const input = service?.for?.(scope);
        if (!input?.setDraft) return 'manual';
        const snap = input.state?.getSnapshot?.();
        const draft = typeof input.draft === 'string' ? input.draft : snap?.draft;
        if (typeof draft !== 'string') return 'manual';
        if (snap?.occurrences?.length || snap?.quotes?.length) return 'manual';
        const visible = String(editor.value ?? editor.textContent ?? '').replace(/[\u200B\uFEFF]/g,'').trim();
        if (visible && visible !== draft.trim()) return 'manual';
        if (draft === prompt || draft.endsWith('\n'+prompt)) return 'same';
        const keep = !!draft && draft !== previous;
        if (keep && !append) return 'occupied';
        input.setDraft(keep ? draft+'\n'+prompt : prompt);
        return keep ? 'appended' : 'filled';
      } catch { return 'manual'; }
    }

    function VideoChatTools({video,sessionId,dockRef,mode}) {
      const E = React.createElement;
      const [open,setOpen] = React.useState(false);
      const [feedback,feedbackFor] = React.useState(null);
      const previous = React.useRef('');
      const getEditor = () => dockRef.current?.closest('[data-composer-seat]')?.querySelector('[data-composer-input]');
      const focus = () => requestAnimationFrame(() => getEditor()?.focus({preventScroll:true}));
      React.useEffect(() => {
        if (!feedback) return;
        const editor=getEditor();
        const clear=()=>{ feedbackFor(null); previous.current=''; };
        // Lexical handles some edits (such as deleting the whole draft)
        // itself, so a bubbling input event is not guaranteed.
        const events = ['beforeinput','input','cut','paste'];
        const timer = ['filled','appended','same'].includes(feedback.result)
          ? setTimeout(()=>feedbackFor(null),3500) : null;
        events.forEach(type=>editor?.addEventListener(type,clear,true));
        return () => {
          clearTimeout(timer);
          events.forEach(type=>editor?.removeEventListener(type,clear,true));
        };
      },[feedback]);
      React.useLayoutEffect(() => {
        if (!video.request) return;
        setOpen(true); feedbackFor(null);
        video.act('ready');
        focus();
      },[video.request]);
      const choose = (prompt,append=false) => {
        if (video.syncStatus || video.frozen) return;
        const result = fillVideoDraft(sessionId,prompt,previous.current,append,getEditor());
        feedbackFor({result,prompt});
        if (result === 'filled') previous.current = prompt;
        if (result === 'appended') previous.current = '';
        if (['same','filled','appended'].includes(result)) focus();
      };
      const expand = () => {
        setOpen(!open); feedbackFor(null);
        if (!open) focus();
      };
      const action = (name,fn,body,props={}) => E('button',{type:'button',title:name,'aria-label':name,onClick:fn,...props},body);
      const badge = E(React.Fragment,null,benchIcon('film',14),E('span',null,video.label),
        video.version && E('b',null,video.version),video.hasVersions && benchIcon('down',12));
      const pending = !!video.syncStatus || video.frozen;
      const prompts=videoEditPrompts(video.kind,video.voice);
      if (!mode) prompts.push(video.kind==='sequence'
        ? ['取帧对比','按选中顺序把每个视频的当前帧送到图文，打开并排对比。']
        : ['对比分镜','把选中版本的当前帧送到图文，与对应分镜原图并排对比。']);
      const hint = feedback?.result;
      return E(React.Fragment,null,
        mode ? action('Agent 指令示例',expand,E(React.Fragment,null,benchIcon('spark',14),'Agent 指令',benchIcon(open?'up':'down',12)),
          {'aria-expanded':open,className:'cw-chat-control cw-agent-help'}) :
        E('div',{className:'cw-video-tools'},
          E('div',{className:'cw-video-target','aria-live':'polite'},
            video.hasVersions ? action('查看版本 · '+video.title,()=>video.act('versions'),badge,{className:'cw-chat-video'}) :
              E('span',{className:'cw-chat-video',title:video.title},badge),
            action('取消视频选择',()=>video.act('clear'),benchIcon('close',14),{className:'cw-video-clear'})),
          video.syncStatus && (video.retry ? action(video.syncStatus,video.retry,video.syncStatus,{className:'cw-video-retry'}) :
            E('span',{role:'status'},video.syncStatus)),
          action('配音与语速',()=>video.act('voice'),E(React.Fragment,null,benchIcon('mic',14),
            E('span',null,video.voice || '配音')),{className:'cw-video-voice',disabled:video.frozen}),
          action('剪辑指令',expand,E(React.Fragment,null,benchIcon('spark',14),'剪辑指令',benchIcon(open?'up':'down',12)),
            {'aria-expanded':open,className:'cw-video-edit'})),
        open && E('div',{className:'cw-edit-prompts',role:'group','aria-label':mode?'Agent 指令示例':'视频剪辑指令'},
          prompts.map(([name,prompt]) =>
            E('button',{type:'button',key:name,title:prompt,disabled:pending,onClick:()=>choose(prompt)},name)),
          E('span',{role:'status'},pending ? video.syncStatus || '任务处理中' :
            hint === 'session' ? '对话已切换，请重新选择视频' :
            hint === 'blocked' ? '输入框正忙，请稍后重试' :
            hint === 'occupied' ? '已保留原草稿' :
            hint === 'manual' ? '请复制下方示例到输入框' :
            hint ? '已填入，编辑后发送' : '点选填入，或直接输入要求'),
          !pending && hint === 'occupied' && action('追加到草稿末尾',()=>choose(feedback.prompt,true),'追加到末尾'),
          !pending && hint === 'manual' && E('div',{className:'cw-edit-copy'},feedback.prompt)));
    }

    function DesignModeToggle(props) {
      const [on, setOn] = React.useState(getMode());
      const dockRef = React.useRef(null);
      const chatView = useCanvasChatView();
      const view = on && chatView && (!chatView.sessionId || !props.sessionId || props.sessionId === chatView.sessionId) ? chatView : null;
      const chat = view?.mode === 'split' ? null : view;
      useCanvasChatSeat(dockRef, chat, props.sessionId);
      const [attachState, setAttachState] = React.useState('');
      React.useEffect(() => {
        if (!attachState) return;
        const timer = setTimeout(() => setAttachState(''), attachState.startsWith('✓') ? 3200 : 8000);
        return () => clearTimeout(timer);
      }, [attachState]);
      const [genAsk, setGenAsk] = React.useState({ show: false, active: 0 });
      const [{ imageSize: imageRatio, imageCount, saving, error: ratioError }, setRatio] = React.useState(chatRatioSettings.snapshot);
      const [ratioOpen, setRatioOpen] = React.useState(false);
      const [ratioAnchor, setRatioAnchor] = React.useState(null);
      const ratioWrapRef = React.useRef(null);
      const ratioChipRef = React.useRef(null);
      const [modelCapabilityRevision, setModelCapabilityRevision] = React.useState(0);
      const sessionSummary = props.useSessions((state) => state && state.byId ? state.byId[props.sessionId] : undefined);
      React.useEffect(() => {
        const update = () => setModelCapabilityRevision((value) => value + 1);
        window.addEventListener('dsh-canvas:model-directories-ready', update);
        return () => window.removeEventListener('dsh-canvas:model-directories-ready', update);
      }, []);
      React.useEffect(() => {
        activeChatModelSelection = null;
        // 模型追踪诊断:分级上报断点(无 API/无会话/无目录/正常),与标题栏探针同通道。
        const reportModelStage = (stage, extra) => {
          fetch('/dsh-canvas/client-debug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ modelTracking: { stage, ...extra }, at: Date.now() })
          }).catch(() => {});
        };
        if (!modelDirectoriesApi) { reportModelStage('no-api'); return; }
        if (!props.sessionId) { reportModelStage('no-session'); return; }
        if (typeof modelDirectoriesApi.directoryFor !== 'function') { reportModelStage('api-shape'); return; }
        let directory;
        try { directory = modelDirectoriesApi.directoryFor(props.sessionId); } catch (e) { reportModelStage('directoryFor-threw', { error: String(e && e.message || e) }); return; }
        if (!directory) { reportModelStage('no-directory'); return; }
        const update = () => {
          try {
            const snapshot = directory.store.getSnapshot();
            activeChatModelSelection = snapshot?.current ? { ...snapshot.current } : null;
            window.dispatchEvent(new CustomEvent('dsh-canvas:model-selection', { detail: { sessionId: props.sessionId, selection: activeChatModelSelection } }));
            // 模型追踪诊断:与标题栏探针同一通道,远程可读(Win 模型识别走不通排查用)。
            reportModelStage('ok', {
              snapshotKeys: snapshot ? Object.keys(snapshot) : null,
              current: snapshot && snapshot.current
                ? { provider: snapshot.current.provider || null, model: snapshot.current.model || snapshot.current.id || null }
                : null
            });
          } catch (e) {}
        };
        update();
        try { directory.load().then(update).catch(() => {}); } catch (e) {}
        return directory.store && typeof directory.store.subscribe === 'function' ? directory.store.subscribe(update) : undefined;
      }, [props.sessionId, modelCapabilityRevision]);
      React.useEffect(() => subscribeMode(setOn), []);
      React.useEffect(() => chatRatioSettings.subscribe(setRatio), []);
      React.useEffect(() => { setRatioOpen(false); }, [on, props.sessionId, chat?.mode, chat?.videoMode]);
      const closeRatio = () => {
        setRatioOpen(false);
        if (ratioChipRef.current) ratioChipRef.current.focus({ preventScroll: true });
      };
      React.useLayoutEffect(() => {
        if (!ratioOpen || !on) return;
        const panel = document.querySelector('.dsh-canvas-overlay');
        const reposition = (event) => {
          if (event && event.type === 'scroll' && event.target !== window && ratioWrapRef.current && ratioWrapRef.current.contains(event.target)) return;
          if (!ratioChipRef.current) return;
          const rect = ratioChipRef.current.getBoundingClientRect();
          const divider = panel && panel.getBoundingClientRect().left;
          const right = divider >= 240 && divider >= rect.left ? Math.min(divider, window.innerWidth) : window.innerWidth;
          setRatioAnchor(ratioPopoverStyle(rect, right, window.innerHeight));
        };
        reposition();
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(reposition) : null;
        if (observer && panel) observer.observe(panel);
        if (observer && ratioChipRef.current) observer.observe(ratioChipRef.current);
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        return () => {
          if (observer) observer.disconnect();
          window.removeEventListener('resize', reposition);
          window.removeEventListener('scroll', reposition, true);
        };
      }, [ratioOpen, on]);
      React.useEffect(() => {
        if (!ratioOpen) return;
        const onDocDown = (e) => {
          if (ratioWrapRef.current && !ratioWrapRef.current.contains(e.target)) setRatioOpen(false);
        };
        const onKey = (e) => {
          if (e.key !== 'Escape' || e.isComposing) return;
          e.preventDefault();
          e.stopPropagation();
          closeRatio();
        };
        const dismiss = () => setRatioOpen(false);
        document.addEventListener('pointerdown', onDocDown, true);
        document.addEventListener('focusin', onDocDown, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('blur', dismiss);
        return () => {
          document.removeEventListener('pointerdown', onDocDown, true);
          document.removeEventListener('focusin', onDocDown, true);
          document.removeEventListener('keydown', onKey, true);
          window.removeEventListener('blur', dismiss);
        };
      }, [ratioOpen]);
      const applyImageRatio = (value) => {
        closeRatio();
        chatRatioSettings.select('imageSize', value);
      };
      React.useEffect(() => {
        const onGenState = (event) => {
          const detail = event.detail || {};
          setGenAsk({ show: Boolean(detail.show), active: Number(detail.active) || 0 });
        };
        window.addEventListener('dsh-canvas:gen-state', onGenState);
        return () => window.removeEventListener('dsh-canvas:gen-state', onGenState);
      }, []);
      React.useEffect(() => {
        if (sessionSummary && sessionSummary.cwd) {
          setActiveChatContext(sessionSummary.cwd, props.sessionId || '');
        }
      }, [sessionSummary && sessionSummary.cwd, props.sessionId]);
      React.useEffect(() => {
        const receive = async (event) => {
          const images = event.detail && Array.isArray(event.detail.images) ? event.detail.images : [];
          const batchIndex = Number(event.detail && event.detail.index || 0);
          const batchTotal = Number(event.detail && event.detail.total || images.length);
          if (!images.length) { setAttachState('⚠ 没有取得所选图片数据'); return; }
          // 新版官方桌面把 addImages 改名为 addAttachments;旧版保留原名。
          const attachToInput = props.inputActions
            ? (props.inputActions.addAttachments || props.inputActions.addImages)
            : null;
          if (typeof attachToInput !== 'function') { setAttachState('⚠ 当前聊天输入框暂不可附加图片'); return; }
          const attachmentApi = await waitForConversationService();
          if (!attachmentApi) { setAttachState('⚠ DSH 会话附件服务尚未就绪，请稍后再点一次'); return; }
          try {
            const files = await Promise.all(images.map((item, index) => rasterizeSVGForChat(item, index)));
            // createDrafts(新) 需要 sessionId;createDraftImages(旧) 只收文件列表。
            const drafts = typeof attachmentApi.createDrafts === 'function'
              ? attachmentApi.createDrafts(props.sessionId || activeChatSessionId || '', files)
              : attachmentApi.createDraftImages(files);
            if (!attachToInput.call(props.inputActions, drafts.map((item) => item.id))) {
              const release = attachmentApi.releaseDraftAttachments || attachmentApi.releaseDraftImages;
              if (typeof release === 'function') release.call(attachmentApi, drafts);
              setAttachState('图片附件数量或大小超出限制');
              return;
            }
            setAttachState(batchTotal > 1
              ? '✓ 已附加 ' + Math.min(batchTotal, batchIndex || drafts.length) + '/' + batchTotal + ' 张画布图片'
              : '✓ 已附加 ' + drafts.length + ' 张画布图片，请输入修改要求');
          } catch (err) {
            setAttachState('⚠ ' + String((err && err.message) || err));
          }
        };
        window.addEventListener('dsh-canvas:attach-selection', receive);
        return () => window.removeEventListener('dsh-canvas:attach-selection', receive);
      }, [props.inputActions, props.sessionId]);
      const toggleRatioPopover = () => {
        if (!ratioOpen) chatRatioSettings.retryRead();
        setRatioOpen((v) => !v);
      };
      const currentRatioOption = IMAGE_RATIO_OPTIONS.find((option) => option.value === imageRatio);
      const countSuffix = imageCount > 1 ? ' ×' + imageCount : '';
      const ratioPopover = ratioOpen && ratioAnchor ? React.createElement('div', {
        className: 'dsh-canvas-ratio-pop',
        role: 'group', 'aria-label': '生图比例与数量',
        style: ratioAnchor
      },
        React.createElement('div', { className: 'dsh-canvas-ratio-pop-title' }, benchIcon('arrange', 15), '生成数量'),
        React.createElement('div', { className: 'dsh-canvas-ratio-count-row' },
          IMAGE_COUNT_OPTIONS.map((count) => React.createElement('button', {
            key: count,
            className: 'dsh-canvas-ratio-count' + (imageCount === count ? ' is-selected' : ''),
            type: 'button', 'aria-pressed': imageCount === count, 'aria-label': '生成 ' + count + ' 张',
            onClick: () => chatRatioSettings.select('imageCount', count)
          }, count + ' 张'))
        ),
        React.createElement('div', { className: 'dsh-canvas-ratio-pop-title' }, benchIcon('expand', 15), '生图比例'),
        React.createElement('div', { className: 'dsh-canvas-ratio-grid', style: { gridTemplateColumns: 'repeat(auto-fit,minmax(64px,1fr))' } },
          IMAGE_RATIO_OPTIONS.map((option) => React.createElement('button', {
            key: option.value,
            className: 'dsh-canvas-ratio-card' + (imageRatio === option.value ? ' is-selected' : ''),
            title: option.px,
            type: 'button', 'aria-pressed': imageRatio === option.value,
            onClick: () => applyImageRatio(option.value)
          },
            React.createElement('span', {
              className: 'dsh-canvas-ratio-card-icon',
              style: { width: option.icon[0] + 'px', height: option.icon[1] + 'px' }
            }),
            React.createElement('span', { className: 'dsh-canvas-ratio-card-label' }, ratioOptionLabel(option)),
            React.createElement('span', { className: 'dsh-canvas-ratio-card-px' }, option.px)
          )),
        React.createElement('button', {
          className: 'dsh-canvas-ratio-auto' + (imageRatio === 'auto' ? ' is-selected' : ''),
          type: 'button', 'aria-pressed': imageRatio === 'auto',
          onClick: () => applyImageRatio('auto')
        }, '自动比例')
        ),
        React.createElement('div', { className: 'dsh-canvas-ratio-pop-note' }, '仅用于聊天生图和改图。比例不符时会居中裁切。画布编辑和擦除保留原尺寸，每次输出 1 张。')
      ) : null;
      const history = chat?.mode === 'history';
      const video = view?.videoTarget;
      return React.createElement('div', { className: 'dsh-canvas-dock', ref: dockRef },
        React.createElement('style', null, chatDesignStyles),
        chat ? !video && React.createElement('span', { className: 'cw-chat-label' }, benchIcon('chat', 16), chat.videoMode ? '视频对话' : '画布对话') :
        React.createElement('button', {
          className: 'dsh-canvas-mode' + (on ? ' dsh-canvas-mode-on' : ''),
          type: 'button', 'aria-pressed': on,
          title: on ? '关闭设计模式（隐藏右侧画布）' : '开启设计模式（右侧显示无限画布）',
          onClick: toggleMode
        },
          benchIcon('board', 15),
          React.createElement('span', null, '设计模式'),
          React.createElement('span', { className: 'dsh-canvas-mode-state', 'aria-hidden': true })
        ),
        // 比例芯片跟随设计模式:关闭时整组隐藏(生图回到纯手动/原生行为)。
        on && !view?.videoMode ? React.createElement('div', { className: 'dsh-canvas-ratio-wrap', ref: ratioWrapRef },
          React.createElement('button', {
            ref: ratioChipRef, type: 'button', 'aria-expanded': ratioOpen, 'aria-busy': saving,
            className: 'dsh-canvas-ratio-chip' + (imageRatio !== 'auto' ? ' dsh-canvas-ratio-chip-set' : ''),
            title: '生图比例与数量：选择后聊天生图优先使用',
            onClick: toggleRatioPopover
          },
            benchIcon('expand', 14),
            React.createElement('span', null, (currentRatioOption ? ratioOptionLabel(currentRatioOption) : '自动比例') + countSuffix),
            React.createElement('span', { className: 'dsh-canvas-ratio-chip-caret', 'aria-hidden': true }, saving ? '…' : benchIcon('down', 13))
          ),
          ratioPopover
        ) : null,
        view?.controlProgress ? React.createElement('button',{
          type:'button',className:'cw-chat-control cw-chat-add',title:'停止后续操作',onClick:view.controlProgress.cancel,
          'aria-label':'停止 Agent · '+view.controlProgress.text,'aria-live':'polite'
        },benchIcon('spark',14),view.controlProgress.text,benchIcon('close',13)) :
        video ? React.createElement(VideoChatTools,{key:video.key,video,sessionId:view.sessionId,dockRef}) :
          chat && React.createElement(VideoChatTools,{key:view.sessionId+'-'+view.videoMode,mode:true,
            video:{kind:view.videoMode?'video':'images'},sessionId:view.sessionId,dockRef}),
        chat && chat.count > 0 ? React.createElement('button', {
          type: 'button', className: 'cw-chat-control cw-chat-add', onClick: chat.attach,
          title: '把选中的图片添加到当前消息，发送前可以移除'
        }, benchIcon('plus', 14), '添加选中的 ' + chat.count + ' 张') : null,
        chat ? React.createElement('div', { className: 'cw-chat-controls' },
          React.createElement('button', {
            type: 'button', className: 'cw-chat-control', 'aria-expanded': history,
            onClick: () => chat.setMode(history ? 'compose' : 'history')
          }, history ? '收起记录' : '对话与进度', benchIcon(history ? 'down' : 'up', 14)),
          React.createElement('button', {
            type: 'button', className: 'cw-chat-control', title: '收起聊天框', 'aria-label': '收起聊天框',
            onClick: () => chat.setMode('hidden')
          }, benchIcon('minus', 16))
        ) : null,
        on && ratioError ? React.createElement('span', { className: 'dsh-canvas-attach-state dsh-canvas-ratio-error', role: 'alert' }, ratioError) : null,
        attachState && !(chat && attachState.startsWith('✓')) ? React.createElement('span', { className: 'dsh-canvas-attach-state', role: 'status' }, attachState) : null,
        on && genAsk.show ? React.createElement('span', { className: 'dsh-canvas-gen-ask' },
          React.createElement('span', { className: 'dsh-canvas-gen-ask-text' },
            genAsk.active > 0 ? '正在生图，选择保存项目' : '图片已生成，选择要加入的项目'),
          React.createElement('button', { type: 'button', onClick: () => window.dispatchEvent(new CustomEvent('dsh-canvas:project-pick')) }, '选择已有项目'),
          React.createElement('button', { type: 'button', onClick: () => window.dispatchEvent(new CustomEvent('dsh-canvas:project-new')) }, '新建画布'),
          React.createElement('button', { className: 'dsh-canvas-gen-ask-dismiss', type: 'button', onClick: () => window.dispatchEvent(new CustomEvent('dsh-canvas:project-dismiss')) }, '本次手动加入')
        ) : null
      );
    }

