    // One writer per chat, including unmounts and project switches. Skip superseded
    // writes that have not yet started, and always wait for the active write.
    const graphSelectionWrites = new Map();
    function queueGraphSelection(payload) {
      const key = payload.sessionId;
      const previous = graphSelectionWrites.get(key) || Promise.resolve();
      const next = previous.catch(() => {}).then(async () => {
        if (graphSelectionWrites.get(key) !== next) return;
        const response = await fetch('/dsh-canvas/video-selection', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload), keepalive: true, signal: AbortSignal.timeout(10000)
        });
        if (!response.ok || !(await response.json()).ok) throw new Error('视频选区同步失败');
      }).finally(() => {
        if (graphSelectionWrites.get(key) === next) graphSelectionWrites.delete(key);
      });
      graphSelectionWrites.set(key, next);
      return next;
    }
    function useGraphVideoSelection({ cwd, project, sessionId }, state, nodeIds, speech) {
      const key = JSON.stringify(nodeIds), voiceKey = JSON.stringify(speech);
      const last = React.useRef(null);
      const [binding, setBinding] = React.useState('');
      const [retry, setRetry] = React.useState(0);
      const { revision, pending, conflict, error } = state;
      React.useLayoutEffect(() => () => {
        if (last.current?.nodeIds.length) queueGraphSelection({ ...last.current, nodeIds: [] }).catch(() => {});
        last.current = null;
      }, [cwd, project, sessionId]);
      React.useLayoutEffect(() => {
        if (!sessionId || !Number.isSafeInteger(revision) || revision < 0) return;
        const ids = pending || conflict || error ? [] : JSON.parse(key);
        if (!ids.length && !last.current?.nodeIds.length) return;
        let obsolete = false;
        const payload = { cwd, project, sessionId, nodeIds: ids, revision, speech:ids.length && voiceKey ? JSON.parse(voiceKey) : undefined };
        last.current = payload;
        setBinding('pending');
        queueGraphSelection(payload).then(() => {
          if (!obsolete) setBinding(ids.length ? 'ready' : '');
        }, () => {
          if (!obsolete) setBinding('failed');
        });
        return () => { obsolete = true; };
      }, [cwd, project, sessionId, key, voiceKey, revision, pending, conflict, error, retry]);
      // A chat binding expires on the host after ten minutes. Do not renew it
      // silently while the user is away from the canvas.
      React.useEffect(() => {
        if (!nodeIds.length || binding !== 'ready') return;
        const expiry = setTimeout(() => setBinding('expired'), 590000);
        return () => clearTimeout(expiry);
      }, [binding, key, revision]);
      const retrySelection = React.useCallback(() => setRetry(i => i + 1), []);
      return [binding, retrySelection];
    }
    // Use the actual chat selection, which may differ from a preview or a comparison.
    function graphChatTarget(ids, labels) {
      if (!ids.length) return null;
      const first = labels.get(ids[0]);
      if (ids.length === 1) return first && {
        label: first.heading || first.name, version: first.number ? 'V' + first.number : '', title: first.name
      };
      return { label: '已选 ' + ids.length + ' 段', version: '',
        title: ids.map((id,i) => (i + 1) + '. ' + labels.get(id)?.name).join('\n') };
    }
    function GraphActivityTime({ start, title, detail, percent }) {
      const [now, tick] = React.useState(Date.now);
      React.useEffect(() => {
        if (!start) return;
        const timer = setInterval(() => tick(Date.now()), 1000);
        return () => clearInterval(timer);
      }, [start]);
      const secs = Math.max(0, Math.floor((now - start) / 1000));
      const elapsed = start ? Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') : '';
      return title ? workspacePendingBody(React.createElement, title, detail, elapsed, percent)
        : React.createElement('small', { className: 'vg-working' }, elapsed || '处理中');
    }
    // Electron's media slider can change its value without seeking the local
    // stream. Drive the media clock directly, leaving playback, sound and
    // fullscreen to the browser. Playback ticks never rerender the graph.
    function GraphPlayer({register,...props}) {
      const E = React.createElement;
      const media = React.useRef(null), track = React.useRef(null), time = React.useRef(null);
      React.useLayoutEffect(()=>{
        const player=media.current;
        return ()=>releaseGraphPlayer(player);
      },[props.src]);
      const sync = () => {
        const v = media.current, input = track.current;
        if (!input || !v || !Number.isFinite(v.duration) || v.duration<=0) return;
        input.disabled = false;
        input.max = String(v.duration);
        input.value = String(v.currentTime);
        input.style.setProperty('--played',Math.min(100,v.currentTime/v.duration*100)+'%');
        time.current.textContent = v.currentTime.toFixed(2) + ' / ' + v.duration.toFixed(2) + ' s';
      };
      const seek = e => {
        const v = media.current;
        if (!v || !Number.isFinite(v.duration)) return;
        const at = e.currentTarget.valueAsNumber;
        if (!Number.isFinite(at)) return;
        const pending = graphSeek(v,at);
        if (pending) pending.then(sync,()=>{if(media.current===v)props.onError?.();});
        else sync();
      };
      return E('div',{className:'vg-player'},
        E('video',{...props,ref:v=>{media.current=v;register?.(v);},
          onLoadedMetadata:sync,onDurationChange:sync,onTimeUpdate:sync,onSeeked:sync,onLoadedData:sync}),
        E('input',{ref:track,type:'range',className:'vg-scrub',min:0,max:1,step:0.001,defaultValue:0,
          'aria-label':'定位播放时间 · '+props['aria-label'],onInput:seek,
          onPointerDown:e=>{media.current?.pause();props.onPointerDownCapture?.(e);},onFocus:props.onFocus}),
        E('span',{className:'vg-clock',ref:time,'aria-hidden':true}));
    }

    function GraphWorkspace({ controlRef, context, state, sources, selected, service, request, back, transfer, consumeTransfer, saveScene, importFrame, preview, setVideoTarget, dim, toggleDim }) {
      const E = React.createElement;
      const board = state.board;
      const surface = React.useRef(null), file = React.useRef(null), fileTarget = React.useRef(null);
      const videos = React.useRef(new Map()), drag = React.useRef(null), running = React.useRef(null);
      const [view, setView] = React.useState({ x: 0, y: 0, z: 1 });
      const [railHeight,setRailHeight] = React.useState(720);
      const [delta, setDelta] = React.useState(null);
      const [menu, setMenu] = React.useState(null), [focus, focusId] = React.useState('');
      const [pins, setPins] = React.useState(()=>new Map());
      const [order, setOrder] = React.useState([]);
      const sequence = React.useRef(null);
      const [postId, setPostId] = React.useState('');
      const postNotice = '后期成片已加入画布';
      const [wire, setWire] = React.useState(null), [message, setMessage] = React.useState('');
      const [busy, setBusy] = React.useState(''), [model, setModel] = React.useState(null);
      const [catalog, setCatalog] = React.useState(null);
      const [manual, setManual] = React.useState(null);
      const [history, setHistory] = React.useState([]);
      const [future, setFuture] = React.useState([]);
      const [pane, setPane] = React.useState(''), [query, setQuery] = React.useState('');
      const [wall, setWall] = React.useState(false), [filter, setFilter] = React.useState('all');
      const [latestOnly,setLatestOnly] = React.useState(false);
      const reviewing = wall === 'versions';
      const [hideLines, setHideLines] = React.useState(false);
      const typing = React.useRef(null);
      React.useEffect(() => {
        setHistory([]); setFuture([]); typing.current = null;
        drag.current = null; setWire(null); setDelta(null);
        setModal(null); setPicker(null); setMenu(null);
      }, [state.remoteVersion]);
      const [picker, setPicker] = React.useState(null);
      const [modal, setModal] = React.useState(null);
      const latest = React.useRef(null), mounted = React.useRef(false);
      const seed = React.useRef(null);
      if (board && !board.graph && board.shots.length && seed.current?.shots !== board.shots)
        seed.current = { shots: board.shots, graph: graphSeed(board, sources, selected) };
      const graph = board?.graph || (board?.shots.length && seed.current?.graph) || { nodes: [], edges: [] };
      const nodes = graph.nodes;
      const shots = board?.shots || [];
      const outName = state.output?.split(/[\\/]/).pop();
      const versions = React.useMemo(()=>videoVersionIndex(graph,shots,outName),[graph,shots,outName]);
      const stackSlots = React.useRef(null);
      const stacks = React.useMemo(()=>graphStackView(graph,versions,pins,delta,stackSlots.current),[graph,versions,pins,delta]);
      React.useLayoutEffect(()=>{stackSlots.current=stacks.slots;},[stacks]);
      const filmLinks = stacks.film;
      const node = id => stacks.byId.get(id);
      const revealTake = id => {
        const t = versions.items.get(id);
        if (!t || t.total < 2) return;
        const latest = versions.groups.get(t.family).at(-1).node.id;
        setPins(old => {
          const pin = old.get(t.family);
          if (pin?.id === id && pin.latest === latest || !pin && id === latest) return old;
          const next = new Map(old);
          if (id === latest) next.delete(t.family);
          else next.set(t.family,{ id,latest });
          return next;
        });
      };
      const setFocus = id => { revealTake(id); focusId(id); };
      const related = React.useMemo(() => graphRelated(graph, focus), [graph, focus]);
      const source = id => sources.find(s => s.id === id);
      const inputs = n => graphInputs(graph, n.id);
      const find = type => nodes.find(n => n.type === type);
      const picked = sources.filter(v => selected.includes(v.id));
      const total = Number(shots.reduce((a, s) => a + s.duration, 0).toFixed(2));
      const activity = state.activity;
      const frozen = state.conflict || !!busy || !!activity || !board;
      const current = () => service.current.current();
      const configureVideo = () => window.dispatchEvent(new Event('dsh-canvas:open-video-settings'));
      const defaultVideo = () => catalog && catalog.defaultModelId !== 'local'
        ? graphVideoParams(graphVideoChoice({}, catalog, model, board.ratio)) : {};
      React.useEffect(() => {
        let pending;
        const refresh = async () => {
          pending?.abort();
          const ctrl = pending = new AbortController();
          try {
            const result = await json('video-settings', { cache: 'no-store', signal: ctrl.signal });
            if (!ctrl.signal.aborted) setCatalog(result);
          } catch (error) {
            if (!ctrl.signal.aborted) { setCatalog(null); setMessage('视频模型设置读取失败，请在设置中检查'); }
          }
        };
        refresh();
        window.addEventListener('dsh-canvas:video-settings-changed', refresh);
        window.addEventListener('focus', refresh);
        return () => {
          pending?.abort();
          window.removeEventListener('dsh-canvas:video-settings-changed', refresh);
          window.removeEventListener('focus', refresh);
        };
      }, []);
      latest.current = { graph, sources, board, focus, view, stacks };
      const placed = items => items.map(n => latest.current.stacks.byId.get(n.id) || n);
      const frame = (items, max) => {
        const el = surface.current;
        const left = parseFloat(getComputedStyle(el).getPropertyValue('--rail')) || 0;
        const extra = sequence.current && el.clientWidth < 980 ? (el.clientWidth < 536 ? 86 : 52) : 0;
        const v = graphFrame(items, el.clientWidth - left, el.clientHeight - extra, max,el.clientHeight<400);
        return { ...v, x: v.x + left };
      };
      // Keep the entire source group in frame when the chat drawer changes
      // height, until the user pans, zooms or focuses a different view.
      const followFilm = React.useRef(null);
      const fitFilm = items => {
        const group = [...new Map(placed(items).map(n=>[latest.current.stacks.anchors.get(n.id)||n.id,n])).values()];
        while (group.length > 1 && frame(group).z < .44) group.pop();
        const next = frame(group, 1.1);
        followFilm.current = {items, view:next};
        setView(next);
      };
      const showPost = (g, target) => {
        const items = graphPostGroup(g, target);
        if (!items.length) return false;
        fitFilm(items);
        return true;
      };
      const responsiveFit = () => {
        const el = surface.current, g = latest.current.graph;
        if (!el) return;
        if (!latest.current.focus && showPost(g)) return;
        const full = frame(latest.current.stacks.nodes);
        if (full.z < (el.clientWidth<590 ? .74 : g.nodes.some(n => n.type === 'video' && n.output) ? .32 : .47) && g.nodes.length) {
          const target = graphReadingTarget(latest.current.stacks.nodes, latest.current.focus);
          if (!target) return;
          if (el.clientWidth < 590) fit([target], 1.08);
          else setView({ z: .74, x: el.clientWidth / 2 - .74 * (target.x + graphTypes[target.type][2] / 2),
            y: el.clientHeight / 2 - .74 * (target.y + graphTypes[target.type][3] / 2) });
        } else setView(full);
      };
      const fit = (items = latest.current.stacks.nodes, max) => {
        const el = surface.current;
        if (!el) return;
        const next = frame(placed(items), max);
        followFilm.current = {items, view:next, single:items.length===1, max, fitted:true};
        setView(next);
      };
      const center = () => ({ x: (surface.current.clientWidth / 2 - view.x) / view.z, y: (surface.current.clientHeight / 2 - view.y) / view.z });
      const zoom = (factor, position) => {
        const el = surface.current;
        if (!el) return;
        const box = el.getBoundingClientRect();
        const x = position ? position.clientX - box.left : box.width / 2;
        const y = position ? position.clientY - box.top : box.height / 2;
        setView(v => {
          const z = Math.max(.12, Math.min(2.2, v.z * factor));
          return { z, x: x - (x - v.x) * z / v.z, y: y - (y - v.y) * z / v.z };
        });
      };
      React.useLayoutEffect(() => {
        if (!board) return;
        const el = surface.current;
        // A chat pane can expand and collapse repeatedly while an Agent works.
        // Keep the user's viewport centred instead of jumping to the first shot.
        let w = el.clientWidth, h = el.clientHeight;
        if (h) setRailHeight(h);
        const resize = new ResizeObserver(() => {
          const nw = el.clientWidth, nh = el.clientHeight;
          if (!nw || !nh || (nw === w && nh === h)) return;
          setRailHeight(nh);
          if (nh>=560) setPane(v=>v==='tools'?'':v);
          const dx = nw-w, dy = nh-h;
          if (!w || !h) responsiveFit();
          else if (!drag.current && w>=590 && nw<590 && latest.current.stacks.nodes.length) {
            const {stacks,focus} = latest.current;
            const target = graphReadingTarget(stacks.nodes,focus);
            fit([target],1.08);
          } else if (!drag.current && followFilm.current?.view === latest.current.view) {
            const {items, single, max, fitted} = followFilm.current;
            const {stacks,focus} = latest.current;
            if (fitted && w<590 && nw>=590 && frame(stacks.nodes).z>=.74) fit(stacks.nodes);
            else if (!single && fitted) {
              const current = items.map(n=>stacks.byId.get(n.id)).filter(Boolean);
              if (current.length) fit(current,max);
              else setView(v=>graphResizeView(v,dx,dy));
            }
            else if (!single) fitFilm(items);
            else if ((!focus || focus===items[0].id || stacks.displayed.get(items[0].id)===focus) && stacks.byId.has(focus || items[0].id))
              fit([stacks.byId.get(focus || items[0].id)], max);
            else setView(v => graphResizeView(v, dx, dy));
          }
          else if (!drag.current) setView(v => graphResizeView(v, dx, dy));
          w = nw; h = nh;
        });
        responsiveFit(); resize.observe(el);
        const wheel = e => {
          if (e.target.closest('.vg-rail,.vg-drawer,.vg-wall,.vg-intro,.vg-overlay,.vg-tools,.vg-mode')) return;
          if (e.target.closest('.vg-scroll,textarea,select,.vg-pop,.vg-modal') && !e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 50 && !e.deltaX)
            zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .002)), e);
          else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
        };
        el.addEventListener('wheel', wheel, { passive: false });
        return () => { resize.disconnect(); el.removeEventListener('wheel', wheel); };
      }, [!!board]);
      const previousGraph = React.useRef(null);
      React.useLayoutEffect(() => {
        const before = previousGraph.current;
        if (before && before.version !== state.remoteVersion && surface.current) {
          const old = frame(before.visible);
          const overview = Math.abs(old.z - view.z) < .01 && Math.abs(old.x - view.x) < 3 && Math.abs(old.y - view.y) < 3;
          const post = graph.nodes.findLast(n => ['montage', 'post'].includes(n.sourceKey) && n.type === 'video' && n.output &&
            !before.nodes.some(v => v.id === n.id && v.output === n.output));
          if (post && before.nodes.length) {
            setPostId(post.id); setMessage(postNotice); setWall(false); setPane(''); setHideLines(false);
            setOrder([]); setFocus(post.id);
            if (!showPost(graph, post)) fit([post], 1.1);
          } else {
            setFocus('');
            if (reviewing) setWall(false);
            if (!before.nodes.length) responsiveFit();
            else if (graph.nodes.length > before.nodes.length && overview && frame(stacks.nodes).z >= .3) fit();
          }
        }
        previousGraph.current = { nodes: graph.nodes, visible:stacks.nodes, version: state.remoteVersion };
      }, [state.remoteVersion, graph.nodes.length]);
      React.useEffect(() => {
        if (!activity) return;
        if (reviewing) setWall(false);
        drag.current = null; setDelta(null); setWire(null); setMenu(null); setPicker(null); setModal(null);
        setMessage('');
      }, [!!activity]);
      React.useEffect(() => {
        mounted.current = true;
        const probe = new AbortController();
        let checking = false, ready = false;
        const refreshModel = async () => {
          if (document.hidden || checking) return;
          checking = true;
          try {
            const r = await fetch('/dsh-canvas/video-model', { signal: probe.signal, cache: 'no-store' });
            const data = r.ok && await r.json();
            ready = !!data?.available;
            if (!probe.signal.aborted) setModel(ready ? data : null);
          } catch {
            ready = false;
            if (!probe.signal.aborted) setModel(null);
          } finally { checking = false; }
        };
        refreshModel();
        const retry = setInterval(() => { refreshModel(); }, 15000);
        window.addEventListener('focus', refreshModel);
        return () => {
          mounted.current = false; running.current?.abort(); probe.abort();
          clearInterval(retry); window.removeEventListener('focus', refreshModel);
        };
      }, []);
      React.useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(''), 6800);
        return () => clearTimeout(timer);
      }, [message]);
      const close = () => { setPane(''); setMenu(null); setWire(null); setPicker(null); setModal(null); };
      const commit = (g, patch = {}, remember = true) => {
        if (!mounted.current || state.conflict || current().activity) return;
        if (g.nodes.length > 200 || g.edges.length > 400) return setMessage('已达到 200 个节点或 400 条连线的上限');
        const previous = current().board;
        setFuture([]);
        const field = surface.current?.querySelector('textarea:focus');
        if (remember || !field || typing.current !== field)
          setHistory(h => [...h.slice(-24), { ...previous, graph: previous.graph || graph }]);
        typing.current = remember ? null : field;
        service.current.edit({ ...previous, ...patch, graph: g });
      };
      const change = (id, fields, remember = true, patch = {}) => {
        const g = current().board?.graph || graph;
        commit({ ...g, nodes: g.nodes.map(n => n.id === id ? { ...n, ...fields } : n) }, patch, remember);
      };
      const undo = () => {
        if (frozen || !history.length) return;
        const before = current().board;
        setFuture(h => [...h, before]);
        service.current.edit(history.at(-1)); setHistory(h => h.slice(0, -1)); close(); setFocus('');
      };
      const redo = () => {
        if (frozen || !future.length) return;
        const before = current().board;
        setHistory(h => [...h, before]);
        service.current.edit(future.at(-1)); setFuture(h => h.slice(0, -1)); close(); setFocus('');
      };
      const toggleLines = () => { setHideLines(v => !v); setFocus(''); };
      const remove = (id, confirmed = false) => {
        if (frozen) return;
        const n = node(id);
        if (!confirmed && playable(n)) {
          surface.current.querySelectorAll('video').forEach(v=>v.pause());
          close(); setMessage('');
          return setModal({removing:id, file:videoRemovalInfo(graph,n,outName,versions).file});
        }
        if (n?.type === 'storyboard' && (shots.length || n.drafts?.length)) { close(); return setMessage('分镜仍在使用，可单独断开连线或删除镜头'); }
        commit({ nodes: graph.nodes.filter(v => v.id !== id), edges: graph.edges.filter(e => e.id !== id && e.from !== id && e.to !== id) });
        if (confirmed) {
          setOrder(o=>o.filter(v=>v!==id)); setWall(false);
          setMessage('已从画布移除，视频文件仍在项目中。可撤销此次移除');
        }
        close(); setFocus('');
        surface.current?.focus({preventScroll:true});
      };
      const connect = (from, to) => {
        close();
        if (frozen) return;
        const issue = graphLinkProblem(graph, from, to);
        if (issue) return setMessage(issue);
        commit({ ...graph, edges: [...graph.edges, graphEdge(from, to)] });
        setHideLines(false); setFocus(to);
      };
      const add = (type, from, data = {}, point) => {
        setWall(false);
        if (from) setHideLines(false);
        const existing = nodes.find(v => v.type === type && v.sourceKey !== 'branch');
        if (type === 'output' && from?.type === 'image') data = { ...data, sourceKey: 'branch', duration: 3, motion: 'push', ratio: board.ratio };
        else if (['storyboard', 'output'].includes(type) && existing) {
          const target = existing;
          if (from) connect(from.id, target.id);
          else { close(); setFocus(target.id); fit([target], 1.15); }
          return;
        }
        const [, , w, h] = graphTypes[type];
        const c = center();
        const x = point?.x ?? (from ? from.x + graphTypes[from.type][2] + 86 : c.x - w / 2);
        let y = point?.y ?? (from ? graphPort(from, false).y - h / 2 : c.y - h / 2);
        const g = current().board.graph || graph;
        while (stacks.nodes.some(n => x < n.x + graphTypes[n.type][2] + 20 && x + w + 20 > n.x &&
          y < n.y + graphTypes[n.type][3] + 20 && y + h + 20 > n.y)) y += 50;
        if (type === 'output') data = { ...data, ...defaultVideo() };
        const next = graphNode(type, Math.round(x), Math.round(y), data);
        const ns = [...g.nodes, next];
        commit({ nodes: ns, edges: from ? [...g.edges, graphEdge(from.id, next.id)] : g.edges });
        setFocus(next.id); close();
        fit(from && surface.current.clientWidth >= 560 ? [from, next] : [next], 1.03);
        return next;
      };
      const showMenu = (from, e, point) => {
        if (frozen) return;
        const b = surface.current.getBoundingClientRect();
        setPane('');
        setMenu({ from, x: Math.max(6, Math.min(b.width - 192, e.clientX - b.left)), y: Math.max(6, Math.min(b.height - 308, e.clientY - b.top)), point });
      };
      const task = async (title, fn, target) => {
        if (running.current || state.conflict || !board || current().activity) return;
        const ctrl = new AbortController(); running.current = ctrl;
        if (target) setManual({...target, startedAt: Date.now()});
        setBusy(title); setMessage(''); close();
        try {
          await service.current.flush();
          ctrl.signal.throwIfAborted();
          if (current().error) throw new Error(current().error);
          const start = current().revision;
          const check = () => {
            ctrl.signal.throwIfAborted();
            if (current().activity || current().revision !== start) throw new Error('分镜正在由其他任务处理，未覆盖新版本。请核对后重试');
          };
          await fn(ctrl.signal, check);
        } catch (e) {
          if (mounted.current) setMessage(ctrl.signal.aborted ? '已停止等待，请核对已生成的素材' : String(e.message || e));
        } finally {
          if (running.current === ctrl) running.current = null;
          if (mounted.current) { setBusy(''); if (target) setManual(null); }
        }
      };
      const media = n => {
        const q = new URLSearchParams({ cwd: context.cwd, project: context.project });
        if (n.mediaId) q.set('mediaId', n.mediaId);
        else if (n.output) q.set('output', n.output);
        else return '';
        return '/dsh-canvas/video-media?' + q;
      };
      const json = async (path, init) => {
        const r = await fetch('/dsh-canvas/' + path, init);
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.ok) throw new Error(data.error || '工作台服务不可用，请重启 DSH 后重试');
        return data;
      };
      const replaceImages = (target, ids) => {
        const { elementId: old } = target;
        const changed = graph.nodes.map(v => v.id === target.id ? { ...v, ...graphImages(ids) } : v);
        const linked = old && ids.length === 1 && inputs(target).some(v => v.type === 'edit')
          && graph.edges.some(e => e.from === target.id && node(e.to)?.type === 'storyboard');
        const nextShots = linked ? shots.map(s => s.elementId === old ? { ...s, elementId: ids[0] } : s) : shots;
        commit({ ...graph, nodes: changed }, { shots: nextShots });
        const next = !old && graph.edges.find(e=>e.from===target.id && node(e.to)?.type==='output');
        if (next && surface.current?.clientWidth<590) {
          setFocus(next.to);
          fit([node(next.to)],1.08);
        }
      };
      const putFrames = async (frames, parent, target, signal, check) => {
        const ids = [];
        for (const [i, item] of frames.entries()) {
          check(); setBusy('加入图文画布 ' + (i + 1) + ' / ' + frames.length);
          ids.push(await importFrame(item, signal));
        }
        check();
        if (target) replaceImages(target, ids);
        else add('image', parent, graphImages(ids));
        setMessage('已添加 ' + ids.length + ' 张，图文画布同步可见');
      };
      const files = (arr, target) => task('正在导入素材', async (signal, check) => {
        if (!arr.length || arr.length > 30) throw new Error('请一次选择 1 至 30 张图片或一个视频');
        if (arr.some(f => /\.(mp4|mov|webm)$/i.test(f.name))) {
          if (arr.length !== 1 || target && target.type !== 'video') throw new Error('视频请单独导入');
          const f = arr[0];
          if (f.size > 256 * 1024 * 1024) throw new Error('请选择 256 MB 以内的视频');
          const q = new URLSearchParams({ cwd: context.cwd, project: context.project, ext: f.name.split('.').pop().toLowerCase() });
          const result = await json('video-media?' + q, { method: 'POST', body: f, signal });
          check();
          const video = { mediaId: result.mediaId, label: f.name.slice(0, 250) };
          const slot = target && !target.output && !target.mediaId ? target : graph.nodes.find(v => v.type === 'video' && !v.mediaId && !v.output);
          if (slot) {
            change(slot.id, video);
            const child = node(graph.edges.find(e => e.from === slot.id)?.to);
            setWall(false); setFocus(slot.id);
            fit(child && surface.current.clientWidth > 620 ? [slot, child] : [slot], 1.06);
          }
          else add('video', null, video);
          return;
        }
        if (target?.type === 'video') throw new Error('请选择 MP4、MOV 或 WebM 视频');
        const items = [];
        for (const f of arr) {
          if (!/^image\/(png|jpeg|webp)$/i.test(f.type) || f.size > 32 * 1024 * 1024) throw new Error('请导入 32 MB 以内的 PNG、JPEG 或 WebP 图片');
          const url = URL.createObjectURL(f);
          try {
            const item = await graphRaster(url, 4096);
            if (item.dataURL.length > 43 * 1024 * 1024) throw new Error('解码后的图片过大，请缩小后重试');
            items.push({ dataURL: item.dataURL, name: f.name.replace(/\.[^.]+$/, '') + '.png' });
          } finally { URL.revokeObjectURL(url); }
        }
        await putFrames(items, null, target, signal, check);
      });
      const browse = (target, videoOnly = false) => {
        fileTarget.current = target; file.current.value = '';
        file.current.accept = videoOnly ? '.mp4,.webm,.mov' : target ? 'image/png,image/jpeg,image/webp' : 'image/png,image/jpeg,image/webp,.mp4,.webm,.mov';
        file.current.multiple = !videoOnly;
        file.current.click();
      };
      const capture = (n, many, target) => task('正在本地取帧', async (signal, check) => {
        const v = videos.current.get(n.id);
        if (!v?.videoWidth) throw new Error('请等待视频加载后再取帧');
        const times = many ? Array.from({ length: 5 }, (_, i) => v.duration * (i + .5) / 5) : [v.currentTime];
        const slot = target || graph.nodes.find(item => item.type === 'image' && !item.elementId &&
          graph.edges.some(edge => edge.from === n.id && edge.to === item.id));
        await putFrames(await graphCapture(v, times), n, slot, signal, check);
        if (slot && !target) { setFocus(slot.id); fit(surface.current.clientWidth < 600 ? [slot] : [n, slot], 1.06); }
      });
      const textOf = n => n.type === 'shot' && n.shotId ? (shots.find(s => s.id === n.shotId)?.prompt ?? n.content) : n.content;
      const linkedText = n => inputs(n).filter(v => ['prompt','shot'].includes(v.type)).map(textOf).filter(Boolean).join('\n');
      const plan = (n, localOnly = false) => task('正在编写提示词与分镜', async (signal, check) => {
        const ids = graphAssets(graph, n.id);
        if (ids.length > 6) throw new Error('智能分镜每次可参考 6 张图，请从图片组中挑选');
        const images = await Promise.all(ids.map(async id => {
          const item = source(id);
          if (!item) throw new Error('请重新选择已移除的参考图');
          return { elementId: id, name: item.name, ...await graphRaster(item.url, 512, true) };
        }));
        const prompt = linkedText(n);
        const body = { cwd: context.cwd, project: context.project, sessionId: context.sessionId, prompt, ratio: board.ratio, images, localOnly,
          modelSelection: activeChatModelSelection || null, count: n.count || Math.max(3, ids.length) };
        if (!prompt && !images.length) throw new Error('请先连入图片或填写提示词');
        const result = await json('video-plan', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        check();
        const drafts = !ids.length ? result.shots.map(s => s.prompt) : [];
        const nextShots = ids.length ? result.shots.map((s, i) => ({ ...s, id: shots[i]?.id || graphId() })) : [];
        const after = graph.nodes.map(v => v.id === n.id ? { ...v, content: result.prompt, drafts, label: result.mode === 'model' ? '聊天模型' : '本地草稿' } : v);
        commit({ ...graph, nodes: after }, { shots: nextShots });
        setMessage(result.reason || ('已生成 ' + result.shots.length + ' 条镜头提示词' + (drafts.length ? '，点镜头可生成图片' : '')));
      });
      const gen = n => task('正在连接 Codex', async (signal, check) => {
        const images = inputs(n).filter(v => v.type === 'image').map(v => source(v.elementId));
        if (images.some(v => !v)) throw new Error('连线中的参考图已失效，请重新选择');
        const prompt = [linkedText(n), n.content].filter(Boolean).join('\n');
        const result = await generateGraphFrame({ context, images, prompt, ratio: board.ratio, signal, onProgress: setBusy });
        check();
        const target = node(graph.edges.find(e => e.from === n.id)?.to);
        await putFrames([result], n, target, signal, check);
      });
      const render = n => task('正在本地生成 MP4', async (signal, check) => {
        const ids = graphAssets(graph, n.id);
        const usePlan = inputs(n).some(s => s.type === 'storyboard');
        if (!ids.length && (!usePlan || !shots.length)) throw new Error('请先连入图片或已生成的分镜');
        if (ids.length && usePlan) throw new Error('已同时连接分镜和原图，请先断开其中一路');
        if (ids.length > 30) throw new Error('最多支持 30 张图');
        await saveScene(); check();
        if (ids.length) {
          const result = await request('branch', { targetId: n.id, revision: current().revision }, signal);
          check();
          change(n.id, { mediaId: undefined, label: undefined, output: result.output.split(/[\\/]/).pop() });
          setMessage('已生成独立视频，保留原分镜'); return;
        }
        const saved = current();
        if (saved.error || saved.pending) throw new Error(saved.error || '请等待分镜保存完成');
        const result = await request('render', { revision: saved.revision }, signal);
        signal.throwIfAborted();
        if (saved.revision !== current().revision) throw new Error('分镜已更新，上一版已保存至 outputs');
        await service.current.load();
        if (n.mediaId && saved.revision === current().revision) change(n.id, { mediaId: undefined, label: undefined });
        setMessage('已生成 ' + result.board.shots.length + ' 镜视频，可直接播放或继续取帧');
      }, { nodeId:n.id, kind:'render' });
      const prepareGeneration = (n, choice) => {
        const first = inputs(n).some(v => v.type === 'storyboard') ? shots[0] : null;
        const ref = source(inputs(n).find(v => v.type === 'image' && v.elementId)?.elementId || first?.elementId);
        if (!ref) return setMessage('请先连接一张参考图片或已有的分镜');
        if (!choice.lengths.includes(choice.duration)) return setMessage('请重新选择当前模型支持的时长');
        const prompt = (linkedText(n) || first?.prompt || '').trim();
        if (!prompt) return setModal({ motionFor: n, text: '' });
        const job = { n, choice, ref, prompt };
        if (choice.api) setModal({ generate: job });
        else modelVideo(job);
      };
      const modelVideo = ({ n, choice, ref, prompt }) => {
        const label = choice.api?.name || model?.label || '本机 ComfyUI';
        return task(label + ' 正在生成视频', async (signal, check) => {
          const params = graphVideoParams(choice);
          const body = { cwd: context.cwd, project: context.project, sessionId: context.sessionId,
            imageData: ref.url, prompt, ...params, allowRemote: !!choice.api };
          const result = await json('video-model', { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          check();
          change(n.id, { ...params, mediaId: result.mediaId, output: undefined, label });
          setMessage('已用 ' + label + ' 生成视频');
        }, { nodeId:n.id, kind:'model' });
      };
      const addMotion = (target, text) => {
        const existing = inputs(target).find(v => v.type === 'prompt');
        if (existing) { change(existing.id, { content: text }); close(); return; }
        const x = target.x - 310;
        let y = target.y + 252;
        while (nodes.some(n => x < n.x + graphTypes[n.type][2] + 12 && x + 250 > n.x &&
          y < n.y + graphTypes[n.type][3] + 12 && y + 167 > n.y)) y += 48;
        const motion = graphNode('prompt', x, y, { content: text });
        commit({ nodes: [...graph.nodes, motion], edges: [...graph.edges, graphEdge(motion.id, target.id)] });
        close(); setHideLines(false);
        fit(surface.current.clientWidth < 590 ? [target] : [motion, target], 1.08);
      };
      const press = (e, mode, id) => {
        if (wall || (mode !== 'pan' && frozen) || e.button > 1 || drag.current) return;
        if (mode === 'pan' && e.target.closest('button,input,video,textarea,select,.vg-card,.vg-pop,.vg-modal,.vg-tools,.vg-status,.vg-overlay,.vg-rail,.vg-drawer,.vg-intro>div,.vg-mode')) return;
        if (mode === 'node' && e.target.closest('button,input,video,textarea,select')) return;
        e.preventDefault(); e.stopPropagation();
        setPane(''); setMenu(null); setFocus(id || ''); setWire(null);
        surface.current.focus({ preventScroll: true });
        surface.current.setPointerCapture(e.pointerId);
        drag.current = { mode, id, pointer: e.pointerId, x: e.clientX, y: e.clientY, view, n: node(id) };
      };
      const point = e => {
        const box = surface.current.getBoundingClientRect();
        return { x: (e.clientX - box.left - view.x) / view.z, y: (e.clientY - box.top - view.y) / view.z };
      };
      const move = e => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 3) return;
        d.moved = true;
        if (d.mode === 'pan') setView({ ...d.view, x: d.view.x + dx, y: d.view.y + dy });
        if (d.mode === 'node') setDelta({ id: d.id, x: Math.round(d.n.x + dx / d.view.z), y: Math.round(d.n.y + dy / d.view.z) });
        if (d.mode === 'link') setWire({ from: d.id, end: point(e) });
      };
      const end = e => {
        const d = drag.current;
        if (!d || d.pointer !== e.pointerId) return;
        drag.current = null;
        surface.current.releasePointerCapture(e.pointerId);
        setWire(null); setDelta(null);
        if (e.type !== 'pointerup') return;
        if (d.mode === 'node' && d.moved) change(stacks.anchors.get(d.id) || d.id, {
          x: Math.round(d.n.x + (e.clientX - d.x) / d.view.z),
          y: Math.round(d.n.y + (e.clientY - d.y) / d.view.z)
        });
        if (d.mode === 'link') {
          const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-vgn]')?.dataset.vgn;
          if (d.moved && target && target !== d.id) connect(d.id, target);
          else showMenu(d.n, e, d.moved ? point(e) : undefined);
        }
      };
      const onKey = e => {
        if (modal?.removing || modal?.bin) {
          e.stopPropagation();
          if (e.key === 'Escape') { e.preventDefault(); close(); surface.current.focus({preventScroll:true}); }
          if (['Delete','Backspace'].includes(e.key) || e.key === 'Enter' && e.repeat) e.preventDefault();
          if (e.key === 'Tab') {
            const buttons = [...surface.current.querySelectorAll('.vg-modal button:enabled')];
            if (e.target === buttons[e.shiftKey ? 0 : buttons.length-1]) {
              e.preventDefault(); buttons[e.shiftKey ? buttons.length-1 : 0]?.focus();
            }
          }
          return;
        }
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (pane==='voice' || pane==='tools') { setPane(''); return; }
          if (reviewing && !modal && !picker) { locate(node(focus)); return; }
          if (wall && !modal && !picker) enterWall(false);
          if (!modal && !picker && !menu && !pane && !wire && !wall) setOrder([]);
          drag.current = null; setDelta(null); close(); setFocus(''); return;
        }
        if (e.target.closest('input,textarea,select,.vg-sequence,.vg-pick,.vg-origin,[contenteditable=true]') || wall || modal || picker || menu || pane) return;
        if (e.target.closest('video,.vg-takes') && !['Delete','Backspace'].includes(e.key)) return;
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault(); e.stopPropagation(); return e.shiftKey ? redo() : undo();
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault(); e.stopPropagation();
          const id = e.target.closest('[data-vgn]')?.dataset.vgn || focus;
          if (id && !e.repeat) remove(id);
          return;
        }
        if (e.metaKey || e.ctrlKey) return;
        if (e.code === 'KeyF' && e.shiftKey && e.altKey) { e.preventDefault(); layoutNodes(); }
        if (e.key === '0') locate();
        if (e.key.toLowerCase() === 'l') toggleLines();
      };
      const btn = (icon, label, run, text, other = {}) => E('button', {
        type: 'button', title: label, 'aria-label': label, onClick: run, ...other
      }, icon && benchIcon(icon, 16), text && E('span', null, text));
      const small = (text, cls) => E('small', { className: cls }, text);
      const trashButton = (n, text) => btn('trash', '删除或移除 · '+labelFor(n), e=>{
        e.stopPropagation(); remove(n.id);
      }, text, {disabled:frozen, className:'vg-trash-button', onPointerDown:e=>e.stopPropagation()});
      const openPicker = target => {
        close();
        setPicker({ target, ids: (target?.elementIds || picked.map(v => v.id)).filter(id => source(id)) });
      };
      const useImages = (target, ids) => {
        if (!ids.length || frozen) return;
        if (target) replaceImages(target, ids);
        else add('image', null, graphImages(ids));
        close();
      };
      const plus = (n, type, label, icon, data) => btn(icon, label, () => add(type, n, data), label, { disabled: frozen });
      const renderImage = n => {
        const item = source(n.elementId), ids = n.elementIds || (item ? [item.id] : []);
        const parent = inputs(n)[0];
        const linked = graph.edges.find(e=>e.from===n.id && node(e.to)?.type==='output');
        return E(React.Fragment, null,
          item ? E('button', { className: 'vg-cover', onClick: () => setModal({ image: item }), title: '查看原图' },
            E('img', { src: item.url, alt: item.name, draggable: false }), E('i', null, benchIcon('zoom', 14)))
            : E('button', { className: 'vg-cover vg-empty', disabled: frozen, onClick: () => openPicker(n) }, benchIcon('assets', 32), n.elementId ? '重新选择图片' : '选择图文素材'),
          ids.length > 1 && E('div', { className: 'vg-thumbs vg-scroll' }, ids.map((id, i) =>
            E('button', { key: id, 'aria-pressed': n.elementId === id, title: source(id)?.name || '素材已移除', onClick: () => change(n.id, { elementId: id }), disabled: frozen },
              source(id) ? E('img', { src: source(id).url, alt: '参考图 ' + (i + 1) }) : '×'))),
          E('div', { className: 'vg-row' },
            parent && ['video','output'].includes(parent.type) ? btn('refresh', '重新取当前帧', () => capture(parent, false, n), '重新取帧', { disabled: frozen })
              : btn('assets', '选择参考素材', () => openPicker(n), ids.length ? '换图' : '选图', { disabled: frozen }),
            plus(n, 'edit', '图生图', 'spark'),
            linked ? btn('film','打开相连的视频节点',()=>locate(node(linked.to)),'去视频', {title:'打开相连的视频节点，点右侧加号可新增分支'})
              : btn('film','连接到视频',()=>add('output', n),'做视频', {disabled:frozen})));
      };
      const renderPrompt = n => {
        const isEdit = n.type === 'edit';
        const linked = linkedText(n);
        return E(React.Fragment, null,
          E('textarea', { 'aria-label': graphTypes[n.type][0] + '内容', maxLength: n.type === 'shot' ? 2000 : 4000, disabled: frozen,
            placeholder: isEdit ? (linked ? '补充修改要求…' : '描述想生成的图，或连接提示词…') : '例如，暖色陶艺广告，从器形远景推进到釉面细节，最后定格。',
            value: textOf(n) || '', onChange: e => {
              const content = e.target.value;
              if (n.shotId && shots.some(s => s.id === n.shotId)) commit(graph, { shots: shots.map(s => s.id === n.shotId ? { ...s, prompt: content } : s) }, false);
              else change(n.id, { content }, false);
            } }),
          E('div', { className: 'vg-row' },
            isEdit ? small('Codex · ' + inputs(n).filter(v => v.type === 'image' && v.elementId).length + ' 张参考') : small(n.type === 'shot' ? '镜头描述' : '创作方向'),
            isEdit ? btn('spark', '用 Codex 生成一张图片', () => gen(n), '生成图片', { disabled: frozen, className: 'vg-primary' }) : plus(n, 'edit', '生成图片', 'spark')));
      };
      const renderPlan = n => {
        const drafts = !shots.length && n.drafts?.length ? n.drafts : [];
        const items = drafts.length ? drafts.map(prompt => ({ prompt })) : shots;
        return E(React.Fragment, null,
          E('div', { className: 'vg-row vg-params' },
            small(n.label || (items.length ? items.length + ' 镜 · ' + total + 's' : '镜头数量')),
            E('select', { value: n.count || 5, disabled: frozen, 'aria-label': '生成镜头数', onChange: e => change(n.id, { count: +e.target.value }) },
              Array.from({ length: 30 }, (_, i) => E('option', { key: i, value: i + 1 }, (i + 1) + ' 镜'))),
            btn('spark', '自动生成分镜和提示词', () => plan(n), '自动分镜', { disabled: frozen, className: 'vg-primary', title: '将连入的图片预览和提示词发送给当前聊天模型。仅在本机处理请点下方的本地草稿' })),
          E('div', { className: 'vg-list vg-scroll' }, items.length ? items.map((s, i) => {
            const item = source(s.elementId);
            return E('button', { key: i, className: 'vg-shot', 'aria-label': '编辑镜头 ' + (i + 1), onClick: () => setModal({ index: i, owner: n }), disabled: frozen },
              item ? E('img', { src: item.url, alt: '' }) : E('i', null, benchIcon('assets')),
              E('div', null, E('strong', null, String(i + 1).padStart(2, '0'), '　', s.id ? motionNames[s.motion] : '文字草稿',
                s.duration && small(s.duration + 's')), E('p', null, s.prompt || item?.name || '编辑画面提示词')), benchIcon('right', 14));
          }) : E('div', { className: 'vg-empty' }, benchIcon('stack', 34), E('strong', null, '从图片或一句话开始'),
            small('连入素材，自动生成每镜的画面描述、时长与运镜。'))),
          E('div', { className: 'vg-row' },
            btn('editType', '查看整体提示词', () => setModal({ brief: n }), '总提示词', { disabled: !n.content }),
            btn('stack', '仅本地生成分镜，不调用模型', () => plan(n, true), '本地草稿', { disabled: frozen }),
            btn('play', '预览全部镜头', () => preview(), '预览', { disabled: !shots.length || frozen })));
      };
      const montageInfo = n => {
        if (n?.sourceKey !== 'montage' || !n.content) return null;
        try {
          const data = JSON.parse(n.content);
          if (!Array.isArray(data.ids) || !data.ids.length || data.ids.length>12 ||
            data.ids.some(id=>typeof id!=='string')) return null;
          const transition = { dissolve: '叠化', fade: '淡入淡出', wipe: '擦除', cut: '硬切' }[data.transition];
          return { ...data, transition: typeof transition === 'string' ? transition : '未标明转场',
            summary: [Number.isFinite(n.duration) ? Number(n.duration.toFixed(2)) + ' 秒' : data.ids.length+' 段', data.voice ? '配音' : '无配音', data.subtitles ? '字幕' : '无字幕'].join(' · ') };
        } catch { return null; }
      };
      const montageDetails = data => {
        const seconds = v => Number.isFinite(v) ? Number(v.toFixed(2)) + ' 秒' : '';
        const fps = Number(data.fps) > 0 ? Number(data.fps) : 24;
        const cues = Array.isArray(data.cues) ? data.cues : [];
        return overlay('剪辑详情', E('div', { className:'vg-cut-info vg-scroll' },
          typeof data.title === 'string' && data.title && E('strong', null, data.title),
          E('p', null, [data.summary, data.transition, !data.hasOriginal ? '素材无原声' : data.original_audio === 'mute' ? '原声静音' : data.original_audio === 'duck' && data.voice ? '原声降低' : '保留原声', fps + ' fps'].join(' · ')),
          data.voice && E('p',null,'配音 · '+voiceName(data.speech?.voice || 'Tingting')+' · '+(Number(data.speech?.speed)||1)+'×'),
          E('h4', null, '镜头顺序'),
          data.ids.slice(0, 12).map((id, i) => {
            const sourceNode = node(id), clip = data.clips?.[i];
            const caption = data.narration?.[i];
            const timing = [clip?.frames && seconds(clip.frames / fps), Number.isFinite(clip?.speed) && clip.speed !== 1 && Number(clip.speed.toFixed(2)) + '×'].filter(Boolean);
            return E('div', { key:i, className:'vg-cut-line' },
              E('strong', null, String(i + 1).padStart(2, '0') + '　' + (sourceNode ? labelFor(sourceNode) : '原片已移除')),
              timing.length > 0 && small(timing.join(' · ')),
              typeof caption === 'string' && caption && E('p', null, caption));
          }),
          !!cues.length && E('details', { open:true }, E('summary', null, '旁白时间轴 · ' + cues.length + ' 条'),
            cues.map((cue, i) => typeof cue?.text === 'string' && E('div', { key:i, className:'vg-cut-line' },
              small(seconds(cue.start) + ' – ' + seconds(cue.end)), E('p', null, cue.text))))),
          E(React.Fragment,null,
            btn('stack','按原顺序选回全部源视频', () => { close(); data.ids.forEach(revealTake); setOrder(data.ids.slice()); setFocus(''); setMessage(''); },
              '选回原片', {disabled:frozen || !data.ids.every(id=>playable(node(id)))}),
            btn('chat','让 Agent 修改这版剪辑', () => { const target=modal.montage.target; close(); askAgent(target); },
              '让 Agent 修改', {className:'vg-primary',disabled:frozen})));
      };
      const renderVideo = n => {
        const output = n.type === 'output', main = output && inputs(n).some(v => v.type === 'storyboard');
        const src = fileFor(n), details = montageInfo(n);
        if (!output && !src) return E('button', {
          className:'vg-cover vg-empty', disabled:frozen, onClick:()=>browse(n, true)
        }, benchIcon('import', 28), '选择视频', small('MP4 · MOV · WebM'));

        const branch = output && (n.sourceKey === 'branch' || inputs(n).some(v => v.type === 'image'));
        const activeTask = output && (manual?.nodeId === n.id ? manual : activity?.nodeId === n.id ? activity : null);
        const localRender = activeTask?.kind === 'render';
        const activeModel = !!activeTask && !localRender;
        const pendingTitle = localRender ? '正在导出视频' : activeTask === activity && activity ? '正在处理视频' : '正在生成视频';
        const choice = output && graphVideoChoice(n, catalog, model, board.ratio, main ? shots[0]?.duration : undefined);
        const update = fields => change(n.id, { ...graphVideoParams(choice), ...fields }, true,
          main && fields.ratio ? { ratio: fields.ratio } : {});
        const selectModel = id => {
          if (id === 'add') return configureVideo();
          const patch = graphSwitchVideoModel(id, catalog, model, n);
          if (!patch) return setMessage('该视频模型已移除，请重新选择。');
          change(n.id, patch);
        };
        const available = output && !choice.stale && (choice.api || model);
        const engine = choice.api ? choice.api.name : model?.label || 'ComfyUI';
        const hasPrompt = output && (linkedText(n) || (main && shots[0]?.prompt) || '').trim();
        const motionOnly = !choice.stale && !choice.api && !model;
        const localSize = motionOnly ? (choice.ratio==='1:1' ? '960×960' : '720p') : choice.size || '工作流';
        const refs = output ? inputs(n).filter(v=>v.type==='image') : [];
        const reference = refs.find(v=>v.elementId) || refs[0];
        const item = source(main ? shots[0]?.elementId : reference?.elementId);
        const direct = !!reference && !!item;
        const posterLabel = main ? shots.length ? '预览分镜' : '等待分镜画面' :
          item ? '查看视频参考图' : reference ? '选择视频参考图' : '连入图片或分镜';
        return E(React.Fragment, null,
          activeTask ? E('div',{className:'dsh-pending vg-pending'},
            E(GraphActivityTime, {key:activeTask.startedAt, start:activeTask.startedAt, title:pendingTitle,
              detail:localRender ? (direct ? '本地运镜' : '分镜导出') : choice.ratio, percent:activeTask.percent}))
          : src ? E(GraphPlayer, { key:n.id, 'aria-label': labelFor(n), controls: true, playsInline: true,
            preload:'metadata', src,
            onPointerDownCapture: () => setFocus(n.id), onFocus: () => setFocus(n.id),
            register: el => el ? videos.current.set(n.id, el) : videos.current.delete(n.id),
            onError: () => setMessage('视频无法预览，请确认源文件可用，或改用 H.264 MP4') })
            : E('button', { className: 'vg-poster','aria-label':posterLabel,title:posterLabel,
                disabled:frozen || !(main && shots.length || reference),
                onClick:()=>main ? preview() : item ? setModal({image:item}) : openPicker(reference) },
              item && E('img', { src: item.url, alt: '' }),
              item ? main && shots.length ? E('i', null, benchIcon('play', 19)) : null :
                E('span', null, benchIcon(reference?'assets':'film', 26),posterLabel)),
          src && details && E('div',{className:'vg-cut-actions'},
            E('button', { type: 'button', className:'vg-cut-summary', 'aria-label':'剪辑详情 · ' + labelFor(n),
              onClick:() => setModal({ montage: {...details,target:n} }) }, benchIcon('stack', 14), '剪辑详情',
              small(Number(n.duration).toFixed(2)+' 秒'),benchIcon('right', 13)),
            btn('mic','配音与试听 · '+labelFor(n),()=>openVoice(n),'配音',{disabled:frozen})),
          src && E('div', { className: 'vg-row vg-clip-tools' },
            btn('assets', '提取当前帧', () => capture(n, false), '取当前帧', { disabled: frozen }),
            btn('stack', '均匀提取五帧', () => capture(n, true), '抽取 5 帧', { disabled: frozen }),
            btn('chat', 'AI 后期', () => askAgent(n), 'AI 后期', { className: 'vg-post', disabled: frozen, 'aria-pressed': clipId === n.id })),
          output && E('div', { className: 'vg-row vg-engine' },
            E('span',null,'模型'),
            E('select', { 'aria-label': '视频模型', title: choice.stale ? '原配置有变动，请重新选择' : motionOnly ? '本机 ComfyUI 未连接，仍可本地导出无声视频' : engine,
              value: choice.stale ? 'stale' : choice.id, disabled: frozen, onChange: e => selectModel(e.target.value) },
              choice.stale && E('option', { value: 'stale', disabled: true }, '设置已变更，请重选'),
              E('option', { value:'local' }, model ? engine + ' · 本机' : '本地运镜 · 无需 API'),
              (catalog?.models || []).map(m => E('option', { key:m.id, value:m.id }, m.name + (m.capabilitySource === 'fallback' ? ' · 通用档位' : ' · API'))),
              E('option', { value:'add' }, '＋ 配置视频 API…')),
            btn('settings','配置视频模型', configureVideo, null, { disabled: !!busy })),
          output && E('div', { className:'vg-row vg-video-params' },
            E('span',null,'画幅'),E('span',null,'分辨率'),E('span',null,'时长'),
            E('select', { disabled: frozen || choice.stale, 'aria-label': '视频画幅', title:'生成画幅', value: choice.ratio,
              onChange: e => update({ ratio: e.target.value }) },
              ['16:9','9:16','1:1'].map(r => E('option', { key: r, value: r }, r))),
            E('select', { disabled: frozen || !choice.api || choice.stale, 'aria-label': '视频分辨率',
              title:choice.api ? '视频分辨率' : motionOnly ? '本地导出按画幅确定分辨率' : '分辨率由本机工作流决定', value: choice.resolution || '',
              onChange: e => update({ resolution: e.target.value }) },
              choice.api && !choice.stale ? choice.resolutions.map(r => E('option', { key:r, value:r }, r === '4k' ? '4K' : r)) :
                E('option', { value:'' }, choice.stale ? '—' : localSize)),
            E('select', { disabled: frozen || choice.stale, 'aria-label':'视频时长', title:'当前镜头时长', value: choice.duration,
              onChange: e => update({ duration:+e.target.value }) },
              !choice.lengths.includes(choice.duration) && E('option',{value:choice.duration,disabled:true},choice.stale ? '—' : '选时长'),
              choice.lengths.map(v => E('option',{key:v,value:v},v + ' 秒')))),
          output && E('div', { className:'vg-row vg-generate' },
            !!direct && E('select', { 'aria-label':'单图运镜', title:'仅用于本地运镜导出，不影响模型生成', value:n.motion || 'push', disabled:frozen,
              onChange:e => change(n.id, { motion:e.target.value }) },
              Object.entries(motionNames).map(([v,label]) => E('option',{key:v,value:v},label))),
            btn('export','本地运镜导出 MP4', () => render(n), localRender ? '导出中' : direct ? '本地导出' : '分镜导出',
              { className:motionOnly && item ? 'vg-primary' : '', title:'用图片运镜导出无声 MP4，不调用视频模型。分辨率随画幅确定。', disabled: frozen || !!state.error || !(direct || main && shots.length) }),
            available ? btn('spark', '用首张图在 ' + engine + ' 生成视频', () => prepareGeneration(n, choice),
              activeModel ? '生成中' : !choice.api && model?.busy ? '占用中' : !hasPrompt && item ? '写提示词' : choice.api ? 'API 生成' : '生成视频',
              { className:'vg-primary', title:(main ? '仅生成分镜首镜 · ' : '') + engine + (choice.api ? ' · 可能计费' : ''),
                disabled:frozen || (!choice.api && model?.busy) || !item || !!state.error })
            : btn('plus','打开视频模型设置', configureVideo, choice.stale ? '模型设置' : '接入 API', {className:choice.stale?'vg-primary':'',disabled:!!busy})));
      };
      const openShotBranch = (n, s, prompt) => {
        const leaf = graph.nodes.find(v => s?.id && v.type === 'shot' && v.shotId === s.id && graph.edges.some(e => e.from === n.id && e.to === v.id));
        const y = Math.max(...graph.nodes.map(v => v.y + graphTypes[v.type][3])) + 50;
        const draft = leaf || graphNode('shot', n.x + 380, y, { content: prompt, shotId: s?.id });
        const edit = graphNode('edit', draft.x + 324, y);
        commit({ nodes: [...graph.nodes, ...(leaf ? [] : [draft]), edit],
          edges: [...graph.edges, ...(leaf ? [] : [graphEdge(n.id, draft.id)]), graphEdge(draft.id, edit.id)] });
        close(); setFocus(edit.id); fit(surface.current.clientWidth < 560 ? [edit] : [draft, edit], 1.1);
      };
      const switchTake = (from, id) => {
        if (frozen) return;
        videos.current.get(from)?.pause();
        close(); setMessage(''); setFocus(id);
        setOrder(graphStackOrder(ordered,from,id));
      };
      const takeBar = take => {
        const group = versions.groups.get(take.family);
        const id = take.node.id, i = group.indexOf(take);
        const select = target => switchTake(id,target.node.id);
        const caption = t => 'V'+t.number+(t.latest?' 最新':'');
        return E('div',{className:'vg-takes',role:'group','aria-label':take.heading+' · 切换版本',
          onPointerDown:e=>e.stopPropagation(),onClick:e=>e.stopPropagation()},
          versionBadge(take,true),
          group.length <= 4 ? group.map(t=>E('button',{key:t.node.id,type:'button',disabled:frozen,
            title:t.name+' · '+t.change, 'aria-label':'切换到 '+t.name+(t.latest?' · 最新':'')+' · '+t.change,
            'aria-pressed':t===take, onClick:()=>select(t)},'V'+t.number,t.latest && E('small',null,'最新'))) :
          E(React.Fragment,null,
            btn('left','上一个版本',()=>select(group[i-1]),null,{disabled:frozen||!i}),
            E('select',{value:id,disabled:frozen,'aria-label':take.heading+' · 选择版本',
              onChange:e=>switchTake(id,e.target.value)},group.map(t=>E('option',{key:t.node.id,value:t.node.id},
                caption(t)+' · '+t.change))),
            btn('right','下一个版本',()=>select(group[i+1]),null,{disabled:frozen||i===group.length-1})));
      };
      const renderNode = n => {
        const [title, icon, width, height] = graphTypes[n.type];
        const take = versions.items.get(n.id);
        const selectedNode = focus === n.id || clipIds.includes(n.id);
        const canLink = wire && !graphLinkProblem(graph, wire.from, n.id);
        const hasInput = n.type !== 'video' && n.type !== 'prompt';
        const composite = n.type === 'video' && (['post','montage'].includes(n.sourceKey) || filmLinks.some(e => e.to === n.id));
        const clip = n.type === 'video';
        const input = n.type === 'image';
        const working = activeIds.includes(n.id) || manual?.nodeId === n.id;
        return E('article', { key: stacks.anchors.get(n.id) || n.id, 'aria-busy': working, className: 'vg-card' + (take?.total>1?' vg-stacked':'') + (!working && !selectedNode && related.size && !related.has(n.id) && !wire ? ' vg-muted' : '') + (selectedNode ? ' vg-active' : '') + (canLink ? ' vg-target' : ''),
          'data-vgn': n.id, 'data-kind': n.type, 'data-series':take?.kind, 'aria-label': take?.name || title, style: { left: n.x, top: n.y, width, height },
          ...pickEvents(n),
          onPointerDown: e => { if (e.target.closest('.vg-pick,.vg-version-badge')) return; setPane(''); setMenu(null); setFocus(n.id); if (e.target.closest('header,.vg-cover,.vg-poster')) press(e, 'node', n.id); },
          onDoubleClick: e => { if (e.target.closest('header') && !e.target.closest('button') && !modified(e)) fit([n], 1.15); } },
          E('header', { title: '拖动节点，双击放大' }, playable(n) ? pickButton(n) : benchIcon(icon, 16),
            E('strong', { title:take?.name }, take?.heading || labelFor(n)),
            take && take.total<=1 && !working && versionBadge(take,true),
            working && n.type !== 'output' && E(GraphActivityTime, { key: (activity || manual).startedAt, start: (activity || manual).startedAt }),
            input && n.elementIds?.length > 1 && small(n.elementIds.length + ' 张'),
            n.type === 'output' && !n.mediaId && inputs(n).some(v => v.type === 'storyboard') && outName && btn('folder', '在访达中显示已导出文件', () => request('reveal', { revision: state.revision }).catch(e => setMessage(e.message))),
            (playable(n) || input && n.elementId) && transferButton(n),
            playable(n) && trashButton(n),
            btn('more', '管理' + title + '节点', e => { e.stopPropagation(); const b = surface.current.getBoundingClientRect();
              setMenu({ manage: n, x: Math.max(6, Math.min(b.width - 192, e.clientX - b.left)), y: Math.max(6, Math.min(b.height - 240, e.clientY - b.top)) });
            }, null, { disabled: frozen })),
          take?.total>1 && takeBar(take),
          n.type === 'storyboard' ? renderPlan(n) : input ? renderImage(n) : clip || n.type === 'output' ? renderVideo(n) : renderPrompt(n),
          composite && E('span', { className: 'vg-port vg-in', title: n.sourceKey === 'montage' ? '剪辑使用的源视频' : n.sourceKey === 'post' ? '后期处理的源视频' : '虚线表示合片所用的原始镜头', style: { cursor: 'help' } }),
          hasInput && E('span', { className: 'vg-port vg-in', title: '将其他节点的输出拖到这里', 'aria-label': title + '输入端' }),
          E('button', { type: 'button', className: 'vg-port vg-out', title: '拖动连线，或点击添加下游节点', 'aria-label': title + '输出端',
            disabled: frozen, onPointerDown: e => press(e, 'link', n.id),
            onClick: e => { if (!e.detail) showMenu(n, e); } }, benchIcon('plus', 12)));
      };
      const renderEdge = edge => {
        const a = node(edge.from), b = node(edge.to);
        if (!a || !b) return null;
        const path = graphCurve(graphPort(a, false), graphPort(b, true));
        const active = edge.id === focus || related.has(edge.from) && related.has(edge.to);
        if (edge.via) {
          const t = versions.items.get(edge.from), label = '查看来源 · '+t.name+' → '+labelFor(b);
          const mark = graphOrigin(graphPort(a,false),graphPort(b,true),stacks.origins.get(edge.to),edge);
          const sourceName = t.heading.split(' · ')[0].replace('镜头 ','镜')+' V'+t.number;
          const activate = () => { if (!frozen) { locate(a); if (ordered.length<2) setOrder([]); } };
          return E('g',{key:edge.id,className:'vg-edge vg-origin'+(active?' vg-on':'')},
            E('path',{d:mark.path,strokeDasharray:'3 6'}),
            E('g',{role:'button',tabIndex:frozen?-1:0,'aria-label':label,
              transform:'translate('+mark.x+' '+mark.y+')',
              onPointerDown:e=>e.stopPropagation(),onClick:activate,onKeyDown:e=>{
                if (e.key==='Enter'||e.key===' ') { e.preventDefault(); e.stopPropagation(); activate(); }
              }},
              E('title',null,label),E('rect',{x:-29,y:-11,width:58,height:22,rx:10}),
              E('text',{textAnchor:'middle',y:4},sourceName)));
        }
        if (edge.take) return E('g', { key: edge.id, className: 'vg-edge' + (active ? ' vg-on' : ''), 'aria-label': '合片来源 · 第 ' + edge.take + ' 镜' },
          E('path', { d: path, strokeDasharray: '7 5' }));
        return E('g', { key: edge.id, className: 'vg-edge' + (active ? ' vg-on' : ''), 'data-type': a.type },
          E('path', { d: path }),
          E('path', { d: path, className: 'vg-hit', onPointerDown: e => {
            e.preventDefault(); e.stopPropagation(); setFocus(edge.id); setMenu(null); surface.current.focus({ preventScroll: true });
          } }, E('title', null, '点击选中连线，按 Delete 断开')));
      };
      const overlay = (title, content, foot) => E('div', { className: 'vg-overlay', onPointerDown: e => { if (e.target === e.currentTarget) close(); } },
        E('section', { className: 'vg-modal vg-scroll', role: 'dialog', 'aria-label': title },
          E('header', null, E('strong', null, title), btn('close', '关闭弹层', close)), content, foot && E('footer', null, foot)));
      const openBin = () => {
        close(); setMessage('');
        const pending = {bin:true};
        setModal(pending);
        request('video_bin').then(({entries})=>setModal(m=>m===pending ? {...m, entries} : m),
          e=>setModal(m=>m===pending ? {...m, error:e.message} : m));
      };
      const recycle = (trashId) => {
        const restore = !!trashId;
        const detail = restore ? {trashId} : {targetId:modal.removing, expectedFile:modal.file};
        if (!restore && !board.graph) commit(graph);
        task(restore ? '正在还原视频' : '正在移入回收站', async (signal,check) => {
          check();
          const result = await service.current.recycle(restore ? 'video_restore' : 'video_trash',detail,signal);
          if (!mounted.current) return;
          // Old local snapshots refer to moved files. Restoration goes through
          // the same revision lock as deletion and rebinds the Agent selection.
          setHistory([]); setFuture([]); setWall(false); setFocus(''); setOrder([]);
          surface.current?.focus({preventScroll:true});
          if (!restore) return setMessage('已移入视频回收站，可从左侧「回收站」还原');
          setMessage(result.detached ? '原节点已更新，视频已还原为独立素材' : '视频已还原');
          requestAnimationFrame(()=>{
            const target = latest.current?.stacks.byId.get(result.restoredId);
            if (mounted.current && target) {
              const index = videoVersionIndex(result.board.graph,result.board.shots);
              const take = index.items.get(target.id);
              if (take?.total>1) setPins(old=>new Map(old).set(take.family,
                {id:target.id,latest:index.groups.get(take.family).at(-1).node.id}));
              focusId(target.id); fit([target],1.1);
            }
          });
        });
      };
      const binDialog = () => overlay('视频回收站',
        E('div',{className:'vg-bin'},
          modal.error || (!modal.entries ? '正在读取…' : !modal.entries.length ? '回收站是空的' :
            modal.entries.map(entry=>E('div',{key:entry.trashId,className:'vg-bin-row'},
              E('div',{title:entry.file},E('strong',null,entry.label),
                small(new Date(entry.date).toLocaleString()+(entry.subtitles?' · 含字幕':''))),
              btn('undo','还原 · '+entry.label,()=>recycle(entry.trashId),'还原',{disabled:frozen})))),
          small('文件保存在当前项目中，仍占用磁盘空间。')),
        btn(null,'关闭回收站',close,'关闭',{autoFocus:true}));
      const removalDialog = n => {
        const take = versions.items.get(n.id);
        const {file,keep,uses,links} = videoRemovalInfo(graph,n,outName,versions);
        const stacked = take?.total>1;
        const confirm = !!modal.confirm;
        const target = stacked ? 'V'+take.number : '此视频';
        const remaining = stacked ? '其他 '+(take.total-1)+' 版保留。' : '';
        const impact = keep ? '保留空节点和输入连线，可重新'+(n.type==='video'?'导入':'生成')+'。'
          : (stacked ? '移除这版' : '移除此节点')+'及关联连线。'+remaining;
        const blocked = !file || file!==modal.file ? '视频已更新，请重新选择。' :
          uses.length ? '仍被「'+labelFor(node(uses[0]))+'」'+(uses.length>1?'等 '+uses.length+' 个节点':'')+'引用。为保留源片，暂不能删除文件。' : '';
        const summary = E('div',{className:'vg-remove-summary'},
          E('video',{muted:true,playsInline:true,preload:'metadata',src:fileFor(n)+'#t=0.02','aria-hidden':true}),
          E('div',null,E('strong',null,labelFor(n)),small(take?.change || '项目视频'),
            small((stacked ? '共 '+take.total+' 版 · ' : '')+links.length+' 条关联连线')));
        const choice = (icon,name,info,run,danger) => E('button',{type:'button',className:'vg-remove-choice'+(danger?' vg-danger':''),
          'aria-label':name, onClick:run, disabled:frozen || danger && !!blocked},
          benchIcon(icon,18),E('div',null,E('b',null,name),small(info)),benchIcon('right',14));
        if (confirm) return overlay(stacked ? '确认删除 '+target+' 的视频文件？' : '确认删除视频文件？',
          E('div',{className:'vg-remove-body'},summary,
            E('p',null,blocked || (impact+'项目内的视频'+(n.sourceKey==='montage'?'和同名字幕（如有）':'')+'将移入「视频回收站」，可在左侧还原。')),
            E('code',null,file)),
          E(React.Fragment,null,btn(null,'取消删除',close,'取消',{autoFocus:true,key:'cancel-file'}),
            btn('trash','确认移入回收站',()=>recycle(),'移入回收站',{className:'vg-confirm-trash',disabled:frozen || !!blocked})));
        return overlay(stacked?'如何处理 '+target+'？':'如何处理这个视频？',
          E('div',{className:'vg-remove-body'},summary,
            choice('disconnect','仅从画布移除',(stacked?'移除这版':'移除节点')+'及关联连线，保留文件，可撤销。'+remaining+(uses.length?'下游可能无法再编辑原片。':''),
              ()=>remove(n.id,true)),
            choice('trash','删除视频文件',blocked || (keep ? impact+'移入回收站，不影响外部原片。' :
              (stacked?'只将 '+target:'将此视频')+' 移入回收站，保留原始素材。'),
              ()=>setModal({...modal,confirm:true}),true)),
          btn(null,'取消移除',close,'取消',{autoFocus:true,key:'cancel-remove'}));
      };
      const dialog = () => {
        if (modal?.bin) return binDialog();
        if (modal?.removing && node(modal.removing)) return removalDialog(node(modal.removing));
        if (modal?.montage) return montageDetails(modal.montage);
        if (modal?.generate) {
          const job = modal.generate, { api, ratio, resolution, duration } = job.choice;
          const changed = !catalog?.models.some(m => m.id === api.id && m.version === api.version);
          return overlay('用视频 API 生成一条视频', E('div', { className:'vg-bill' },
            E('div', null, E('img', { src: job.ref.url, alt:'即将发送的首帧' }), E('div', null,
              E('strong', null, api.name), small(api.model), small(api.baseUrl))),
            E('b',null,ratio + '　' + (resolution === '4k' ? '4K' : resolution) + '　' + duration + ' 秒'),
            api.capabilitySource === 'fallback' && small('当前使用通用档位，请先核对服务商支持的分辨率和时长。'),
            E('p',{className:'vg-scroll'}, job.prompt),
            small(changed ? '模型设置已变更，请取消后重新选择' : '将向该服务发送一张首帧和以上提示词，可能产生费用。首帧按画幅居中裁切。')),
            E(React.Fragment, null, btn(null, '取消生成', close, '取消'),
            btn('spark','确认调用视频 API', () => modelVideo(job), '确认生成', {className:'vg-primary',disabled:frozen || changed})));
        }
        if (modal?.motionFor) return overlay('运动提示词',
          E('textarea', {autoFocus:true,'aria-label':'补充运动提示词', value:modal.text, maxLength:4000, placeholder:'描述镜头或主体怎么动，例如保持机位固定，水面泛起细小涟漪…',
            onChange:e => setModal({...modal,text:e.target.value})}),
          btn('plus','连接运动提示词', () => addMotion(modal.motionFor,modal.text.trim()), '连接到视频', {className:'vg-primary',disabled:!modal.text.trim() || frozen}));
        if (picker) return overlay('选择画布图片', E('div', { className: 'vg-grid' },
          sources.length ? sources.map(s => E('button', { key: s.id, 'aria-pressed': picker.ids.includes(s.id), onClick: () => {
            setPicker({ ...picker, ids: picker.ids.includes(s.id) ? picker.ids.filter(id => id !== s.id) : [...picker.ids, s.id].slice(0, 30) });
          } }, E('img', { src: s.url, alt: '' }), E('span', null, s.name))) : small('还没有图片，可从本地导入')),
          E(React.Fragment, null, btn('import', '上传本地图片', () => browse(picker.target), '导入图片'),
            btn('plus', '确认使用参考图', () => useImages(picker.target, picker.ids), '使用 ' + picker.ids.length + ' 张', { disabled: !picker.ids.length, className: 'vg-primary' })));
        if (modal?.image) return overlay(modal.image.name, E('img', { className: 'vg-large', src: modal.image.url, alt: modal.image.name }),
          btn('chat', '附加到对话', () => {
            window.dispatchEvent(new CustomEvent('dsh-canvas:attach-selection', { detail: { images: [{ name: modal.image.name, dataURL: modal.image.url }] } })); close();
          }, '加入聊天'));
        if (modal?.brief) return overlay('整体提示词', E('textarea', { value: node(modal.brief.id)?.content || '', maxLength: 4000,
          'aria-label': '整体视觉提示词', onChange: e => change(modal.brief.id, { content: e.target.value }, false) }),
          btn('plus', '提取为提示词节点', () => add('prompt', null, { content: node(modal.brief.id).content }), '提取为提示词节点'));
        if (!modal?.owner) return;
        const i = modal.index, n = node(modal.owner.id), s = shots[i];
        if (!n || (!s && typeof n.drafts?.[i] !== 'string')) return;
        const prompt = s?.prompt ?? n.drafts[i];
        const revise = (patch, remember = true) => {
          if (s) commit(graph, { shots: shots.map((v, j) => j === i ? { ...v, ...patch } : v) }, remember);
          else change(n.id, { drafts: n.drafts.map((v, j) => i === j ? patch.prompt : v) }, remember);
        };
        const reorder = offset => {
          const next = shots.slice(); next.splice(i, 1); next.splice(i + offset, 0, s);
          commit(graph, { shots: next }); setModal({ ...modal, index: i + offset });
        };
        return overlay('镜头 ' + String(i + 1).padStart(2, '0'),
          E(React.Fragment, null,
            s && E('div', { className: 'vg-editshot' }, source(s.elementId) && E('img', { src: source(s.elementId).url, alt: '' }),
              E('select', { value: s.elementId, 'aria-label': '画面素材', onChange: e => revise({ elementId: e.target.value }) },
                sources.map(v => E('option', { key: v.id, value: v.id }, v.name))),
              E('select', { value: s.motion, 'aria-label': '运镜', onChange: e => revise({ motion: e.target.value }) },
                Object.entries(motionNames).map(([v, label]) => E('option', { key: v, value: v }, label))),
              E('select', { value: s.duration, 'aria-label': '时长', onChange: e => revise({ duration: +e.target.value }) },
                [...new Set([s.duration, ...Array.from({ length: 30 }, (_, k) => (k + 1) / 2)])].sort((a, b) => a - b)
                  .map(v => E('option', { key: v, value: v }, v + ' 秒')))),
            E('textarea', { maxLength: 2000, value: prompt, 'aria-label': '镜头提示词', onChange: e => revise({ prompt: e.target.value }, false) })),
          E(React.Fragment, null, s && btn('left', '镜头前移', () => reorder(-1), null, { disabled: !i }),
            s && btn('right', '镜头后移', () => reorder(1), null, { disabled: i === shots.length - 1 }),
            btn('trash', '移除该镜头', () => { if (s) commit(graph, { shots: shots.filter((v, j) => i !== j) }); else change(n.id, { drafts: n.drafts.filter((v, j) => i !== j) }); close(); }),
            btn('graph', '拆出镜头提示词', () => add('shot', n, { content: prompt, shotId: s?.id }), '拆出节点'),
            btn('spark', '用此镜头提示词创建生图节点', () => openShotBranch(n, s, prompt), '连接生图', { className: 'vg-primary' })));
      };
      const popup = () => {
        if (!menu) return null;
        const n = menu.manage || menu.from;
        const labels = { image: '参考图片', prompt: '提示词', edit: '生成图片', video: '导入视频', storyboard: '智能分镜', output: '生成视频', shot: '拆出提示词' };
        const kinds = n ? graphTargets[n.type] : ['image','video','prompt','edit','storyboard','output'];
        return E('div', { className: 'vg-pop vg-scroll', style: { left: menu.x, top: menu.y } },
          small(menu.manage ? '节点操作' : n ? '连接到' : '添加节点'),
          menu.manage ? E(React.Fragment, null,
            btn('zoom', '聚焦此节点', () => { close(); fit([n], 1.25); }, '放大查看'),
            btn('graph', '断开关联线', () => { commit({ nodes, edges: graph.edges.filter(e => e.from !== n.id && e.to !== n.id) }); close(); }, '断开连线'),
            playable(n) ? trashButton(n,'删除或移除…') : btn('trash', '移除节点', () => remove(n.id), '移除节点'))
            : kinds.map(type => btn(graphTypes[type][1], labels[type], () => {
              if (type === 'image' && n && ['video','output'].includes(n.type)) return capture(n, false);
              if (type === 'image' && !n) return openPicker(null);
              if (type === 'image' && n?.type === 'edit') return gen(n);
              if (type === 'video') return browse(null, true);
              if (type === 'shot') return add('shot', n, { content: n.content || shots[0]?.prompt || '' }, menu.point);
              add(type, n, {}, menu.point);
            }, type === 'image' && n ? n.type === 'edit' ? '用 Codex 生成图片' : '提取当前帧' : labels[type], { key: type })));
      };
      const locate = target => {
        if (wall) surface.current.querySelectorAll('video').forEach(v=>v.pause());
        close(); setWall(false); setFocus(target?.id || '');
        if (target) fit([target], 1.18); else fit();
        surface.current.focus({ preventScroll: true });
      };
      const starter = key => {
        if (frozen || graph.nodes.length) return;
        const choices = picked.length ? picked : sources.filter(v => !/\.(psd|ai)$/i.test(v.name));
        const ids = choices.slice(0, key === 'board' ? 6 : 1).map(v => v.id);
        const next = graphStarter(key, ['image','video'].includes(key) && !picked.length ? [] : ids);
        for (const n of next.nodes) if (n.type === 'output') Object.assign(n, defaultVideo());
        close(); commit(next);
        const target = next.nodes.find(v => v.type === (key === 'board' ? 'prompt' : key === 'image' ? 'edit' : '')) || graphReadingTarget(next.nodes);
        setFocus(target.id);
        fit(surface.current.clientWidth < 590 ? [target] : next.nodes, 1.08);
        if (key === 'board' && choices.length > 6) setMessage('已使用前 6 张参考图，点「换图」可以重新选图');
        if (key === 'capture') browse(target, true);
        if (key === 'board' || key === 'image') requestAnimationFrame(() => {
          surface.current?.querySelector('.vg-active textarea')?.focus({ preventScroll: true });
        });
      };
      const intro = () => E('div', { className: 'vg-intro vg-scroll' },
        E('div', null,
          E('strong', null, picked.length ? '想用选中的图片做什么？' : '选择视频制作方式'),
          E('p', null, picked.length ? '已选 ' + picked.length + ' 张图片，点下方操作开始' : '选择一种操作，画布会帮你连好步骤。也可以直接拖入图片或视频。'),
          E('div', { className: 'vg-starts' }, [
            ['video','film','图片转视频',picked.length>1 ? '使用第一张选图' : '本地或 AI 生成'],
            ['board','stack','智能分镜','把创意拆成镜头'],
            ['capture','assets','视频取帧','截取画面再改图'],
            ['image','spark',picked.length ? '图生图' : '生成图片',picked.length ? '用选中的图改图' : '用提示词出图']
          ].map(([key,icon,name,note]) => E('button', { key, 'data-start': key, disabled: frozen,
            onClick: () => starter(key) }, E('i', null, benchIcon(icon, 23)), E('b', null, name), small(note)))),
          E('div', { className: 'vg-begin' },
            btn('import', '导入本地文件', () => browse(null), '本地导入', { disabled: frozen }),
            sources.length > 0 && btn('assets','使用画布素材', () => openPicker(null), '画布素材 · ' + sources.length, { disabled: frozen }))));
      const layoutNodes = () => {
        if (frozen || !nodes.length) return;
        const arranged = graphStackLayout(graph,stacks);
        close(); setFocus(''); commit(arranged);
        setView(frame(graphStackView(arranged,videoVersionIndex(arranged,shots,outName),pins,null,stacks.slots).nodes));
      };
      const openPane = key => {
        close(); setWall(false); setQuery('');
        setPane(pane === key ? '' : key);
      };
      const baseLabel = n => ((n.type === 'video' || n.type === 'output') && n.label)
        || (n.type === 'image' && n.shotId ? '分镜首帧' : n.type === 'prompt' && graph.edges.some(e => e.from === n.id && node(e.to)?.type === 'output') ? '运动提示词' : '')
        || (n.sourceKey === 'branch' ? '单图视频'
        : n.type === 'edit' && inputs(n).some(v => v.type === 'image') ? '图生图' : graphTypes[n.type][0]);
      const fileFor = n => media(n.type === 'output' && !n.mediaId && inputs(n).some(v => v.type === 'storyboard') ? { output: outName } : n);
      const playable = n => n && ['video', 'output'].includes(n.type) && !!fileFor(n);
      // Unrelated imports can share a filename without being versions.
      const clipLabels = React.useMemo(() => {
        const labels = new Map(versions.items), names = new Map();
        graph.nodes.forEach((n, i) => {
          if (labels.has(n.id) || !playable(n)) return;
          const name = baseLabel(n);
          names.set(name,(names.get(name) || 0)+1);
          const parents = inputs(n);
          const elementId = parents.find(v=>v.type==='image')?.elementId ||
            (parents.some(v=>v.type==='storyboard') && shots[0]?.elementId);
          labels.set(n.id,{name,elementId,index:i});
        });
        for (const item of labels.values()) {
          if (!item.family && names.get(item.name)>1) item.name='节点 '+(item.index+1)+' · '+item.name;
        }
        return labels;
      }, [versions]);
      const labelFor = n => clipLabels.get(n.id)?.name || baseLabel(n);
      // Explicit picks survive panning, playback, and switching views. With no
      // explicit picks a normal click still targets one clip for quick editing.
      const ordered = order.filter(id => playable(node(id)));
      const clipIds = order.length ? ordered : playable(node(focus)) ? [focus] : [];
      const clipId = clipIds.length === 1 ? clipIds[0] : '';
      const selectedClip = node(clipId);
      const handledTransfer = React.useRef(null);
      const [restore,setRestore] = React.useState(null);
      // Wait for React to commit the historical take before resolving the
      // player ref. A single animation frame can still see the newest take.
      React.useEffect(()=>{
        if (!restore) return;
        if (focus!==restore.id || wall) { setRestore(null);setMessage('');return; }
        const player = videos.current.get(restore.id);
        if (!player || graphFrameFile(node(restore.id),outName)!==restore.file) {
          setRestore(null);setMessage('未找到原片，请重新选择版本');return;
        }
        const ctrl = new AbortController();
        const report = text => {
          if (ctrl.signal.aborted || videos.current.get(restore.id)!==player) return;
          setRestore(null);setMessage(text);
        };
        graphRestorePosition(player,restore.time,ctrl.signal).then(
          ()=>report('已定位到 ' + labelFor(node(restore.id)) + ' · ' + restore.time + ' 秒'),
          ()=>report('已回到对应版本，播放时间未对齐，请拖动进度条'));
        return ()=>ctrl.abort();
      },[restore,focus,wall]);
      React.useEffect(() => {
        if (!transfer || transfer === handledTransfer.current || !board) return;
        handledTransfer.current = transfer;
        consumeTransfer(null);
        if (state.error || frozen || current().activity) return setMessage('视频画布正在更新或保存失败，请稍后重新传送');
        setOrder([]);
        if (transfer.frame) {
          const frame = transfer.frame, target = node(frame.id);
          if (!playable(target) || graphFrameFile(target,outName) !== frame.file)
            return setMessage('原视频版本已移除或替换，图文中的帧仍然保留');
          locate(target);
          setMessage('正在定位原片…');
          setRestore({...frame,time:Math.max(0,Number(frame.time)||0)});
          return;
        }
        const ids = [...new Set(transfer.ids)];
        if (!ids.length || ids.length > 30 || ids.some(id => !source(id))) return setMessage('图片选区已变化，请返回图文重新选图');
        const found = graphTransferTarget(graph,ids);
        if (found) {
          locate(found);
          setMessage('已定位到已有的参考图 · ' + ids.length + ' 张');
        } else if (nodes.length >= 200) {
          setMessage('视频画布已满，请先整理节点');
        } else {
          add('image',null,graphImages(ids));
          setMessage('已添加 ' + ids.length + ' 张参考图，可连接到生图或视频节点');
        }
      }, [transfer, board]);
      const targets = !wall && node(focus)?.type === 'image' ? [node(focus)] : clipIds.map(node);
      const importCaptured = (n,item,time,signal) => {
        const frame = {id:n.id,file:graphFrameFile(n,outName),time,
          origin:graphFrameOrigin(graph,n.id,time,montageInfo,shots)};
        const name = labelFor(n).replace(/[\\/:*?"<>|]/g,'-').slice(0,72) + ' · ' + time + 's.png';
        return importFrame({...item,name,frame},signal);
      };
      const sendToImage = items => {
        if (restore) return setMessage('请等待原片定位完成后再传送');
        if (!items.length) return setMessage('请先点选参考图或视频节点，视频将按暂停位置传送当前帧');
        // Freeze playback before waiting for the save queue, including when
        // the active player is a take in the gallery rather than the canvas.
        const media = items.map(n => {
          if (!playable(n)) return null;
          const player = wall && Array.from(surface.current.querySelectorAll('video[data-gallery-id]'))
            .find(el => el.dataset.galleryId === n.id) || videos.current.get(n.id);
          player?.pause();
          return player;
        });
        if (items.some((n,i) => playable(n) ? !media[i]?.videoWidth :
          !graphImageIds(n).length || graphImageIds(n).some(id => !source(id))))
          return setMessage('请先定位到对应的版本，等画面加载完成再传送');
        return task('正在传送到图文画布', async (signal,check) => {
          const ids = [];
          let frames = 0;
          for (const [i,n] of items.entries()) {
            check();
            const v = media[i];
            if (!v) { ids.push(...graphImageIds(n)); continue; }
            const [item] = await graphCapture(v,[v.currentTime]);
            check();
            const time = Number(v.currentTime.toFixed(3));
            ids.push(await importCaptured(n,item,time,signal));
            frames++;
          }
          check();
          await back({ids:[...new Set(ids)],note:frames ? '已定位 ' + frames + ' 张视频帧，点左侧「对比」查看' : '已定位到图文中的原图'});
        });
      };
      const transferButton = n => btn('transfer','传送到图文 · ' + labelFor(n),e => {
        e.stopPropagation(); sendToImage([n]);
      },null,{disabled:frozen,onPointerDown:e=>e.stopPropagation(),
        title:playable(n)?'把当前视频帧送到图文对比':'在图文画布定位原图'});
      const [voiceDraft, setVoiceDraft] = React.useState(null);
      const voiceKey = JSON.stringify([state.revision, ...clipIds]);
      const selectedSpeech = voiceDraft?.key===voiceKey ? voiceDraft.choice : undefined;
      const bindSpeech = choice => setVoiceDraft({key:voiceKey,choice});
      const [binding, retrySelection] = useGraphVideoSelection(context, state, clipIds, selectedSpeech);
      const openVoice = target => {
        close(); setMessage(''); setWall(false);
        if (target) { setOrder([]); setFocus(target.id); }
        setPane(!target && pane==='voice'?'':'voice');
      };
      React.useEffect(() => {
        if (ordered.length !== order.length) {
          setOrder(ordered);
          if (!ordered.length) setFocus('');
        }
      }, [order, board, state.output]);
      const clearOrder = () => { setOrder([]); setFocus(''); setMessage(''); };
      const revealPick = id => requestAnimationFrame(() => {
        const rail = sequence.current;
        const item = rail && Array.from(rail.children).find(el => el.dataset.clip === id);
        if (item) item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      const toggleClip = n => {
        if (frozen || !playable(n)) return;
        const removing = clipIds.includes(n.id);
        if (!removing && clipIds.length >= 12) return setMessage('一次最多选择 12 段，请先移除一段');
        const next = removing ? clipIds.filter(id => id !== n.id) : [...clipIds, n.id];
        if (!removing) revealTake(n.id);
        setOrder(next); setFocus(''); setMessage(''); setMenu(null);
        if (!removing) revealPick(n.id);
      };
      const shiftClip = (index, offset) => {
        const next = clipIds.slice();
        const [id] = next.splice(index, 1);
        next.splice(index + offset, 0, id); setOrder(next); revealPick(id);
      };
      const modified = e => e.metaKey || e.ctrlKey || e.shiftKey;
      const pickEvents = n => playable(n) ? {
        onPointerDownCapture: e => {
          if (e.button !== 0 || !modified(e) || e.target.closest('.vg-pick,.vg-version-badge,.vg-takes')) return;
          e.preventDefault(); e.stopPropagation();
          toggleClip(n);
        },
        onClickCapture: e => {
          if (modified(e) && !e.target.closest('.vg-pick,.vg-version-badge,.vg-takes')) { e.preventDefault(); e.stopPropagation(); }
        },
        onContextMenuCapture: e => { if (e.ctrlKey) { e.preventDefault(); e.stopPropagation(); } }
      } : {};
      const pickButton = n => {
        const index = clipIds.indexOf(n.id);
        const label = (index < 0 ? '加入剪辑' : '移出剪辑') + ' · ' + labelFor(n);
        return btn(index < 0 ? 'plus' : null, label + ' · ' + n.id, () => toggleClip(n), index < 0 ? null : !ordered.length ? '✓' : String(index + 1), {
          className: 'vg-pick', disabled: frozen, 'aria-pressed': index >= 0,
          title: label + '（⌘ / Ctrl / Shift + 点击视频）'
        });
      };
      // The dock lives in a separate DSH slot. Hand it the requested IDs, then
      // focus only once that exact selection is present in its own composer.
      const [editRequest, requestEdit] = React.useState(null);
      const selectionKey = JSON.stringify([context.sessionId,context.project,...clipIds]);
      const askAgent = n => {
        if (!context.sessionId) return setMessage('请先打开对话，再选择视频使用 AI 后期');
        setMessage('');
        if (n) { setOrder([]); setFocus(n.id); }
        if ((!n || clipId === n.id) && (binding === 'expired' || binding === 'failed')) retrySelection();
        requestEdit({key:n ? JSON.stringify([context.sessionId,context.project,n.id]) : selectionKey});
      };
      const selectionAction = label => state.pending ? '等待保存' : !context.sessionId ? '请先打开对话' :
        binding === 'failed' ? '同步失败，重试' : binding === 'expired' ? '选区过期，重新绑定' : binding === 'ready' ? label : '同步选区中…';
      const target = graphChatTarget(clipIds, clipLabels);
      const syncStatus = state.conflict || state.error ? '选区未同步' : selectionAction('');
      const canRetry = !state.pending && !state.conflict && !state.error && !!context.sessionId &&
        (binding === 'failed' || binding === 'expired');
      const take = versions.items.get(clipId);
      const voice = selectedSpeech ? voiceName(selectedSpeech.voice).split(' · ')[0]+' '+selectedSpeech.speed+'×' : '';
      const kind = clipIds.length > 1 ? 'sequence' : selectedClip?.sourceKey === 'montage' ? 'montage' : 'clip';
      const dockActions = React.useRef(null);
      React.useLayoutEffect(() => {
        dockActions.current = {
          clear: clearOrder, voice: () => openVoice(), versions: () => openVersion(selectedClip),
          ready: () => requestEdit(null),
          unavailable: () => { requestEdit(null); setMessage('未找到当前对话，请先打开聊天框，再点「AI 后期」'); }
        };
        return () => { dockActions.current = null; };
      });
      React.useLayoutEffect(() => {
        if (editRequest && editRequest.key !== selectionKey) requestEdit(null);
        setVideoTarget(target ? {
          ...target, key:selectionKey, kind, voice, frozen, hasVersions:take?.total > 1,
          syncStatus, retry: canRetry ? retrySelection : null,
          request:editRequest?.key === selectionKey ? editRequest : null,
          act:name => dockActions.current?.[name]?.()
        } : null);
      }, [setVideoTarget, selectionKey, kind, voice, frozen, take?.total, target?.label, target?.version, target?.title,
        syncStatus, canRetry, retrySelection, editRequest]);
      React.useLayoutEffect(() => () => setVideoTarget(null), [setVideoTarget]);
      const sequenceBar = () => E('section', { className: 'vg-tools vg-sequence', 'aria-label': '剪辑顺序' },
        E('strong', { 'aria-live': 'polite' }, '已选 ' + ordered.length + ' 段'),
        E('div', { className:'vg-order-list vg-scroll', ref: sequence }, ordered.map((id, index) => {
          const n = node(id), name = labelFor(n), title = '第 ' + (index + 1) + ' 段 · ' + name;
          const thumbnail = source(clipLabels.get(id)?.elementId)?.url;
          return E('div', { key: id, 'data-clip': id, className:'vg-order-item' },
            E('button', { type:'button', title:'定位到画布 · ' + name, 'aria-label':'定位' + title, onClick: () => locate(n) },
              E('b', null, index + 1), thumbnail && E('img', { src:thumbnail, alt:'', draggable:false }), E('span', null, name)),
            btn('left', '前移' + title, () => shiftClip(index, -1), null, { disabled: index === 0 }),
            btn('right', '后移' + title, () => shiftClip(index, 1), null, { disabled: index === ordered.length - 1 }),
            btn('close', '移除' + title, () => toggleClip(n)));
        })),
        btn(null, '清空剪辑选区', clearOrder, '清空'),
        btn('chat', '让 Agent 剪片', () => askAgent(), selectionAction('让 Agent 剪片'),
          { className: 'vg-primary', disabled: !context.sessionId || state.pending || binding === 'pending' }));
      const enterWall = next => {
        surface.current.querySelectorAll('video').forEach(el => el.pause());
        close(); setWall(next); setFilter('all');
      };
      const openVersion = target => {
        const best = target || (versions.items.has(clipId) && node(clipId)) ||
          (versions.items.has(focus) && node(focus)) ||
          [...versions.groups.values()].sort((a,b)=>b.at(-1).index-a.at(-1).index)[0]?.at(-1).node;
        if (!best) return;
        if (ordered.length === 1) setOrder([]);
        enterWall('versions'); setMessage(''); setFocus(best.id);
      };
      // Share the exact operations used by the node cards. Read live refs only
      // after React has mounted the requested take and bound the selection.
      React.useLayoutEffect(()=>{
        if (!controlRef) return;
        controlRef.current={
          nodes,node,shots,playable,clipIds,targets:targets.map(n=>n.id),versions,labelFor,wall,pane,binding,
          loaded:!!board,pending:state.pending,revision:state.revision,error:state.error,
          blocked:frozen || !!(drag.current || modal || restore || picker || wire),
          player:id=>videos.current.get(id),file:id=>graphFrameFile(node(id),outName),
          flush:async refresh=>{
            const store=service.current;
            await store.flush();
            if (refresh) await store.load();
            const result=store.current();
            if (result.pending || result.error || result.activity) throw new Error(result.error || '视频画布正在更新');
            return result.revision;
          },
          select:ids=>{
            ids.forEach(revealTake);
            setOrder(ids.length>1 ? ids.slice() : []);
            locate(node(ids[0]));
            if (ids.length>1) fit(ids.map(node),1.05);
            if (binding==='expired' || binding==='failed') retrySelection();
          },
          canvas:()=>{close();setWall(false);},
          fit:()=>{close();setWall(false);fit();},
          layout:()=>{setWall(false);layoutNodes();},
          show:op=>{
            if (op==='versions') openVersion();
            else if (op==='works') enterWall(true);
            else {close();setWall(false);setPane('voice');}
          },
          addImages:ids=>{
            if (ids.some(id=>!source(id))) throw new Error('图文素材未同步到视频画布');
            setOrder([]);
            const found=graphTransferTarget(graph,ids);
            if (found) {locate(found);return found.id;}
            if (nodes.length>=200) throw new Error('节点已满，请先整理画布');
            return add('image',null,graphImages(ids))?.id;
          },
          importCaptured
        };
        return ()=>{controlRef.current=null;};
      });
      const returnToCanvas = target => {
        setMessage(''); locate(target);
      };
      const versionBadge = (t,card=false) => t && E('button',{type:'button',className:'vg-version-badge',
        'data-series':t.kind,'data-latest':t.latest,'aria-label':'查看版本 · '+t.name+(t.latest?' · 最新':''),
        title:t.name+' · '+t.change+' · 点击查看同组版本',onPointerDown:e=>e.stopPropagation(),
        onClick:e=>{e.stopPropagation();openVersion(t.node);}},
        card && t.total>1 ? E(React.Fragment,null,benchIcon('stack',13),t.total+' 版') :
          E(React.Fragment,null,E('b',null,'V'+t.number),t.latest && t.total>1 && E('span',null,'最新'),benchIcon('down',11)));
      const zoomTools = () => E('nav', { className:'vg-tools vg-zoom','aria-label':'画布视图' },
        btn('undo', '撤销上次节点操作', undo, null, { disabled: !history.length || frozen }),
        btn('redo', '重做节点操作', redo, null, { disabled: !future.length || frozen }),
        E('i'), btn('layout', '整理节点', layoutNodes, null, { disabled: frozen || !nodes.length }),
        btn(hideLines ? 'disconnect' : 'graph', hideLines ? '显示节点连线' : '隐藏节点连线', toggleLines, null, { 'aria-pressed': hideLines }),
        E('i'),btn('minus', '缩小节点', () => zoom(.83)), btn(null, '恢复原始大小', () => zoom(1 / view.z), Math.round(view.z * 100) + '%'),
        btn('plus', '放大节点', () => zoom(1.2)), btn('fit', '查看所有节点', () => locate()));
      // Keep a single instance of each control. When space is tight, move
      // secondary tools to a labelled drawer instead of clipping the rail.
      const extraTools=[];
      const fold = (button, minimum=560) => {
        if (railHeight>=minimum) return button;
        extraTools.push(React.cloneElement(button,{key:button.props['aria-label'],
          onClick:e=>{setPane('');button.props.onClick(e);}}));
        return null;
      };
      const rail = E('nav', { className: 'vg-rail vg-scroll', 'aria-label': '节点工具' },
        btn('plus', '添加节点', () => openPane('add'), '添加', { className: 'vg-create', 'aria-expanded': pane === 'add', disabled: frozen }),
        btn('assets', '从图文画布选择素材', () => openPicker(null), '素材', { disabled: frozen }),
        fold(btn('stack', '节点列表', () => openPane('list'), '节点', { 'aria-expanded': pane === 'list', disabled: !board }),360),
        btn('import', '导入图片或视频', () => browse(null), '导入', { disabled: frozen }),
        fold(btn('transfer','传送到图文画布',()=>sendToImage(targets),'送图文',{
          disabled:frozen,className:targets.length?'is-linked':'',title:targets[0]?.type==='image'?'定位到图文中的原图':clipIds.length?'把所选视频的当前帧传送到图文':'选中参考图或视频后传送到图文'}),410),
        picked.length > 0 && fold(btn('board', '使用图文选区', () => {
          const ids = selected.filter(id=>source(id));
          if (ids.length>30) return setMessage('一次最多使用 30 张，请先调整图文选区');
          const found = graphTransferTarget(graph,ids);
          if (found) locate(found); else useImages(null,ids);
        }, '选区 ' + picked.length, { disabled: frozen }),465),
        E('i', null),
        btn('mic', '配音与试听', () => openVoice(), '配音', {disabled:frozen,'aria-expanded':pane==='voice'}),
        fold(btn('trash', '视频回收站', openBin, '回收站', { disabled: frozen })),
        fold(btn('keys', '画布快捷键', () => openPane('help'), '快捷键', { 'aria-expanded': pane === 'help' })),
        btn('settings', '模型设置', configureVideo, '模型', { disabled: !!busy, title:'图像、视频与音频 API 设置' }),
        fold(btn(dim ? 'day' : 'night', dim ? '切换为浅色画布' : '切换为深色画布', toggleDim, dim ? '浅色' : '深色')),
        railHeight<560 && btn('more','更多视频工具',()=>openPane('tools'),'更多',{'aria-expanded':pane==='tools'}));
      const drawer = () => {
        if (!pane) return;
        if (pane==='tools') return E('aside',{className:'vg-drawer vg-scroll vg-other','aria-label':'更多视频工具'},
          E('header',null,E('strong',null,'更多视频工具'),btn('close','关闭侧栏',close)),
          railHeight<400 && zoomTools(),extraTools);
        if (pane==='voice') {
          const prior = selectedClip && montageInfo(selectedClip);
          const lines = Array.isArray(prior?.narration) ? prior.narration.filter(v=>typeof v==='string').slice(0,12) : [];
          return E(VoicePanel,{key:voiceKey, selected:clipIds.length, speech:selectedSpeech, lines,
            prior:prior?.speech || (prior?.voice && !IS_WINDOWS_UI ? {id:'local',version:'local',voice:'Tingting',speed:1} : null),
            title:selectedClip ? labelFor(selectedClip) : clipIds.length ? '已选 '+clipIds.length+' 段视频' : '',
            change:bindSpeech,close:()=>setPane(''),binding,retry:retrySelection,canAsk:!!context.sessionId && !frozen && !state.pending,
            confirm:choice=>{ bindSpeech(choice); setPane(''); askAgent(); }});
        }
        const adding = pane === 'add', listing = pane === 'list';
        const title = adding ? '添加节点' : listing ? '节点列表' : '画布快捷键';
        const specs = [
          ['prompt','提示词','描述创意，连接图片或分镜'],
          ['image','参考图','从图文画布选图或上传'],
          ['edit','生成图片','写提示词，连入参考图可改图'],
          ['video','视频素材','导入视频并提取画面'],
          ['storyboard','智能分镜','生成镜头、时长和提示词'],
          ['output','生成视频','连接分镜或图片，导出短片']
        ];
        const list = listing ? nodes.map((v, i) => {
          const sourceImage = source(v.elementId);
          const t = versions.items.get(v.id);
          const info = t ? (t.latest ? '最新 · ' : '') + t.change : sourceImage?.name || (v.type === 'storyboard' ? shots.length + ' 镜 · ' + total + ' 秒'
            : ['video', 'output'].includes(v.type) ? fileFor(v) ? '可播放' : '等待生成' : textOf(v) || '');
          return { v, i, name: labelFor(v), info, sourceImage };
        }).filter(a => (a.name + ' ' + a.info + ' ' + (a.i + 1)).toLowerCase().includes(query.trim().toLowerCase())) : [];
        return E('aside', { className: 'vg-drawer vg-scroll', 'aria-label': title },
          E('header', null, E('strong', null, title), listing && small(nodes.length + ' 个'), btn('close','关闭侧栏',close)),
          adding ? specs.map(([type,name,note]) => {
            const existing = ['storyboard','output'].includes(type) && nodes.find(n => n.type === type && n.sourceKey !== 'branch');
            return E('button',{ key:type,disabled:frozen,'data-kind':type,onClick:() => {
              if (existing) return locate(existing);
              if (type === 'image') return openPicker(null);
              if (type === 'video') return browse(null,true);
              add(type);
            } }, benchIcon(graphTypes[type][1],19), E('div', null, E('b',null,name), small(existing ? '定位到已有节点' : note)), benchIcon('right',14));
          }) : listing ? E(React.Fragment,null,
            E('label',null,benchIcon('search',15),E('input',{ type:'search','aria-label':'搜索节点',placeholder:'搜索名称、图片或提示词',value:query,
              onChange:e => setQuery(e.target.value) })),
            list.length ? list.map(({v,i,name,info,sourceImage}) => E('button', { key:v.id, 'data-kind':v.type, 'aria-pressed':focus === v.id, onClick:() => locate(v) },
              sourceImage ? E('img',{src:sourceImage.url,alt:''}) : benchIcon(graphTypes[v.type][1],18),
              E('div', null,E('b',null,name),info && small(info)), small(String(i+1).padStart(2,'0'))))
              : small(nodes.length ? '没有匹配的节点' : '添加节点后，可在这里快速定位'))
            : [['添加节点','双击空白'],['连接下一步','拖动节点右侧 +'],['移动画布','拖动空白'],['缩放画布','滚轮或双指捏合'],['聚焦节点','双击节点标题'],['查看全图','0'],['隐藏或显示连线','L'],['整理节点','⌥ Shift F'],['撤销 / 重做','⌘ Z / ⌘ Shift Z'],['视频删除选项 / 移除节点','Delete / ⌫'],['多选视频','Shift + 点击'],['取消选择','Esc']].map(([name,key]) =>
              E('div',{className:'vg-kbd',key:name},name,small(IS_WINDOWS_UI ? key.replaceAll('⌘','Ctrl').replace('⌥','Alt') : key))));
      };
      const gallery = () => {
        if (!wall) return;
        if (reviewing) return E(VideoVersions,{index:versions,active:focus,order:ordered,fileFor,frozen,trashButton,
          choose:v=>{ setMessage(''); setFocus(v.id); },
          locate:returnToCanvas,ask:v=>{returnToCanvas(v);askAgent(v);},
          replace:(slot,v)=>{
            if (frozen || ordered.includes(v.id)) return;
            setOrder(ordered.map((id,i)=>i===slot?v.id:id)); returnToCanvas(v); revealPick(v.id);
          }});
        const cards = nodes.filter(n => ['video','output'].includes(n.type) && fileFor(n))
          .map(v => ({ v, clip: fileFor(v), key:v.id, name:labelFor(v) }));
        for (const item of sources) {
          const v = nodes.find(n => n.type === 'image' && (n.elementId === item.id || n.elementIds?.includes(item.id)));
          cards.push({ item, v, key:'img-'+item.id, name:item.name });
        }
        const hidden = cards.filter(c=>c.clip && versions.items.get(c.key)?.latest===false).length;
        const shown = cards.filter(c => (!latestOnly || !c.clip || versions.items.get(c.key)?.latest!==false) &&
          (filter === 'all' || (c.clip ? 'video' : 'image') === filter));
        return E('section', { className:'vg-wall vg-scroll', 'aria-label':'作品视图' },
          E('header', null,E('strong', null,'项目作品'),['all','video','image'].map((key,i) => btn(null, ['全部作品','仅看视频','仅看图片'][i],
            () => setFilter(key),['全部','视频','图片'][i]+' '+((key === 'all' ? cards.length : cards.filter(v => !!v.clip === (key === 'video')).length) - (latestOnly && key!=='image' ? hidden : 0)),{ key,'aria-pressed':filter===key })),
            !!hidden && filter!=='image' && btn('stack','只看每组最新视频',()=>setLatestOnly(v=>!v),'只看最新',{'aria-pressed':latestOnly,className:'vg-only-latest'})),
          !shown.length ? E('p', null, '这里还没有' + (filter === 'video' ? '视频' : filter === 'image' ? '图片' : '作品')) :
          E('div', null,shown.map(({v,item,clip,key,name}) => E('article',{key, ...(clip ? pickEvents(v) : {}),
            'data-picked': !!clip && clipIds.includes(v.id), 'aria-busy': !!clip && activeIds.includes(v.id) },
            clip ? E(GraphPlayer,{'data-gallery-id':v.id,src:clip,onPointerDownCapture:()=>setFocus(v.id),onFocus:()=>setFocus(v.id),preload:'metadata',controls:true,playsInline:true,'aria-label':name})
              : E('button', {className:'vg-cover', title:'放大图片', onClick:()=>setModal({image:item})},E('img',{loading:'lazy',src:item.url,alt:name})),
            clip && versionBadge(versions.items.get(key)),
            E('footer',null,clip && pickButton(v), E('span',{title:name},versions.items.get(key)?.heading || name),
              clip ? transferButton(v) : btn('transfer','传送到图文 · '+name,()=>back({ids:[item.id]}),null,{disabled:frozen}),
              clip && trashButton(v), v ? btn('fit','定位到画布 · '+name,()=>locate(v),'定位')
              : btn('plus','添加为参考图 · '+name,()=>useImages(null,[item.id]),'添加',{disabled:frozen}))))));
      };
      const activeIds = [...new Set([...(activity?.nodeIds || []), activity?.nodeId].filter(Boolean))];
      const phase = activity && [activity.step && activity.total ? activity.step + '/' + activity.total : '',
        activity.message || 'Agent 处理中', Number.isFinite(activity.percent) ? Math.round(activity.percent) + '%' : ''].filter(Boolean).join(' · ');
      const status = state.error || phase || busy || message;
      const draftFilm = activity?.preview && !node(activity.preview.id) ? activity.preview : null;
      const workingNode = draftFilm || node(manual?.nodeId || activity?.nodeId || activeIds[0]);
      const previewSources = draftFilm ? activeIds.map(node).filter(Boolean) : [];
      React.useLayoutEffect(() => {
        if (!draftFilm || !surface.current) return;
        setWall(false); setPane(''); setHideLines(false);
        fitFilm([draftFilm,...previewSources]);
      },[draftFilm?.id]);
      const previewCard = draftFilm && E('article', {className:'vg-card vg-active vg-render', 'aria-busy':true,
        'aria-label':'正在剪辑 · '+draftFilm.label.replace(/^剪辑 · /,''),style:{left:draftFilm.x,top:draftFilm.y,width:graphTypes.video[2],height:graphTypes.video[3]}},
        E('header',null,benchIcon('film',16),E('strong',null,draftFilm.label),small(activity.percent+'%')),
        E('progress',{value:activity.percent,max:100,'aria-label':'剪辑进度'}),
        E('strong',null,previewSources.length+' 段 · '+draftFilm.transition+(draftFilm.duration?' · '+draftFilm.duration+' 秒':'')),
        draftFilm.speech && small('配音 · '+voiceName(draftFilm.speech.voice)+' · '+draftFilm.speech.speed+'×'),
        E('div',{className:'vg-scroll'},previewSources.map((source,i)=>E('div',{key:source.id},
          E('b',null,String(i+1).padStart(2,'0')),E('span',null,draftFilm.narration[i] || labelFor(source))))),
        small(activity.message), E('span',{className:'vg-port vg-in'}));

      const stepButton = direction => {
        if (wall || stacks.nodes.length<2) return null;
        const target = graphStep(stacks.nodes,focus,direction);
        const name = direction>0 ? '下一个节点' : '上一个节点';
        return btn(direction>0 ? 'right' : 'left', name, ()=>locate(target), null, {
          className:'vg-step',title:name+' · '+labelFor(target)
        });
      };
      return E('section', { ref: surface, className: 'vg', 'data-dim': String(dim), 'data-wall': String(wall), tabIndex: 0, 'aria-label': '视频节点画布',
        onKeyDown: onKey, onBlur: () => { typing.current = null; }, onPointerDown: e => press(e, 'pan'), onPointerMove: move, onPointerUp: end, onPointerCancel: end,
        onContextMenu: e => { if (wall || e.target.closest('textarea,input,video,.vg-rail,.vg-drawer,.vg-overlay,.vg-tools,.vg-mode')) return;
          e.preventDefault();
          const target = node(e.target.closest('[data-vgn]')?.dataset.vgn);
          if (!target) showMenu(null, e, point(e));
          else if (!frozen) { const b = surface.current.getBoundingClientRect();
            setFocus(target.id); setMenu({manage: target, x: Math.max(6,Math.min(b.width-192,e.clientX-b.left)), y:Math.max(6,Math.min(b.height-152,e.clientY-b.top))}); } },
        onDoubleClick: e => { if (!wall && (e.target === surface.current || e.target.classList.contains('vg-intro'))) showMenu(null, e, point(e)); },
        onDragOver: e => { e.stopPropagation(); e.preventDefault(); },
        onDrop: e => { e.preventDefault(); e.stopPropagation(); if (!modal && !frozen && e.dataTransfer.files.length) {
          const target = node(e.target.closest('[data-vgn]')?.dataset.vgn);
          files(Array.from(e.dataTransfer.files), target && ['video','image'].includes(target.type) ? target : null);
        } },
        style: { backgroundSize: 22 * view.z + 'px ' + 22 * view.z + 'px', backgroundPosition: view.x + 'px ' + view.y + 'px' } },
        E('input', { type: 'file', ref: file, hidden: true, onChange: e => { if (e.target.files.length) files(Array.from(e.target.files), fileTarget.current); } }),
        board && E('div', { className: 'vg-world', style: { transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')' } },
          E('svg', { className: 'vg-lines', width: 1, height: 1 }, (!hideLines || wire) && stacks.edges.map(renderEdge), !hideLines && filmLinks.map(renderEdge),
            !hideLines && previewSources.map(n => E('path',{key:'draft-'+n.id,className:'vg-wire',d:graphCurve(graphPort(n,false),graphPort(draftFilm,true))})), wire &&
            E('path', { className: 'vg-wire', d: graphCurve(graphPort(node(wire.from), false), wire.end) })),
          stacks.nodes.map(renderNode),previewCard),
        !wall && board && !nodes.length && intro(),
        rail, drawer(), gallery(),
        E('nav', { className: 'vg-mode', 'aria-label': '切换视图' },
          stepButton(-1),
          btn('graph','节点画布', () => reviewing ? returnToCanvas(node(focus)) : enterWall(false), '画布', { 'aria-pressed': !wall }),
          btn('arrange','作品视图', () => enterWall(true), '作品', { 'aria-pressed': wall===true }),
          !!versions.items.size && btn('stack','视频版本', () => openVersion(), '版本', { 'aria-pressed': reviewing }),
          stepButton(1)),
        !wall && railHeight>=400 && zoomTools(),
        !wall && E('div', { className: 'vg-state' }, E('i', { className: state.error ? 'failed' : state.pending ? 'saving' : '' }),
          state.error ? '同步失败' : !board ? '读取分镜' : state.pending ? '保存中' : board.graph ? '节点已保存' : '节点画布'),
        !wall && graph.edges.some(e => e.id === focus) ? E('div', { className: 'vg-tools vg-tip' },
          btn('close', '断开所选连线', () => remove(focus), '断开连线', { disabled: frozen })) :
          !wall && !clipIds.length && nodes.length > 0 && E('div', { className: 'vg-guide' }, hideLines ? '已隐藏连线 · 按 L 显示' : stacks.nodes.length + ' 个节点　' + stacks.edges.length + ' 条连线' + (filmLinks.length ? '　' + filmLinks.length + ' 条合片来源' : '')),
        status && E('div', { className: 'vg-status', role: 'status' }, (busy || activity) && E('i'), E('span', null, status),
          !state.error && !activity && manual && workingNode && btn('zoom','定位当前任务节点',()=>locate(workingNode),'定位'),
          status === postNotice && node(postId) && btn('zoom', '定位后期成片', () => { setMessage(''); locate(node(postId)); }, '定位'),
          state.error ? btn('refresh', '重新同步分镜', () => state.pending && !state.conflict ? service.current.flush() : service.current.load(true),
            state.conflict ? '放弃本次修改，加载新版本' : '重试')
            : activity ? workingNode && btn('zoom', '定位当前任务节点', () => draftFilm ? fit([draftFilm],1.1) : locate(workingNode), '定位')
            : btn('close', busy ? '停止等待' : '关闭提示', () => busy ? running.current?.abort() : setMessage(''))),
        !reviewing && ordered.length > 1 && !frozen && !state.error && sequenceBar(),
        popup(), dialog());
    }
