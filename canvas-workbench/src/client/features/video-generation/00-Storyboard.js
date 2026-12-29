    const motionNames = { still: '固定', push: '推进', pull: '拉远', left: '左移', right: '右移' };
    function shotTransform(motion, t) {
      if (motion === 'push') return 'scale(' + (10 + t) / 11 + ')';
      if (motion === 'pull') return 'scale(' + (11 - t) / 11 + ')';
      if (motion === 'left' || motion === 'right') return 'translateX(' + (motion === 'left' ? -1 : 1) * (t - .5) * 10 + '%)';
      return 'none';
    }
    function locateShot(shots, time) {
      let start = 0;
      for (let i = 0; i < shots.length; i++) {
        const end = start + shots[i].duration;
        if (time < end || i === shots.length - 1) return { index: i, start, t: Math.max(0, Math.min(1, (time - start) / shots[i].duration)) };
        start = end;
      }
      return { index: -1, start: 0, t: 0 };
    }
    function videoSources(scene) {
      return imagesInReadingOrder(scene?.elements || []).map(el => ({
        id: el.id, name: el.customData?.dshFileName || '画布图片',
        kind: el.customData?.dshSourceKind, url: scene.files?.[el.fileId]?.dataURL
      })).filter(item => item.url && /^data:image\/(?:png|jpe?g);/i.test(item.url));
    }
    let shotBatch = 0;
    function makeShots(list) {
      const stamp = Date.now().toString(36) + '-' + (++shotBatch).toString(36);
      return list.map(({ id }, i) => ({
        id: 'shot-' + stamp + '-' + i, elementId: id, duration: 3,
        motion: ['push', 'still', 'pull', 'left', 'right'][i % 5], prompt: ''
      }));
    }

    // One queue per project. A background read can never replace an unsaved
    // change. A competing Agent revision is surfaced for explicit resolution.
    function storyboardStore(request, publish) {
      let revision = -1, local = null, output = '', timer, saving, loading, stopped = false;
      let pending = false, error = '', conflict = false, remoteVersion = 0, activity, recycling = false;
      const notify = () => { if (!stopped) publish({ board: local, revision, output, pending, error, conflict, remoteVersion, activity }); };
      const fail = e => { error = e.message; conflict = e.status === 409; notify(); };
      const load = async (explicit = false) => {
        if (saving || loading || (pending || error && !activity) && !explicit) return;
        const old = local;
        loading = true;
        try {
          // The desktop can refresh the UI while its old host still strips graph data.
          const result = await request('load', { graphVersion: 1 });
          if (result.graphVersion !== 1) throw new Error('视频服务尚未更新。请完全退出并重新打开 DSH 后再编辑连线。');
          if (stopped || old !== local || saving || (!explicit && pending)) return;
          const changed = JSON.stringify(activity) !== JSON.stringify(result.activity);
          activity = result.activity;
          if (explicit || result.revision !== revision || (result.output || '') !== output) {
            if (revision !== result.revision) remoteVersion++;
            revision = result.revision; local = result.board; output = result.output || '';
            pending = conflict = false; error = ''; notify();
          } else if (changed || error) {
            // Agent progress changes independently of the persisted revision.
            error = ''; conflict = false; notify();
          }
        } catch (e) {
          if (local === old && !pending && !recycling) fail(e);
          else if (local === old && explicit && conflict) { error = e.message; notify(); }
        }
        finally { loading = false; }
      };
      const flush = () => {
        clearTimeout(timer);
        if (recycling) return saving.catch(() => {});
        if (saving) return saving;
        if (!pending || conflict) return Promise.resolve();
        error = '';
        saving = (async () => {
          while (pending && !conflict) {
            const board = local;
            const result = await request('save', { revision, board });
            revision = result.revision;
            if (local === board) { local = result.board; pending = false; output = result.output || ''; }
            notify();
          }
        })().catch(fail).finally(() => { saving = null; });
        return saving;
      };
      return {
        load, flush,
        async recycle(action, detail, signal) {
          if (saving || pending || conflict || activity || error || stopped || !local)
            throw new Error('画布正在更新，请保存后再试');
          recycling = true;
          try {
            saving = request(action, {...detail, revision}, signal);
            const result = await saving;
            local = result.board; revision = result.revision; output = result.output || '';
            notify();
            return result;
          } finally { recycling = false; saving = null; }
        },
        current: () => ({ board: local, revision, pending, error, output, activity }),
        edit(board) {
          if (revision < 0 || conflict || activity || recycling) return;
          if (local?.shots !== board.shots || local?.ratio !== board.ratio) output = '';
          local = board; error = ''; pending = true;
          notify(); clearTimeout(timer); timer = setTimeout(flush, 240);
        },
        stop() { stopped = true; clearTimeout(timer); if (!error) void flush(); }
      };
    }

    function VideoWorkspace({ controlRef, context, snapshot, bridge, selected, active, back, transfer, consumeTransfer, saveScene, importFrame, setVideoTarget, dim, toggleDim }) {
      const E = React.createElement;
      const [state, setState] = React.useState({});
      const [sources, setSources] = React.useState(() => videoSources(snapshot.current));
      const [time, setTime] = React.useState(0);
      const [synced, setSynced] = React.useState(null);
      const [playing, setPlaying] = React.useState(false);
      const [review, setReview] = React.useState(false);
      const [palette, setPalette] = React.useState(false);
      const [rendering, setRendering] = React.useState(false);
      const [issue, setIssue] = React.useState('');
      const drag = React.useRef(null);
      const timeline = React.useRef(null);
      const service = React.useRef(null);
      const request = async (action, detail = {}, signal) => {
        const res = await fetch('/dsh-canvas/video-board', {
          method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cwd: context.cwd, project: context.project, sessionId: context.sessionId, action, ...detail })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw Object.assign(new Error(data.error || '无法读取分镜，请重新加载工作台'), { status: res.status });
        return data;
      };
      React.useEffect(() => {
        const store = service.current = storyboardStore(request, setState);
        bridge.current = scene => {
          const list = videoSources(scene);
          setSources(prev => prev.length === list.length && prev.every((v, i) =>
            v.id === list[i].id && v.url === list[i].url && v.name === list[i].name) ? prev : list);
        };
        bridge.current(snapshot.current);
        return () => { bridge.current = null; store.stop(); };
      }, []);
      React.useEffect(() => {
        if (!active) { setReview(false); setPlaying(false); void service.current.flush(); return; }
        const refresh = () => { if (!document.hidden) void service.current.load(); };
        if (!transfer) refresh();
        const timer = setInterval(refresh, state.activity ? 600 : 1900);
        document.addEventListener('visibilitychange', refresh);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
      }, [active, !!state.activity, !!transfer]);
      React.useEffect(() => {
        if (!active || !transfer) { setSynced(null); return; }
        let live = true;
        const store = service.current;
        // Re-read while switching back. The Agent may have changed the board
        // since this workspace was hidden.
        store.flush().then(() => store.load()).then(() => { if (live) setSynced(transfer); });
        return () => { live = false; };
      }, [active, transfer]);
      const board = state.board;
      const shots = board?.shots || [];
      const duration = shots.reduce((total, s) => total + s.duration, 0);
      const { index, t } = locateShot(shots, time);
      const shot = shots[index];
      const itemFor = s => sources.find(item => item.id === s?.elementId);
      const item = itemFor(shot);
      const picked = sources.filter(item => selected.includes(item.id));
      const originals = sources.filter(v => !/\.(psd|ai)$/i.test(v.name) && !['psd','ai'].includes(v.kind));
      const available = picked.length ? picked : originals.length ? originals : sources;
      React.useEffect(() => {
        if (!playing) return;
        const zero = performance.now() - time * 1000;
        let timer;
        const tick = now => {
          const elapsed = Math.max(0, (now - zero) / 1000);
          setTime(Math.min(duration, elapsed));
          if (elapsed < duration) timer = requestAnimationFrame(tick);
          else setPlaying(false);
        };
        timer = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(timer);
      }, [playing, duration]);
      React.useEffect(() => {
        const track = timeline.current;
        const clip = track?.children[index];
        if (!clip || !active) return;
        if (clip.offsetLeft < track.scrollLeft || clip.offsetLeft + clip.offsetWidth > track.scrollLeft + track.clientWidth)
          track.scrollLeft = Math.max(0, clip.offsetLeft - 8);
      }, [index, active]);
      React.useEffect(() => { if (time > duration) setTime(duration); }, [duration]);
      if (!active) return null;
      const frozen = rendering || state.conflict || !!state.activity;
      const seek = i => { setPlaying(false); setTime(shots.slice(0, i).reduce((v, s) => v + s.duration, 0)); };
      const update = (next, position) => {
        if (frozen || !board) return;
        setPlaying(false); setIssue('');
        if (position != null) setTime(next.shots.slice(0, position).reduce((v, s) => v + s.duration, 0));
        service.current.edit(next);
      };
      const insert = list => {
        if (shots.length + list.length > 30) return setIssue('每条视频最多 30 镜，请减少选择');
        update({ ...board, shots: shots.concat(makeShots(list)) }, shots.length); setPalette(false);
      };
      const replace = patch => update({ ...board, shots: shots.map((s, i) => i === index ? { ...s, ...patch } : s) }, index);
      const move = (from, to) => {
        if (!Number.isInteger(from) || !shots[from] || !shots[to] || from === to) return;
        const next = shots.slice(); next.splice(to, 0, next.splice(from, 1)[0]);
        update({ ...board, shots: next }, to);
      };
      const exportVideo = async () => {
        if (rendering || state.pending || !shots.length) return;
        if (shots.some(s => !itemFor(s))) return setIssue('存在失效素材，请移除对应分镜或恢复原图');
        setIssue(''); setRendering(true); setPlaying(false);
        try {
          await saveScene();
          await request('render', { revision: state.revision });
          await service.current.load();
        } catch (e) { setIssue(e.message); }
        finally { setRendering(false); }
      };
      const btn = (icon, label, run, options = {}) => {
        const { text, ...attrs } = options;
        return E('button', { type: 'button', title: label, 'aria-label': label, onClick: run, ...attrs },
          icon && benchIcon(icon, 16), text && E('span', null, text));
      };
      const number = n => String(n).padStart(2, '0');
      const clock = n => number(Math.floor(n / 60)) + ':' + number(Math.floor(n % 60)) + '.' + Math.floor(n * 10 + .00001) % 10;
      const status = state.error || issue;
      const bar = E('div', { className: 'cw-film-head' },
        btn('left', '返回节点画布', () => { setPlaying(false); setReview(false); }, { text: '节点画布' }),
        E('strong', null, benchIcon('film'), '分镜预览'),
        board && E('select', { value: board.ratio, 'aria-label': '视频画幅', disabled: frozen, onChange: e => update({ ...board, ratio: e.target.value }) },
          ['16:9', '9:16', '1:1'].map(ratio => E('option', { key: ratio }, ratio))),
        E('small', { role: 'status' }, rendering ? '本地渲染中…' : state.error ? '同步失败' : state.activity ? state.activity.message || 'Agent 处理中' : state.pending ? '保存中…' : board ? (state.output ? '已导出' : state.revision ? '已保存' : '') : '加载中…'),
        E('div', { className: 'cw-spacer' }),
        state.output && btn('folder', '显示导出文件', () => request('reveal', { revision: state.revision }).catch(e => setIssue(e.message)), { text: '显示文件' }),
        btn('export', '导出 MP4', exportVideo, { text: rendering ? '导出中' : '导出 MP4', className: 'is-main',
          disabled: frozen || state.pending || !shots.length || !!state.error }));
      const alert = status && E('div', { className: 'cw-film-error', role: 'alert' }, status,
        state.error && btn('refresh', '重新同步', () => state.pending && !state.conflict ? service.current.flush() : service.current.load(true),
          { text: state.conflict ? '放弃本次修改，加载新版本' : '重试' }));
      const add = palette && E('div', { className: 'cw-film-palette', 'aria-label': '可用素材' },
        sources.map(source => E('button', { type: 'button', key: source.id, title: source.name, 'aria-label': '添加 ' + source.name,
          onClick: () => insert([source]) }, E('img', { src: source.url, alt: '' }), E('span', null, source.name))));
      const shell = (...children) => E('section', { className: 'cw-film', 'aria-label': '视频工作台' }, bar, alert, ...children);
      if (!review) return E(GraphWorkspace, {
        controlRef, context, state, sources, selected, service, request, back, transfer: synced===transfer ? transfer : null, consumeTransfer, saveScene, importFrame, setVideoTarget, dim, toggleDim,
        preview: (i = 0) => { seek(i); setReview(true); setPlaying(true); }
      });
      if (!board) return shell();
      if (!shots.length) return shell(E('div', { className: 'cw-film-start' },
        available.length ? E('div', { className: 'cw-film-cover' }, available.slice(0, 3).map(v => E('img', { key: v.id, alt: '', src: v.url }))) : benchIcon('film', 36),
        E('h2', null, available.length ? '从画布开始剪辑' : '先添加一张画布图片'),
        E('p', null, '安排镜头、预览运镜，导出无声 MP4。'),
        E('div', { className: 'cw-film-start-buttons' },
          btn('left', '返回图文画布', () => back(), { text: '返回图文' }),
          available.length > 0 && btn('plus', '创建分镜', () => insert(available.slice(0, 30)), {
            text: '用' + (picked.length ? '选中的 ' : '前 ') + Math.min(available.length, 30) + ' 张创建分镜', className: 'is-main' })),
        sources.length > 0 && btn('assets', '逐张挑选素材', () => setPalette(!palette), { text: '挑选画布素材', 'aria-expanded': palette })), add);
      const [w, h] = board.ratio.split(':').map(Number);
      return shell(
        E('div', { className: 'cw-film-screen' }, E('div', { className: 'cw-film-media', style: { aspectRatio: w + '/' + h, width: 'min(100%, ' + w / h * 100 + 'cqh)' } },
          item ? E('img', { src: item.url, alt: item.name, draggable: false,
            style: { width: ['left','right'].includes(shot.motion) ? '90.909%' : '100%', transform: shotTransform(shot.motion, t) } }) : '素材已移除')),
        E('div', { className: 'cw-film-transport' },
          btn(playing ? 'pause' : 'play', playing ? '暂停预览' : '播放预览', () => {
            if (!playing && time >= duration) setTime(0);
            setPlaying(!playing);
          }, { className: 'is-main' }),
          E('time', null, clock(time)), E('input', { type: 'range', min: 0, max: duration, step: .01, value: time,
            'aria-label': '视频播放位置', onChange: e => { setPlaying(false); setTime(Number(e.target.value)); } }),
          E('time', null, clock(duration)), E('small', null, shots.length + ' 镜')),
        E('div', { className: 'cw-film-tools' },
          btn('plus', '添加分镜', () => setPalette(!palette), { text: '添加分镜', disabled: frozen, 'aria-expanded': palette }),
          picked.length > 0 && btn('assets', '添加选中图片到分镜', () => insert(picked), { text: '选中 ' + picked.length + ' 张', disabled: frozen }),
          E('div', { className: 'cw-spacer' }),
          btn('left', '镜头前移', () => move(index, index - 1), { disabled: frozen || index < 1 }),
          btn('right', '镜头后移', () => move(index, index + 1), { disabled: frozen || index >= shots.length - 1 }),
          btn('trash', '从分镜移除，保留画布原图', () => update({ ...board, shots: shots.filter((_, i) => index !== i) }, Math.max(0, index - 1)), { disabled: frozen })),
        add,
        E('div', { className: 'cw-film-track', ref: timeline, role: 'group', 'aria-label': '分镜时间线' },
          shots.map((s, i) => {
            const source = itemFor(s);
            return E('button', { key: s.id, type: 'button', draggable: !frozen, 'aria-pressed': i === index, 'aria-label': '镜头 ' + (i + 1) + ' ' + (source?.name || '缺少素材'),
              title: (source?.name || '缺少素材') + ' · 拖动调整顺序', onClick: () => seek(i),
              onDragStart: e => { drag.current = i; e.dataTransfer.setData('text/plain', s.id); e.dataTransfer.effectAllowed = 'move'; },
              onDragEnd: () => { drag.current = null; }, onDragOver: e => { if (drag.current != null) e.preventDefault(); },
              onDrop: e => { if (drag.current != null) { e.preventDefault(); e.stopPropagation(); move(drag.current, i); drag.current = null; } } },
              source ? E('img', { src: source.url, alt: '', draggable: false }) : '缺少素材',
              E('b', null, number(i + 1)), E('small', null, s.duration + 's'),
              i === index && E('i', { style: { left: t * 100 + '%' } }));
          })),
        E('div', { className: 'cw-film-edit' },
          E('strong', null, '镜头 ' + number(index + 1)),
          E('select', { 'aria-label': '运镜方式', disabled: frozen, value: shot.motion, onChange: e => replace({ motion: e.target.value }) },
            Object.entries(motionNames).map(([value, name]) => E('option', { value, key: value }, name))),
          E('label', null, btn('minus', '缩短半秒', () => replace({ duration: Math.max(.5, shot.duration - .5) }), { disabled: frozen || shot.duration <= .5 }),
            shot.duration + ' 秒', btn('plus', '延长半秒', () => replace({ duration: Math.min(15, shot.duration + .5) }), { disabled: frozen || shot.duration >= 15 })),
          E('input', { 'aria-label': '镜头备注', type: 'text', maxLength: 2000, value: shot.prompt, disabled: frozen,
            placeholder: '编辑本镜提示词', onChange: e => replace({ prompt: e.target.value }) })));
    }
