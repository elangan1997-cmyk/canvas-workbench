    const designFileAccept = '.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.svg,.pdf,.psd,.ai';

    function designFileSelection(files) {
      const accepted = [], ignored = [];
      for (const file of files) {
        const name = String(file.name || '');
        if (!name || name.startsWith('.') || file.size === 0 ||
            !designFileAccept.split(',').some(ext => name.toLowerCase().endsWith(ext))) {
          ignored.push(file);
        } else accepted.push(file);
      }
      return { accepted, ignored };
    }

    function reservedDesignName(name) {
      return typeof IS_WINDOWS_UI !== 'undefined' && IS_WINDOWS_UI &&
        /^(?:con|prn|aux|nul|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/i.test(name);
    }

    function suggestedDesignName(file, projects) {
      const stem = String(file?.name || '').replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ')
        .trim().replace(/^\.+/, '').slice(0, 70).replace(/[. \uD800-\uDBFF]+$/, '') || '我的设计';
      const base = reservedDesignName(stem) ? '我的设计' : stem;
      const used = new Set(projects.map(item => item.name.toLowerCase()));
      let title = base, n = 1;
      while (used.has(title.toLowerCase())) title = base + ' ' + (++n);
      return title;
    }

    function designNameProblem(value) {
      const name = value.trim();
      if (!name) return '请输入项目名称';
      if (reservedDesignName(name)) return '这是 Windows 保留名称，请换一个项目名';
      if (name.length > 80) return '项目名称最多 80 个字符';
      if (/^\.|[.]$/.test(name)) return '项目名称不能以句点开头或结尾';
      if (/[\\/:*?"<>|\x00-\x1f]/.test(name)) return '请去掉名称里的斜杠、冒号、问号等特殊符号';
      return '';
    }

    // The picker belongs to a session, even if another conversation later opens
    // the same folder. Files are released on cancel and consumed only on "loaded".
    function sameDesignTarget(target, current) {
      return !!target && target.cwd === current.cwd && target.sessionId === current.sessionId &&
        target.project === current.project;
    }

    function WorkbenchDialog({ className, label, onClose, page, children }) {
      const ref = React.useRef(null);
      React.useLayoutEffect(() => {
        const node = ref.current;
        const origin = document.activeElement;
        if (!node.open) node.showModal();
        return () => {
          node.close();
          const remaining = document.querySelector('.dsh-canvas-overlay dialog[open]');
          if (origin?.isConnected && (!remaining || remaining.contains(origin))) {
            origin.focus({preventScroll:true});
          }
        };
      }, []);
      React.useLayoutEffect(() => {
        const el = ref.current;
        el.scrollTop = 0;
        const initial = el.querySelector('input:not([disabled])') || el.querySelector('button:not([disabled])');
        initial?.focus({ preventScroll:true });
        if (initial?.tagName === 'INPUT') initial.select();
      }, [page]);
      return React.createElement('dialog', {
        ref, className:'cw-work-dialog ' + className, 'aria-label':label,
        onCancel:e => { e.preventDefault(); onClose(); },
        onKeyDown:e => e.stopPropagation(),
        onClick:e => {
          if (e.target !== ref.current || !e.detail) return;
          const r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
        }
      }, children);
    }

    // Small drawing of a selected artboard. It is decorative, never a fake button.
    function CanvasArtwork({ video }) {
      const E = React.createElement;
      return E('svg', { className:'cw-artwork', viewBox:'0 0 196 112', fill:'none', 'aria-hidden':true },
        E('g', {transform:'rotate(-14 59 56)'},
          E('rect', { x:17,y:19,width:75,height:68,rx:8,fill:'#99dbcd' }),
          E('circle', { cx:37,cy:41,r:10,fill:'#e9fff7' }),
          E('path', { d:'M29 64h38M29 71h20', stroke:'#278e85', strokeWidth:3, strokeLinecap:'round' })),
        E('g', {transform:'rotate(12 145 53)'},
          E('rect', { x:112,y:20,width:65,height:66,rx:8,fill:'#b8b9fa' }),
          E('path', { d:'M125 37h37m-37 8h30m-30 8h37m-37 8h24', stroke:'#6969cf', strokeWidth:3, strokeLinecap:'round' })),
        E('rect', { x:51,y:12,width:94,height:78,rx:3,fill:'#fff', stroke:'#4561e3', strokeWidth:1.5 }),
        E('rect', { x:58,y:19,width:80,height:64,rx:2,fill:'#e5eeff' }),
        E('circle', { cx:83,cy:39,r:10,fill:'#ffb65f' }),
        E('path', { d:'M58 72 76 54Q81 49 89 55L120 83H58Z',fill:'#889efd' }),
        E('path', { d:'M77 83 110 43Q114 38 119 43L138 65V83Z',fill:'#4261dc' }),
        video && E('path', {d:'M94 39 111 50 94 61Z',fill:'#fff',stroke:'#405bd9',strokeWidth:2,strokeLinejoin:'round'}),
        [[51,12],[145,12],[51,90],[145,90]].map(([x,y])=>E('rect',{key:x+'-'+y,x:x-3,y:y-3,width:6,height:6,rx:1,fill:'#fff',stroke:'#405bd9',strokeWidth:1.5})),
        E('path', {d:'M132 70 165 85 151 89 145 104Z',fill:'#243687',stroke:'white',strokeWidth:3,strokeLinejoin:'round'}));
    }

    function CanvasWelcome({ video, start, open, choose, onFiles, list, resume }) {
      const E = React.createElement;
      const [dragging,setDragging] = React.useState(false);
      const filesOver = e => {
        if (!Array.from(e.dataTransfer.types).includes('Files')) return;
        e.preventDefault(); e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
        setDragging(true);
      };
      return E('section', { className:'cw-welcome cw-begin' + (dragging ? ' is-dragging' : ''),
        'aria-label':'开始创作', onDragOver:filesOver, onDragEnter:filesOver,
        onDragLeave:e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); },
        onDrop:e => {
          e.preventDefault(); e.stopPropagation(); setDragging(false);
          if (e.dataTransfer.files?.length) onFiles(Array.from(e.dataTransfer.files));
        }
      },
        E('div', {className:'cw-intro'},
          E(CanvasArtwork, {video}),
          E('h2', null, dragging ? '松开文件，给项目起个名字' : video ? '开始制作视频' : '从一张设计稿开始'),
          E('p', null, video ? '新建项目后，可导入视频、连接图片或编写分镜。' : '可直接拖入图片、PSD、AI、SVG 或 PDF'),
          E('div', {className:'cw-start'},
            !video && E('button', {onClick:choose, className:'cw-primary'}, benchIcon('import'), '选择设计文件'),
            E('button', {onClick:start, className:video ? 'cw-primary' : ''}, benchIcon('plus'), '新建项目'),
            E('button', {onClick:open}, benchIcon('folder'), '打开项目')),
          !video && E('small', {className:'cw-intro-caption'}, '选择文件后可确认项目名称和保存位置'),
          list.items.length > 0 && E('div', {className:'cw-recent'},
            E('h3', null, '继续上次的设计'),
            list.items.slice(0,3).map(item => E('button', {key:item.path, title:item.path, onClick:()=>resume(item)},
              benchIcon('folder'), E('strong', null, item.name),
              E('small', null, item.images ? item.images+' 张图片' : item.elements+' 个元素'), benchIcon('right',14))))));
    }

    function CanvasGuide({ video, ready, selected, exportCount, actions, close }) {
      const E = React.createElement;
      const [tab, setTab] = React.useState(video ? 'video' : 'image');
      const run = fn => () => { close(); fn(); };
      const step = (icon, title, description, button, action) =>
        E('li', null, E('i', null, benchIcon(icon,19)),
          E('div', null, E('strong', null, title), E('p',null,description)),
          action && E('button',{onClick:run(action)},button,benchIcon('right',13)));
      const start = !ready && step('folder','先建一个项目','图文和视频保存在同一项目里，下次可从左上角打开。','新建项目',actions.new);
      return E(WorkbenchDialog, {className:'cw-guide', label:'画布使用指南', onClose:close},
        E('header',null, E('h2',null,'画布使用指南'), E('button',{'aria-label':'关闭使用指南',onClick:close},benchIcon('close',19))),
        E('nav',{'aria-label':'指南分类'}, [['image','图文编辑'],['video','制作视频'],['project','保存与找回']].map(([id,name]) =>
          E('button',{key:id,'aria-pressed':tab===id,onClick:()=>setTab(id)},name))),
        tab==='image' ? E('ol',null,start,
          step('import','放入设计稿','把图片或 PSD 拖进画布。也可以点左侧「导入」，或直接粘贴图片。',
            video && ready ? '切回图文' : '选择文件',video && ready ? actions.image : actions.pick),
          step('editType','选中图片再编辑','点一下图片就能 AI 改图、去背景或改文字。按住 Shift 点选多张后可批处理。'),
          step('fit','找回看不见的内容','按住空格拖动画布，用触控板捏合缩放。点「全览」可把内容放回视野。','全览',ready && !video && actions.fit),
          step('export','导出 PNG','选中几个对象，就会分别下载几个 PNG 文件。','导出 '+exportCount+' 个',ready && !video && exportCount>0 && actions.export))
        : tab==='video' ? E('ol',null,start,
          step('film','从图片开始','在图文画布选图，点左侧「送视频」。也可以在视频画布导入素材，点「图片转视频」。',
            selected ? '送视频' : '切到视频',ready && !video && (selected ? actions.send : actions.video)),
          step('board','看懂节点和连线','每张卡片是一个步骤。把参考图右边的加号拖到视频节点左侧，连线就代表用这张图制作视频。'),
          step('settings','选择制作方式','本地运镜用现有图片做推拉。用生成模型时，先选模型，再在节点上选可用的分辨率和时长。云端生成可能收费。','视频模型',actions.models),
          step('film','查看成片','打开上方「作品」查看已完成的视频，比较版本或导出。'))
        : E('ol',null,
          step('save','确认已保存','画布会自动保存。点项目名旁的状态可手动保存，显示「未保存」时请先重试。','手动保存',ready && actions.save),
          step('folder','换个聊天也能找回','左上角点项目名，选择最近项目。其他目录的已有项目可用「浏览其他文件夹」打开。','打开项目',actions.open),
          step('refresh','撤销误操作','误删图片可点「撤销」，也可按 ⌘ Z 或 Ctrl Z。删除的项目可从同级的「已删除画布项目」找回。'),
          step('settings','连接图像、视频和音频服务','左侧「模型」可以让 Agent 帮你填配置。密钥只在本机设置中填写。','模型设置',actions.settings)));
    }
