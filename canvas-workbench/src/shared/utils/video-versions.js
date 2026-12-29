// Both the Agent and the canvas use the same names. Never identify a family
// by title, file name, model, graph coordinates or the current selection.
function videoRecipe(node) {
  if (node.sourceKey !== 'montage' && node.sourceKey !== 'post') return {};
  try {
    const data = JSON.parse(node.content);
    return data && typeof data === 'object' ? data : {};
  } catch { return {}; }
}

function savedVideoNumber(node) {
  if (node.type === 'output') return node.takeNumber || 0;
  const match = node.label?.match(/ · V([1-9]\d{0,5})$/);
  if (!match) return 0;
  // A user-supplied title can itself end in a version number.
  const title = videoRecipe(node).title;
  return typeof title === 'string' && title && node.label.endsWith(' · ' + title) ? 0 : Number(match[1]);
}

export function nextVideoNumber(siblings) {
  return siblings.map(savedVideoNumber).sort((a,b)=>a-b)
    .reduce((max,number) => Math.max(max + 1, number), 0) + 1;
}

function videoChange(kind, current, previous) {
  const a = current.recipe, b = previous?.recipe;
  const changed = [];
  const diff = field => JSON.stringify(a[field]) !== JSON.stringify(b?.[field]);
  const text = value => typeof value === 'string' ? value : '';
  const lines = data => Array.isArray(data?.narration) ? data.narration.map(text) : [];
  if (kind === 'montage') {
    const voice = x => {
      if (!x?.voice) return '无配音';
      const id = text(x.speech?.voice) || 'Tingting';
      const name = id === 'Tingting' ? '婷婷' : id.replace(/ \(中文（(.+)）\)$/, ' · $1');
      return name + ' ' + (Number.isFinite(x.speech?.speed) ? x.speech.speed : 1) + '×';
    };
    const now = lines(a);
    if (b) {
      if (diff('ids')) changed.push('镜头顺序调整');
      const old = lines(b);
      if (now.length !== old.length) changed.push('旁白调整');
      else {
        const edits = now.flatMap((v,i) => v === old[i] ? [] : [i + 1]);
        if (edits.length) changed.push('改第 ' + edits.join('、') + ' 句');
      }
      if (voice(a) !== voice(b) || a.voice && (a.speech?.id || 'local') !== (b.speech?.id || 'local'))
        changed.push(a.voice ? '配音 ' + voice(a) : '关闭配音');
      if (diff('subtitles')) changed.push(a.subtitles ? '加字幕' : '去字幕');
      if (diff('transition') || diff('transition_seconds')) changed.push('转场调整');
      if (diff('original_audio')) changed.push('原声调整');
    }
    current.detail = [voice(a),a.subtitles ? '同步字幕' : '',now.join(' ')].filter(Boolean).join(' · ');
  } else if (kind === 'post') {
    for (const [type,name] of [['danmaku','弹幕'],['caption','字幕'],['label','标签']]) {
      const ofType = x => Array.isArray(x?.overlays) ? x.overlays.filter(v=>v?.type===type) : [];
      const before = ofType(b), after = ofType(a);
      if (JSON.stringify(before) !== JSON.stringify(after))
        changed.push((!b ? '' : !before.length ? '加' : !after.length ? '去' : '改') + name);
    }
    if (b && (diff('trim_start') || diff('trim_end'))) changed.push('裁切调整');
    if (b && diff('mute')) changed.push(a.mute ? '静音' : '恢复原声');
    if (b && diff('subtitle')) changed.push('副标题调整');
    current.detail = (Array.isArray(a.overlays) ? a.overlays : []).map(v=>text(v?.text)).filter(Boolean).join(' / ');
  } else if (kind === 'film' && previous) {
    const old = previous.node.content?.split(',') || [];
    const now = current.node.content?.split(',') || [];
    const edits = now.flatMap((v,i) => old[i] === v ? [] : [i+1]);
    if (old.length !== now.length) changed.push(now.length + ' 镜合片');
    else if (edits.length) changed.push('更换第 ' + edits.join('、') + ' 镜');
  } else if (kind === 'shot') {
    if (previous && current.direction !== previous.direction) changed.push('运镜提示词调整');
    if (previous && current.node.label !== previous.node.label) changed.push('更换模型');
    current.detail = [current.node.label,current.direction].filter(Boolean).join(' · ');
  }
  if (b && diff('style')) changed.push('样式调整');
  if (b && diff('title')) changed.push('片名调整');
  return changed.join(' · ') || (current.number === 1 ? '初版' : previous ? '重新生成' : '保留版本');
}

export function videoVersionIndex(graph, shots = [], mainOutput = '') {
  const items = new Map(), groups = new Map();
  if (!graph) return { items, groups };
  const nodes = new Map(graph.nodes.map(n=>[n.id,n])), incoming = new Map();
  for (const edge of graph.edges) {
    if (!incoming.has(edge.to)) incoming.set(edge.to, []);
    incoming.get(edge.to).push(edge.from);
  }
  const shotIndex = new Map(shots.map((s,i)=>[s.id,i]));
  graph.nodes.forEach((node,index)=>{
    if (!['output','video'].includes(node.type)) return;
    const ids = incoming.get(node.id) || [];
    const parents = ids.map(id=>nodes.get(id)).filter(Boolean);
    const main = node.type === 'output' && parents.some(n=>n.type === 'storyboard');
    if (!node.mediaId && !node.output && !(main && mainOutput)) return;
    const sources = parents.filter(n=>n.type === 'image');
    const image = sources.length === 1 ? sources[0] : null;
    const shot = shotIndex.get(image?.shotId) ?? -1;
    const recipe = videoRecipe(node);
    const title = typeof recipe.title === 'string' && recipe.title.trim() || '';
    let kind, key, heading;
    if (node.type === 'output' && shot >= 0) {
      kind = 'shot'; key = [image.shotId]; heading = '镜头 ' + (shot+1);
    } else if (node.type === 'video' && node.sourceKey === 'montage') {
      kind = 'montage';
      const stored = Array.isArray(recipe.ids) && recipe.ids.length && recipe.ids.every(id=>typeof id==='string') ? recipe.ids : ids;
      key = stored.length ? [...stored].sort() : null;
      heading = '剪辑 · ' + (title || stored.length + ' 镜成片');
    } else if (node.type === 'video' && node.sourceKey === 'post') {
      kind = 'post'; key = ids.length === 1 ? ids : null;
      heading = '后期 · ' + (title || '后期成片');
    } else if (node.type === 'video' && node.output && node.id.startsWith('film-')) {
      kind = 'film'; key = []; heading = '合片 · ' + (node.content?.split(',').length || 0) + ' 镜';
    } else return;
    const family = JSON.stringify([kind,key ?? {detached:node.id}]);
    if (!groups.has(family)) groups.set(family,[]);
    const group = groups.get(family);
    const item = {node,kind,family,heading,index,recipe,elementId:image?.elementId || shots[shot]?.elementId,
      direction:parents.find(n=>n.type==='prompt')?.content || ''};
    items.set(node.id,item);
    group.push(item);
  });
  // Labels with a saved suffix keep their number when earlier cuts disappear.
  // Historical duplicate suffixes get a distinct display number in creation order.
  const titles = new Map();
  for (const [family,group] of groups) {
    for (const item of group) {
      if (!titles.has(item.heading)) titles.set(item.heading,new Set());
      titles.get(item.heading).add(family);
    }
  }
  for (const group of groups.values()) {
    if (group[0].kind === 'shot' && group.every(item=>item.node.takeNumber))
      group.sort((a,b)=>a.node.takeNumber-b.node.takeNumber);
    else if (group[0].kind !== 'shot')
      group.sort((a,b)=>savedVideoNumber(a.node)-savedVideoNumber(b.node));
    let last = 0;
    group.forEach((item,i)=>{
      const peers = titles.get(item.heading);
      if (peers.size>1) item.heading += ' · 组' + ([...peers].indexOf(item.family)+1);
      item.number = last = Math.max(last+1, savedVideoNumber(item.node));
      item.latest = i === group.length-1;
      item.total = group.length;
      item.name = item.heading + ' · V' + item.number;
      item.change = videoChange(item.kind,item,group[i-1]);
    });
  }
  return { items, groups };
}

// The visible graph folds versions. Inspect the original graph, including
// recipes whose input wires are hidden or have since been disconnected.
export function videoRemovalInfo(graph, target, mainOutput, versions) {
  const parents = new Set(graph.nodes.filter(n => n.type === 'storyboard').map(n => n.id));
  const main = n => n.type === 'output' && !n.mediaId &&
    graph.edges.some(e => e.to === n.id && parents.has(e.from));
  const fileOf = n => main(n) ? mainOutput : n.mediaId || n.output;
  const file = fileOf(target);
  const take = versions.items.get(target.id);
  const links = graph.edges.filter(e => e.to === target.id || e.from === target.id);
  const uses = new Set(links.filter(e => e.from === target.id).map(e => e.to));
  for (const n of graph.nodes) {
    if (n.id === target.id) continue;
    const recipe = videoRecipe(n);
    if (file && (fileOf(n) === file || n.output === file || n.mediaId === file ||
        n.id.startsWith('film-') && n.content?.split(',').includes(file) ||
        Array.isArray(recipe.media) && recipe.media.includes(file)) ||
        Array.isArray(recipe.ids) && recipe.ids.includes(target.id)) uses.add(n.id);
  }
  const keep = !(take?.total > 1) && (target.type === 'output' || target.type === 'video' &&
    !take && !['montage','post'].includes(target.sourceKey));
  return { file, main: main(target), keep, links, uses: [...uses] };
}
