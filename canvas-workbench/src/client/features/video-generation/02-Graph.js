    // Keep the scene graph small. Media stays in project assets, never in the board JSON.
    const graphTypes = {
      image: ['参考图', 'assets', 238, 261], prompt: ['提示词', 'editType', 238, 155],
      video: ['视频素材', 'film', 270, 296], edit: ['生成图片', 'spark', 250, 224],
      storyboard: ['智能分镜', 'stack', 310, 394], output: ['生成视频', 'film', 258, 335],
      shot: ['镜头提示词', 'editType', 244, 176]
    };
    const graphTargets = {
      image: ['edit', 'storyboard', 'output'], video: ['image'], output: ['image'],
      prompt: ['storyboard', 'edit', 'output'], edit: ['image'], storyboard: ['output', 'shot'], shot: ['edit']
    };
    // Model selection is per-output. Never serialize an endpoint, a secret
    // or a whole settings object into the storyboard.
    function graphVideoChoice(n, catalog, local, ratio, seconds) {
      const stored = n.modelId;
      const id = stored || (n.mediaId || n.output ? 'local' : catalog?.defaultModelId || 'local');
      const api = catalog?.models.find(m => m.id === id);
      const stale = id !== 'local' && (!api || (stored && api.version !== n.modelVersion));
      const shape = n.ratio || ratio;
      const duration = n.duration ?? seconds ?? 3;
      const defaults = api && !stale;
      const lengths = stale ? [] : defaults ? api.durations : Array.from({ length: local?.maxSeconds || 15 }, (_, i) => i + 1);
      if (id === 'local' && duration % 1 && duration >= .5 && duration <= lengths.length) lengths.push(duration);
      const size = local?.maxSeconds === 5 ? ({ '16:9':'512×288', '9:16':'288×512', '1:1':'384×384' })[shape] : '工作流';
      const eligible = defaults && stored && api.resolutions.includes(n.resolution);
      return { id, api, stale, lengths, resolutions: defaults ? api.resolutions : [], size, ratio: shape,
        resolution: defaults ? (eligible ? n.resolution : api.defaultResolution) : undefined,
        duration: defaults && (!stored || !lengths.includes(duration)) ? api.defaultDuration : duration };
    }
    function graphSwitchVideoModel(id, catalog, local, previous) {
      const api = catalog?.models.find(m => m.id === id);
      if (id !== 'local' && !api) return null;
      const duration = api ? api.defaultDuration : Math.min(local?.maxSeconds || 15, previous.duration || 3);
      return {modelId:id, modelVersion:api?.version, resolution:api?.defaultResolution, duration};
    }
    function graphVideoParams(choice) {
      return { modelId: choice.id, modelVersion: choice.api?.version, resolution: choice.resolution,
        ratio: choice.ratio, duration: choice.duration };
    }
    const graphId = () => 'g-' + crypto.randomUUID();
    const graphNode = (type, x, y, data = {}) => ({ id: graphId(), type, x, y, ...data });
    const graphEdge = (from, to) => ({ id: graphId(), from, to });
    function graphImages(items) {
      const ids = [...new Set(items)].slice(0, 30);
      return { elementId: ids[0], elementIds: ids };
    }
    function graphImageIds(n) {
      return n?.elementIds?.length ? n.elementIds : n?.elementId ? [n.elementId] : [];
    }
    function graphTransferTarget(graph, ids) {
      // The first image drives generation. Reuse a node only if its complete
      // ordered selection matches, never silently replace an existing input.
      return graph.nodes.find(n => {
        if (n.type !== 'image' || !ids.length) return false;
        const refs = graphImageIds(n);
        return refs.length === ids.length && refs.every((id,i) => ids[i] === id);
      });
    }
    function graphFrameFile(n, output) {
      return n?.mediaId || n?.output || (n?.type === 'output' && output) || '';
    }
    function graphFrameOrigin(graph, id, seconds, montage, shots, visited = new Set()) {
      const target = graph.nodes.find(n => n.id === id);
      if (!target || visited.has(id)) return;
      visited.add(id);
      const direct = graphAssets(graph,id)[0];
      if (direct) return direct;
      const inputs = graphInputs(graph,id);
      if (inputs.some(n => n.type === 'storyboard')) {
        for (const shot of shots) {
          if (seconds < shot.duration) return shot.elementId;
          seconds -= shot.duration;
        }
        return shots.at(-1)?.elementId;
      }
      const info = montage(target);
      if (info?.ids?.length && info.clips?.length === info.ids.length) {
        const fps = Number(info.fps) || 24;
        // At a crossfade use the more visible of the two sources. "from"
        // already accounts for all overlaps with preceding clips.
        let offset = 0;
        for (const [i, source] of info.ids.entries()) {
          const clip = info.clips[i], next = info.clips[i+1];
          if (!(clip?.frames > 0)) return;
          const start = clip.from ?? offset;
          offset = start + clip.frames;
          const boundary = next?.from == null ? offset : (offset + next.from)/2;
          if (seconds * fps < boundary || !next) {
            const position = Math.max(0,seconds*fps-start) * (clip.speed || 1) + (clip.trimFrames || 0);
            return graphFrameOrigin(graph,source,position/fps,montage,shots,visited);
          }
        }
      }
      if (inputs.length === 1) return graphFrameOrigin(graph,inputs[0].id,seconds,montage,shots,visited);
    }
    function graphSeed(board, sources, selected) {
      const available = sources.filter(s => selected.includes(s.id));
      const originals = sources.filter(s => !/\.(psd|ai)$/i.test(s.name) && !['psd','ai'].includes(s.kind));
      const ids = board.shots.length ? board.shots.map(s => s.elementId)
        : (available.length ? available : originals.length ? originals : sources).slice(0, 30).map(s => s.id);
      const image = graphNode('image', 0, 0, graphImages(ids));
      const prompt = graphNode('prompt', 0, 287);
      const plan = graphNode('storyboard', 326, 24, { count: board.shots.length || ids.length || 5 });
      const out = graphNode('output', 722, 54);
      return { nodes: [image, prompt, plan, out], edges: [
        graphEdge(image.id, plan.id), graphEdge(prompt.id, plan.id), graphEdge(plan.id, out.id)
      ] };
    }
    function graphStarter(key, ids = []) {
      const refs = graphImages(ids);
      if (key === 'board') {
        return graphSeed({ shots: [] }, refs.elementIds.map(id => ({ id })), []);
      }
      const chain = [];
      if (key === 'image') {
        if (refs.elementIds.length) chain.push(['image', refs]);
        chain.push(['edit']);
      } else if (key === 'video') {
        chain.push(['image', refs], ['output', { sourceKey: 'branch', duration: 3, motion: 'push' }]);
      } else if (key === 'capture') {
        chain.push(['video'], ['image', graphImages([])], ['edit']);
      } else {
        throw new Error('没有找到对应的节点模板');
      }
      const height = Math.max(...chain.map(([type]) => graphTypes[type][3]));
      let x = 0;
      const nodes = chain.map(([type, data]) => {
        const [, , w, h] = graphTypes[type];
        const node = graphNode(type, x, Math.round((height - h) / 2), data);
        x += w + 70;
        return node;
      });
      return { nodes, edges: nodes.slice(1).map((n, i) => graphEdge(nodes[i].id, n.id)) };
    }
    // Composition provenance is read-only. Derive it from the imported MP4
    // identifiers so replacing or deleting a take cannot rewire an old film.
    function graphFilmLinks(graph) {
      const source = new Map(), links = [];
      for (const n of graph.nodes) if (n.type === 'output' && n.mediaId && !source.has(n.mediaId)) source.set(n.mediaId, n.id);
      for (const film of graph.nodes) {
        if (film.type !== 'video' || film.sourceKey === 'post' || !film.output || !film.content || !film.id.startsWith('film-')) continue;
        const ids = film.content.split(',');
        if (ids.length < 2 || ids.length > 30) continue;
        ids.forEach((mediaId, i) => {
          const from = source.get(mediaId);
          if (from) links.push({ id: film.id + ':' + i, from, to: film.id, take: i + 1 });
        });
      }
      return links;
    }
    // A stack is a view, never a graph mutation. All media, edge IDs and
    // commands still belong to individual takes. Keep a shot near its newest
    // input branch on open, then hold the slot as takes are added or changed.
    function graphStackView(graph, versions, pins, delta, previousSlots) {
      const displayed = new Map(), anchors = new Map(), positions = new Map(), slots = new Map();
      for (const [family, group] of versions.groups) {
        const last = group.at(-1).node;
        const anchor = group.find(t=>t.node.id === previousSlots?.get(family))?.node ||
          (group[0].kind === 'shot' ? last : group[0].node);
        slots.set(family,anchor.id);
        if (group.length < 2) continue;
        const pin = pins.get(family);
        const shown = pin?.latest === last.id && group.some(t => t.node.id === pin.id) ? pin.id : last.id;
        for (const {node} of group) {
          displayed.set(node.id, shown);
          anchors.set(node.id, anchor.id);
          positions.set(node.id, anchor);
        }
      }
      const byId = new Map(), nodes = [];
      for (const n of graph.nodes) {
        const id = displayed.get(n.id) || n.id;
        const pos = delta?.id === id ? delta : positions.get(n.id);
        const card = pos ? { ...n, x: pos.x, y: pos.y } : n;
        byId.set(n.id, card);
        if (id === n.id) nodes.push(card);
      }
      const edgesFor = links => links.flatMap(e => {
        if (displayed.has(e.to) && displayed.get(e.to) !== e.to) return [];
        const via = displayed.get(e.from);
        // A visible result can still use a historical take. Draw from the
        // same port, and retain the real source for the provenance shortcut.
        if (via && via !== e.from) return via === e.to ? [] : [{ ...e, via }];
        return [e];
      });
      const edges=edgesFor(graph.edges), film=edgesFor(graphFilmLinks(graph));
      const origins = new Map();
      for (const edge of [...edges,...film]) if (edge.via) {
        if (!origins.has(edge.to)) origins.set(edge.to,[]);
        origins.get(edge.to).push(edge);
      }
      return { nodes, byId, displayed, anchors, slots, edges, film, origins };
    }
    // Finish long historical wires beside the destination. Midpoint labels
    // otherwise look like controls belonging to unrelated cards in between.
    function graphOrigin(start,end,links,edge) {
      const dx = end.x-start.x, dy = start.y-end.y;
      const x = end.x - (dx>=72 && dx<=110 ? dx/2 : 46);
      const offset = links.length>1 ? (links.indexOf(edge)-(links.length-1)/2)*27 :
        Math.max(-39,Math.min(dy/2,39));
      const y = end.y+offset;
      const path = graphCurve(start,{x:x-16,y}) + ' L'+x+','+y+
        ' C'+(x+31)+','+y+' '+(end.x-32)+','+end.y+' '+end.x+','+end.y;
      return { x,y,path };
    }
    function graphStackLayout(graph, stacks) {
      const project = e => e.via ? { ...e, from:e.via } : e;
      const layout = graphLayout({nodes:stacks.nodes, edges:stacks.edges.map(project)}, stacks.film.map(project));
      const positions = new Map(layout.nodes.map(n=>[n.id,n]));
      return { ...graph, nodes:graph.nodes.map(n=>{
        const pos = positions.get(stacks.displayed.get(n.id) || n.id);
        return { ...n, x:pos.x, y:pos.y };
      }) };
    }
    function graphStackOrder(order, from, to) {
      if (order.length < 2) return [];
      if (!order.includes(from) || order.includes(to)) return order;
      return order.map(id => id === from ? to : id);
    }
    function graphRelated(graph, id) {
      const related = new Set();
      const connections = graph.edges.concat(graphFilmLinks(graph));
      if (!graph.nodes.some(n => n.id === id)) return related;
      // Traverse each direction independently so a shared input or a merge
      // does not pull unrelated sibling branches into the highlight.
      const walk = (from, to) => {
        const pending = [id], seen = new Set();
        while (pending.length) {
          const current = pending.pop();
          if (seen.has(current)) continue;
          seen.add(current);
          related.add(current);
          for (const e of connections) if (e[from] === current) pending.push(e[to]);
        }
      };
      walk('from', 'to');
      walk('to', 'from');
      return related;
    }
    function graphLinkProblem(graph, from, to) {
      const source = graph.nodes.find(n => n.id === from);
      const target = graph.nodes.find(n => n.id === to);
      if (!source || !target || from === to) return '请连接两个不同的节点';
      if (!graphTargets[source.type]?.includes(target.type)) return '这两个节点不能直接相连';
      if (graph.edges.some(e => e.from === from && e.to === to)) return '这条连线已存在';
      if (target.type === 'output') {
        const old = graphInputs(graph, to);
        if (source.type === 'image' && old.some(n => n.type === 'storyboard')) return '当前输出已连接分镜。点图片下方的视频，单独生成一条分支';
        if (source.type === 'storyboard' && (target.sourceKey === 'branch' || old.some(n => n.type === 'image'))) return '这是单图视频分支，请连接主输出';
      }
      if (source.type === 'edit' && graph.edges.some(e => e.from === from)) return '生图节点已有结果，请从结果图继续连接';
      if (target.type === 'image' && graph.edges.some(e => e.to === to)) return '图片已有来源，请先断开原连线';
      const visit = [to], seen = new Set();
      while (visit.length) {
        const id = visit.pop();
        if (id === from) return '不能循环连接，请从输出新建分支';
        if (seen.has(id)) continue;
        seen.add(id);
        for (const edge of graph.edges) if (edge.from === id) visit.push(edge.to);
      }
      return '';
    }
    function graphInputs(graph, id) {
      return graph.edges.filter(e => e.to === id).map(e => graph.nodes.find(n => n.id === e.from)).filter(Boolean);
    }
    function graphAssets(graph, id) {
      return [...new Set(graphInputs(graph, id).filter(n => n.type === 'image')
        .flatMap(graphImageIds))];
    }
    function graphPort(node, input) {
      const [, , w, h] = graphTypes[node.type];
      return { x: node.x + (input ? 0 : w), y: node.y + Math.round(h / 2) };
    }
    function graphCurve(a, b) {
      const gap = Math.max(42, Math.min(220, Math.abs(a.x - b.x) * .5));
      return 'M' + a.x + ',' + a.y + ' C' + (a.x + gap) + ',' + a.y + ' ' + (b.x - gap) + ',' + b.y + ' ' + b.x + ',' + b.y;
    }
    // Reopening a finished project should show what the Agent just made.
    // Limit the comparison to the original and the two most recent takes.
    function graphPostGroup(graph, target) {
      const posts = graph.nodes.filter(n => n.type === 'video' && ['post','montage'].includes(n.sourceKey) && n.output);
      const result = target || posts.at(-1);
      if (!result || !posts.includes(result)) return [];
      if (result.sourceKey === 'montage') {
        const sources = graph.edges.filter(e => e.to === result.id).map(e => graph.nodes.find(n => n.id === e.from));
        return [result,...sources.filter(Boolean)];
      }
      const parentId = graph.edges.find(e => e.to === result.id)?.from;
      const parent = graph.nodes.find(n => n.id === parentId);
      if (!parent) return [result];
      const links = new Set(graph.edges.filter(e => e.from === parent.id).map(e => e.to));
      const other = posts.filter(n => n !== result && n.sourceKey === 'post' && links.has(n.id)).at(-1);
      return other ? [result,parent,other] : [result,parent];
    }
    function graphResizeView(view, dx, dy) {
      return { ...view, x:view.x + dx/2, y:view.y + dy/2 };
    }
    // On a small screen one legible step is preferable to two clipped cards.
    // Preserve explicit selections and never reorder the saved graph.
    function graphReadingTarget(nodes, focus) {
      const active = nodes.find(n=>n.id===focus);
      if (active) return active;
      if (nodes.length === 2 && nodes.some(n=>n.type==='image' && n.elementId)) {
        const out = nodes.find(n=>n.type==='output');
        if (out) return out;
      }
      return nodes.find(n=>n.type==='storyboard') || nodes[0];
    }
    function graphStep(nodes, focus, direction) {
      if (!nodes.length) return;
      const i = nodes.indexOf(graphReadingTarget(nodes, focus));
      return nodes[(i + direction + nodes.length) % nodes.length];
    }
    function graphFrame(nodes, width, height, max = 1.12, compactTools = false) {
      if (!nodes.length || !width || !height) return { x: 50, y: 80, z: 1 };
      const left = Math.min(...nodes.map(n => n.x)), top = Math.min(...nodes.map(n => n.y));
      const right = Math.max(...nodes.map(n => n.x + graphTypes[n.type][2]));
      const bottom = Math.max(...nodes.map(n => n.y + graphTypes[n.type][3]));
      const gutter = nodes.length === 1 && width < 410 ? 34 : 54;
      const z = Math.max(.15, Math.min(max, (width - gutter) / (right - left), (height - (compactTools?54:124)) / (bottom - top)));
      return { z, x: (width - (left + right) * z) / 2, y: (height + (compactTools?38:6) - (top + bottom) * z) / 2 };
    }
    function graphLayout(graph, film = graphFilmLinks(graph)) {
      const columns = new Map();
      const layout = { ...graph, edges: graph.edges.concat(film) };
      function depth(n) {
        if (columns.has(n.id)) return columns.get(n.id);
        columns.set(n.id, 0);
        const d = Math.max(0, ...graphInputs(layout, n.id).map(v => depth(v) + 1));
        columns.set(n.id, d);
        return d;
      }
      const groups = [];
      for (const n of graph.nodes) (groups[depth(n)] ||= []).push(n);
      const nodes = [];
      let x = 0;
      for (const group of groups) {
        const w = Math.max(...group.map(n => graphTypes[n.type][2]));
        let y = -(group.reduce((a, n) => a + graphTypes[n.type][3], 0) + (group.length - 1) * 30) / 2;
        for (const n of group) {
          nodes.push({ ...n, x: x + (w - graphTypes[n.type][2]) / 2, y });
          y += graphTypes[n.type][3] + 30;
        }
        x += w + 92;
      }
      return { nodes, edges: graph.edges };
    }
    async function graphRaster(url, limit, preview = false) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(scale * img.naturalWidth));
      c.height = Math.max(1, Math.round(scale * img.naturalHeight));
      const g = c.getContext('2d');
      if (preview) { g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height);
      const tone = Array.from(g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data).slice(0, 3);
      return { dataURL: preview ? c.toDataURL('image/jpeg', .83) : c.toDataURL('image/png'), tone };
    }
    // DSH's desktop protocol can expose a non-seekable stream even though
    // the file endpoint supports ranges. Load a seekable local Blob only
    // on a scrub, a return to a saved position or a multi-frame extraction.
    const graphPlayers = new WeakMap();
    function releaseGraphPlayer(video) {
      const item = graphPlayers.get(video);
      if (!item) return;
      graphPlayers.delete(video);
      item.ctrl.abort();
      if (item.url) URL.revokeObjectURL(item.url);
    }
    function graphSeek(video, seconds) {
      video.pause();
      const at = Math.max(0, Math.min(seconds,video.duration));
      let item = graphPlayers.get(video);
      if (item?.pending) { item.at = at; return item.pending; }
      if (item?.url || !video.src || video.src.startsWith('blob:') ||
          (location.protocol !== 'dsh-app:' && video.seekable?.length)) {
        video.currentTime = at;
        return;
      }
      const ctrl = new AbortController(), src = video.src;
      item = {at,ctrl};
      graphPlayers.set(video,item);
      item.pending = (async () => {
        const r = await fetch(src,{signal:ctrl.signal});
        if (!r.ok) throw new Error('无法读取原视频');
        const blob = await r.blob();
        ctrl.signal.throwIfAborted();
        if (video.src !== src) throw new Error('视频版本已切换');
        item.url = URL.createObjectURL(blob);
        await new Promise((resolve,reject) => {
          const done = event => {
            clearTimeout(timer);
            ctrl.signal.removeEventListener('abort',done);
            video.removeEventListener('loadedmetadata',done);
            video.removeEventListener('error',done);
            if (event?.type === 'loadedmetadata') resolve();
            else reject(new Error('无法定位此视频'));
          };
          const timer = setTimeout(done,10000);
          ctrl.signal.addEventListener('abort',done);
          video.addEventListener('loadedmetadata',done);
          video.addEventListener('error',done);
          video.src = item.url;
        });
        ctrl.signal.throwIfAborted();
        video.currentTime = item.at;
      })().catch(err=>{
        if (graphPlayers.get(video)===item) {
          if (item.url && video.src === item.url) video.src = src;
          releaseGraphPlayer(video);
        }
        throw err;
      }).finally(()=>{ item.pending = null; });
      return item.pending;
    }
    async function graphRestorePosition(video, seconds, signal) {
      const waitFor = (events,ready) => new Promise((resolve,reject)=>{
        const finish = ok => {
          clearTimeout(timer);
          signal.removeEventListener('abort',fail);
          video.removeEventListener('error',fail);
          events.forEach(name=>video.removeEventListener(name,test));
          if (ok) resolve(); else reject(new Error('原视频定位失败'));
        };
        const fail = () => finish(false);
        const test = () => { if (ready()) finish(true); };
        const timer = setTimeout(fail,12000);
        signal.addEventListener('abort',fail);
        video.addEventListener('error',fail);
        events.forEach(name=>video.addEventListener(name,test));
        if (signal.aborted || video.error) fail(); else test();
      });
      await waitFor(['loadedmetadata','loadeddata'],()=>video.readyState>=1);
      signal.throwIfAborted();
      if (seconds>video.duration+.025) throw new Error('视频时长已变化');
      await graphSeek(video,seconds);
      await waitFor(['seeked','timeupdate','loadeddata','canplay'],()=>
        video.readyState>=2 && !video.seeking && Math.abs(video.currentTime-seconds)<.025);
    }
    async function graphCapture(video, times) {
      const pending = graphPlayers.get(video)?.pending;
      if (pending) { await pending; if (times.length===1) times=[video.currentTime]; }
      if (!video?.videoWidth || !Number.isFinite(video.duration)) throw new Error('视频尚未就绪，请等画面出现后再取帧');
      video.pause();
      const original = video.currentTime;
      if (times.length>1) await graphSeek(video,times[0]);
      const frames = [];
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2560 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      try {
        for (const seconds of times) {
          const at = Math.min(seconds, Math.max(0, video.duration - .02));
          if (Math.abs(at - video.currentTime) > .001 || video.readyState < 2 || video.seeking) {
            await new Promise((resolve, reject) => {
              const end = ok => {
                clearTimeout(timeout);
                video.removeEventListener('seeked', pass); video.removeEventListener('error', fail);
                if (ok) resolve(); else reject(new Error('定位视频帧失败，请改用 H.264 MP4'));
              };
              const pass = () => end(true), fail = () => end(false);
              const timeout = setTimeout(fail, 9000);
              video.addEventListener('seeked', pass); video.addEventListener('error', fail);
              video.currentTime = at;
            });
          }
          if (Math.abs(at-video.currentTime)>.04) throw new Error('播放器尚未到达目标时间，请重试');
          canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
          frames.push({ name: '视频帧-' + at.toFixed(2) + 's.png', dataURL: canvas.toDataURL('image/png') });
        }
        return frames;
      } finally { if (times.length > 1) video.currentTime = original; }
    }
