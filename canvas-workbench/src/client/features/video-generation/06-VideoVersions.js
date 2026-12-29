    // A version pick points at a real graph node, never a
    // copied movie. During multi-select only an explicit swap changes the cut.
    function VideoVersions({ index, active, choose, order, replace, locate, ask, fileFor, frozen, trashButton }) {
      const E = React.createElement;
      const [query,setQuery] = React.useState('');
      const [compare,setCompare] = React.useState('');
      const [collapsed,setCollapsed] = React.useState('');
      const [failed,setFailed] = React.useState('');
      const pane = React.useRef(null);
      const groups = Array.from(index.groups.values()).sort((a,b)=>b.at(-1).index-a.at(-1).index);
      const current = index.items.get(active) || groups[0]?.at(-1);
      const family = index.groups.get(current?.family) || [];
      const prefix = t => 'V' + t.number;
      const time = t => Number.isFinite(t.node.duration) ? Number(t.node.duration.toFixed(2))+' 秒' : '';
      const chosen = t => t === current;
      const findMatch = query.trim().toLowerCase();
      const visible = groups.filter(g=>g.some(t=>[t.name,t.change,t.detail,t.node.label].join(' ').toLowerCase().includes(findMatch)));
      const other = family.find(t=>t.node.id===compare && !chosen(t));
      const defaultCompare = current?.latest ? family.at(-2) : family.at(-1);
      const slots = order.flatMap((id,i)=>index.items.get(id)?.family===current?.family ? [i] : []);
      const pick = t => {
        if (t.node.id===compare || current?.family!==t.family) setCompare('');
        setCollapsed(''); setFailed(''); choose(t.node);
      };
      React.useLayoutEffect(()=>{
        const row = pane.current?.querySelector('[aria-current=true]');
        if (row) row.scrollIntoView({ block:'nearest',inline:'nearest' });
      },[current?.node.id,findMatch]);
      if (!current) return E('section',{className:'vg-wall vg-empty'},'生成镜头、合片或剪辑后，可以在这里查看版本。');
      const preview = (t,reference) => E('figure',{ key:t.node.id },
        E(GraphPlayer,{ controls:true, playsInline:true, src:fileFor(t.node),preload:'metadata','data-gallery-id':t.node.id,
          'aria-label':(reference?'对照播放 · ':'预览 · ')+t.name,
          onPlay:e=>pane.current?.querySelectorAll('video').forEach(v=>{ if(v!==e.currentTarget)v.pause(); }),
          onError:()=>setFailed(t.node.id) }),
        E('figcaption',null, E('b',null,prefix(t)), failed===t.node.id ? '视频不可用' :
          reference ? '对照' : order.length ? '预览' : '已选', t.latest && ' · 最新'));
      const playList = group => {
        const latest = group.at(-1), selected = group.includes(current);
        const expanded = selected && collapsed !== latest.family;
        return E('section',{key:latest.family,'data-series':latest.kind},
          E('button',{type:'button',className:'vg-series-title','aria-expanded':expanded,
            'aria-label':(selected?'当前版本组 · ':'查看版本组 · ')+latest.heading+' · '+group.length+' 版',
            onClick:()=>selected ? setCollapsed(expanded ? latest.family : '') : pick(latest),
            title:selected ? (expanded ? '收起版本' : '展开版本') : latest.heading},
            E('i'), E('strong',null,latest.heading), E('small',null,group.length+' 版'), benchIcon(expanded?'down':'right',14)),
          expanded && [...group].reverse().map(t=>E('button',{type:'button',key:t.node.id,
            className:'vg-take-row','aria-label':'查看 '+t.name+' · '+t.change+(t.latest?' · 最新':''),
            'aria-current':chosen(t),title:t.name+' · '+t.change,onClick:()=>pick(t)},
            E('b',null,prefix(t)),E('span',null,t.change), t.latest && E('em',null,'最新'),
            chosen(t) && E('i',{title:order.length?'预览中':'已选中'}))));
      };
      const count = index.items.size;
      return E('section',{ref:pane,className:'vg-wall vg-versions','aria-label':'视频版本'},
        E('aside',null,
          E('header',null,E('strong',null,'视频版本'),E('small',null,groups.length+' 组 · '+count+' 个视频')),
          E('label',null,benchIcon('search',15),E('input',{type:'search','aria-label':'搜索版本',value:query,
            placeholder:'搜索片名、音色或改动',onChange:e=>setQuery(e.target.value)})),
          E('nav',{className:'vg-scroll','aria-label':'各组版本'},visible.length ? visible.map(playList) : E('small',null,'没有匹配的版本'))),
        E('main',{'data-series':current.kind},
          E('header',null, E('strong',{title:current.name},current.heading),
            E('b',null,prefix(current)),current.latest && E('em',null,'最新'),
            family.length>1 && E('button',{type:'button','aria-pressed':!!other,onClick:()=>setCompare(other?'':defaultCompare.node.id)},
              benchIcon('board',15),other?'退出对比':'对比版本'),
            trashButton?.(current.node, '删除')),
          E('section',{className:'vg-take-players'},preview(current,false),other && preview(other,true)),
          E('section',{className:'vg-version-info vg-scroll'},
            E('div',null, E('b',null,prefix(current)),current.change, time(current) && E('small',null,time(current))),
            current.detail && E('p',null,current.detail),
            other && E('div',null,
              E('select',{'aria-label':'选择对照版本',value:other.node.id,onChange:e=>setCompare(e.target.value)},
                family.filter(t=>!chosen(t)).map(t=>E('option',{key:t.node.id,value:t.node.id},prefix(t)))),
              other.change, time(other) && E('small',null,time(other))),
            other?.detail && E('p',null,other.detail)),
          E('footer',null,
            E('small',null,order.length ? '剪辑顺序保留 · '+order.length+' 段' : '已选 '+current.name),
            !!order.length && slots.length===1 && !order.includes(current.node.id) &&
              E('button',{type:'button',disabled:frozen,onClick:()=>replace(slots[0],current.node)},'替换第 '+(slots[0]+1)+' 段'),
            !order.length && E('button',{type:'button',disabled:frozen,onClick:()=>ask(current.node)},benchIcon('chat',15),'让 Agent 修改'),
            E('button',{type:'button',className:'vg-primary',onClick:()=>locate(current.node)},benchIcon('fit',15),'定位到画布'))));
    }
