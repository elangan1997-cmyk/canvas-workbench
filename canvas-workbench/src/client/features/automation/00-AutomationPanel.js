    const automationStyles = `
      .dsh-canvas-overlay .dsh-automation-panel {
        --ap-soft:color-mix(in srgb,var(--cw-ink) 4%,var(--cw-surface));--ap-blue:#365bd8;--ap-error:#b8383b;--ap-done:#10775b;
        width:min(406px,calc(100% - 16px));right:8px;bottom:8px;box-shadow:var(--cw-shadow);
        background:var(--cw-surface);color:var(--cw-ink);border:1px solid var(--cw-line);border-radius:14px;overflow:hidden
      }
      [data-ds-dark-theme] .dsh-automation-panel {--ap-blue:#a3b7ff;--ap-error:#ffa296;--ap-done:#74dcb4}
      .dsh-automation-panel .ap-head,.dsh-automation-panel .ap-row {display:flex;align-items:center;gap:8px}
      .dsh-automation-panel .ap-head {padding:14px 16px;border-bottom:1px solid var(--cw-line);gap:11px}
      .dsh-automation-panel .ap-head strong {font-size:16px;line-height:1.4}
      .dsh-automation-panel .ap-symbol {display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:10px;background:var(--cw-selected);color:var(--ap-blue)}
      .dsh-automation-panel :is(p,small) {display:block;color:var(--cw-muted);font-size:11.5px;line-height:1.55;margin:0;overflow-wrap:anywhere}
      .dsh-automation-panel .ap-label {display:block;font-size:13px;font-weight:600}
      .dsh-automation-panel .ap-row {flex-wrap:wrap}
      .dsh-automation-panel .ap-spread {justify-content:space-between}
      .dsh-automation-panel .ap-block {display:grid;gap:8px;grid-template-columns:minmax(0,1fr);margin-bottom:16px}
      .dsh-automation-panel .ap-scroll {overflow:auto;padding:16px;overscroll-behavior:contain}
      .dsh-automation-panel .ap-file {display:flex;gap:6px}
      .dsh-automation-panel .ap-file input {min-width:0;flex:1}
      .dsh-automation-panel :is(button,select),.dsh-automation-panel input:not([type=checkbox]),.dsh-automation-panel textarea {
        display:inline-flex;align-items:center;justify-content:center;gap:6px;
        box-sizing:border-box;background:var(--cw-surface);font:inherit;line-height:1.5;color:inherit;
        padding:7px 10px;border:1px solid var(--cw-line);border-radius:8px;min-height:32px
      }
      .dsh-automation-panel input:not([type=checkbox]),.dsh-automation-panel textarea,.dsh-automation-panel select {background:var(--ap-soft)}
      .dsh-automation-panel :is(input,select,textarea):focus-visible {outline:2px solid var(--ap-blue);outline-offset:1px}
      .dsh-automation-panel textarea {resize:vertical;min-height:78px}
      .dsh-automation-panel button:hover:not(:disabled) {border-color:var(--ap-blue);background:var(--cw-selected);color:var(--ap-blue)}
      .dsh-automation-panel button.ap-close {margin-left:auto;padding:6px;border-color:transparent;flex:none}
      .dsh-automation-panel .ap-check {display:inline-flex;gap:6px;align-items:center;cursor:pointer}
      .dsh-automation-panel .ap-check input {flex:none;width:14px;height:14px;margin:0;accent-color:#365bd8}
      .dsh-automation-panel .ap-budget {display:grid;gap:8px;background:var(--ap-soft);border-radius:9px;padding:10px}
      .dsh-automation-panel .ap-budget input[type=number] {width:86px;background:var(--cw-surface)}
      .dsh-automation-panel button.ap-submit {font-weight:600;font-size:13px;background:#365bd8;color:white;border:0;min-height:37px}
      .dsh-automation-panel button.ap-submit:hover:not(:disabled) {background:#2949bc;color:white}
      .dsh-automation-panel .ap-msg {padding:8px 10px;color:var(--ap-blue);background:var(--cw-selected);border-radius:7px;margin-bottom:10px}
      .dsh-automation-panel .ap-error {color:var(--ap-error)}
      .dsh-automation-panel .ap-queue {border-top:1px solid var(--cw-line);padding-top:14px}
      .dsh-automation-panel .ap-job {padding:12px 0;display:grid;gap:8px;grid-template-columns:minmax(0,1fr);border-bottom:1px solid var(--cw-line)}
      .dsh-automation-panel .ap-job:last-child {border:0}
      .dsh-automation-panel .ap-job button {font-size:11.5px;min-height:29px;padding:5px 8px}
      .dsh-automation-panel .ap-job progress {display:block;width:100%;height:6px;appearance:none}
      .ap-job progress::-webkit-progress-bar {background:var(--cw-line);border-radius:4px}
      .ap-job progress::-webkit-progress-value {background:var(--ap-blue);border-radius:4px}
      .dsh-automation-panel .ap-status {color:var(--ap-blue);font-size:11px;font-weight:600}
      .dsh-automation-panel .ap-status[data-state=completed] {color:var(--ap-done)}
      .dsh-automation-panel .ap-status:is([data-state=failed],[data-state=needs_review],[data-state=partial]) {color:var(--ap-error)}
      .dsh-automation-panel .ap-empty {display:grid;justify-items:center;gap:6px;background:var(--ap-soft);border-radius:10px;padding:20px 9px;color:var(--cw-muted);margin-top:10px;text-align:center}
      .dsh-automation-panel .ap-detail {padding:10px;display:grid;gap:9px;background:var(--ap-soft);border-radius:8px}
      .dsh-automation-panel .ap-item {overflow-wrap:anywhere;border-top:1px solid var(--cw-line);padding-top:7px}
      .dsh-automation-panel .ap-pages {display:flex;justify-content:center;gap:6px;align-items:center}
      .dsh-automation-panel .ap-scroll {flex:1;min-height:0}
      .dsh-automation-panel .ap-source,.dsh-automation-panel .ap-operations {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      .dsh-automation-panel .ap-source {gap:4px;background:var(--ap-soft);padding:4px;border-radius:10px}
      .dsh-automation-panel .ap-source button {background:transparent;border-color:transparent;padding:6px 3px}
      .dsh-automation-panel .ap-source button[aria-pressed=true] {background:var(--cw-surface);border-color:var(--cw-line);color:var(--ap-blue);font-weight:600;box-shadow:0 1px 3px #15245310}
      .dsh-automation-panel .ap-operations button {justify-content:flex-start;text-align:left;padding:10px;gap:9px;line-height:1.5}
      .dsh-automation-panel .ap-operations button[aria-pressed=true] {color:var(--ap-blue);border-color:var(--ap-blue);background:var(--cw-selected)}
      .dsh-automation-panel .ap-operations small {line-height:1.5;font-size:11px;margin-top:1px}
      .dsh-automation-panel .ap-operations button[aria-pressed=true] small {color:inherit}
      .dsh-automation-panel .ap-outcome {display:flex;align-items:flex-start;gap:6px;overflow-wrap:anywhere}
      .dsh-automation-panel .ap-outcome svg {flex:none;margin-top:1px;color:var(--ap-blue)}
      .dsh-automation-panel .ap-detail {grid-template-columns:minmax(0,1fr)}
      .dsh-automation-panel .ap-item {display:grid;gap:4px}
      .dsh-automation-panel .ap-item summary {color:var(--cw-muted);cursor:pointer;font-size:11px}
      .dsh-automation-panel .ap-item .ap-error {white-space:pre-wrap}
      .dsh-automation-panel .ap-item .ap-row {gap:4px}
      .dsh-automation-panel .ap-item .ap-row strong {min-width:0;flex:1;font-weight:500}
      .dsh-automation-panel .ap-item .ap-status {font-weight:500;flex:none}
      .dsh-automation-panel .ap-job .ap-retry {color:var(--ap-blue);border-color:var(--ap-blue)}
      .dsh-automation-panel .ap-job .ap-filter[aria-pressed=true] {color:var(--ap-error);border-color:currentColor}
      .dsh-automation-panel .ap-time {color:var(--cw-muted);font-size:11px;font-variant-numeric:tabular-nums}
      @container (max-width:360px) {
        .dsh-automation-panel .ap-operations button {padding:8px;gap:5px}
        .dsh-automation-panel .ap-operations svg {width:15px}

        .dsh-automation-panel .ap-head,.dsh-automation-panel .ap-scroll {padding:12px}
        .dsh-automation-panel .ap-head .ap-symbol {display:none}
      }
    `;

    const automationOperations = {
      flat_psd: ['普通 PSD', '原图单层封装', 'assets'],
      layered_export: ['分层 PSD', '文字可编辑', 'stack'],
      remove_background: ['去除背景', '本地透明 PNG', 'fit'],
      edit_image: ['批量改图', '调用图像引擎', 'settings']
    };
    const automationRunning = job => ['queued', 'running', 'cancelling'].includes(job.status);
    const validAutomationBudget = value => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 10000;
    const automationIssue = item => item.status === 'failed' || item.status === 'needs_review' || item.requestState === 'unknown';
    function automationFiles(items, issuesOnly) {
      if (issuesOnly) return items.filter(automationIssue);
      // 处理中和失败的文件优先可见；不改变宿主队列和回填顺序。
      const priority = item => item.status === 'running' ? 0 : automationIssue(item) ? 1 : item.status === 'completed' ? 3 : 2;
      return items.slice().sort((a, b) => priority(a) - priority(b));
    }
    function automationInput({ operation, folder, project, formats, recursive, prompt, allowGeneration, maximum, selectedCount, selectedIds, folderMode }) {
      const layered = operation === 'layered_export', edit = operation === 'edit_image';
      const generate = (layered || edit) && allowGeneration;
      const path = folder.trim();
      if (!Object.hasOwn(automationOperations, operation)) return { error: '请选择处理方式' };
      if (folderMode && !path) return { error: '请粘贴路径或选择本地文件夹' };
      if (!path && selectedCount === 0) return { error: '请在画布中选中图片，或改用本地文件夹' };
      const ids = !path && Array.isArray(selectedIds) ? [...new Set(selectedIds.filter(id => typeof id === 'string' && id))] : null;
      if (ids && (!ids.length || ids.length !== selectedCount)) return { error: '正在同步选区，请稍后再试' };
      if (layered && !formats.length) return { error: '请选择至少一种导出格式' };
      if (edit && !prompt.trim()) return { error: '请填写图片修改要求' };
      if (edit && !generate) return { error: '批量编辑需要允许调用图像引擎' };
      if (generate && !validAutomationBudget(maximum)) return { error: '请求上限应为 1 到 10000 的整数' };
      if (!path && !project) return { error: '请选择文件夹，或打开画布项目后选中图片' };
      return { body: {
        operation, ...(path ? { folder: path, recursive } : { sourceProject: project, selectedOnly: true, ...(ids ? { elementIds: ids } : {}) }),
        formats: layered ? formats : ['psd'], prompt: edit ? prompt.trim() : '',
        allowGeneration: generate, maxImageRequests: generate ? Number(maximum) : 0,
        editableText: true, openCanvas: false
      } };
    }

    // 会话切换时卸载旧表单，防止工作目录、请求额度或迟到的响应带入另一聊天。
    function CanvasAutomationPanel(props) {
      return React.createElement(AutomationSession, { ...props, key: props.project.sessionId || props.project.cwd });
    }

    function AutomationSession(props) {
      const [folder, setFolder] = React.useState('');
      const initial = Object.hasOwn(automationOperations, props.initialOperation) ? props.initialOperation : 'flat_psd';
      const [operation, setOperation] = React.useState(initial);
      const [folderMode, setFolderMode] = React.useState(false);
      const selectedCount = Number.isInteger(props.selectedCount) ? props.selectedCount : 0;
      const queueRef = React.useRef(null);
      const [recursive, setRecursive] = React.useState(false);
      const [formats, setFormats] = React.useState(['psd']);
      const [allowGeneration, setAllowGeneration] = React.useState(false);
      const [maximum, setMaximum] = React.useState(10);
      const [prompt, setPrompt] = React.useState('');
      const [jobs, setJobs] = React.useState(null);
      const [expandedId, setExpandedId] = React.useState(null);
      const [limit, setLimit] = React.useState(10);
      const [busy, setBusy] = React.useState('');
      const [error, setError] = React.useState('');
      const [offline, setOffline] = React.useState(false);
      const [notice, setNotice] = React.useState('');
      const alive = React.useRef(true), pending = React.useRef(false), revision = React.useRef(0);
      const E = React.createElement;
      const names = { queued: '排队中', running: '处理中', cancelling: '正在停止', completed: '已完成', partial: '部分完成', failed: '未完成', cancelled: '已停止', interrupted: '可继续', needs_review: '需核对' };
      React.useEffect(() => {
        setOperation(initial); setAllowGeneration(false); setFolderMode(false);
      }, [props.initialOperation]);
      const call = async (action, body, signal) => {
        const read = action === 'jobs' || action === 'job';
        const data = { sessionId: props.project.sessionId || '', ...body };
        const response = await fetch('/dsh-canvas/automation/' + action + (read ? '?' + new URLSearchParams(data) : ''),
          read ? { cache: 'no-store', signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const value = await response.json();
        if (!response.ok || !value.ok) throw new Error(value.error || '后台任务操作失败');
        return value.value;
      };
      const refresh = async signal => {
        const version = ++revision.current;
        try {
          const rows = await call('jobs', { summary: 'true' }, signal);
          if (!alive.current || version !== revision.current) return;
          const list = Array.isArray(rows) ? rows : [];
          setJobs(list); setOffline(false);
          setExpandedId(current => current ?? list.find(automationRunning)?.id ?? null);
        } catch (_) { if (alive.current && version === revision.current) setOffline(true); }
      };
      React.useEffect(() => {
        alive.current = true;
        let timer;
        const controller = new AbortController();
        const poll = async () => {
          await refresh(controller.signal);
          if (!controller.signal.aborted) timer = setTimeout(poll, 2500);
        };
        poll();
        return () => { alive.current = false; clearTimeout(timer); controller.abort(); };
      }, []);
      const act = async (action, body) => {
        if (pending.current) return;
        pending.current = true; setBusy(action); setError(''); setNotice('');
        try {
          const result = await call(action, body);
          // 已提交的选区任务由工作台继续接管，包括请求返回前就关闭侧栏的情况。
          if (action === 'submit' && body.selectedOnly && props.onSubmitted) {
            try { await props.onSubmitted(result); }
            catch (_) { if (alive.current) setError('任务已受理，自动回填未确认。完成后可点“展示项目”查看结果。'); }
          }
          if (!alive.current) return;
          if (action === 'pick-folder') { if (result.path) setFolder(result.path); return; }
          if (['submit', 'resume', 'cancel'].includes(action)) {
            ++revision.current;
            setExpandedId(result.id);
            setJobs(previous => [result, ...(previous || []).filter(job => job.id !== result.id)]);
            if (action === 'submit') {
              setAllowGeneration(false);
              const skipped = body.elementIds ? body.elementIds.length - result.total : 0;
              if (skipped > 0) setNotice('已接收 ' + result.total + ' 张。另有 ' + skipped + ' 张无法处理，请核对明细。');
              requestAnimationFrame(() => queueRef.current?.scrollIntoView({ block: 'start' }));
            }
          } else setNotice(action === 'open' ? '正在打开结果项目…' : '正在打开图层核对…');
          await refresh();
        } catch (e) { if (alive.current) setError(String(e.message || e)); }
        finally { pending.current = false; if (alive.current) setBusy(''); }
      };
      const button = (label, onClick, options) => E('button', { type: 'button', disabled: !!busy, onClick, ...options }, label);
      const check = (label, checked, onChange) => E('label', { className: 'ap-check', key: label },
        E('input', { type: 'checkbox', checked, onChange: e => onChange(e.target.checked) }), label);
      const budget = (allowed, setAllowed, value, update, label) => E('div', { className: 'ap-budget' },
        check(label, allowed, setAllowed),
        allowed && E('label', { className: 'ap-row ap-spread' }, '整批图像请求上限',
          E('input', { type: 'number', min: 1, max: 10000, step: 1, value, 'aria-invalid': !validAutomationBudget(value), onChange: e => update(e.target.value) })));
      const selection = automationInput({ operation, folder: folderMode ? folder : '', folderMode, project: props.project.project, formats, recursive,
        prompt, allowGeneration, maximum, selectedCount, selectedIds: props.selectedIds });
      const ordered = jobs && jobs.slice().sort((a, b) => Number(automationRunning(b)) - Number(automationRunning(a)));
      const renderJob = job => {
        const expanded = expandedId === job.id;
        const running = automationRunning(job);
        const failures = Number(job.failed || 0) + Number(job.needsReview || 0);
        const title = automationOperations[job.operation]?.[0] || '后台任务';
        return E('section', { className: 'ap-job', key: job.id, 'data-status': job.status },
          E('div', { className: 'ap-row ap-spread' },
            E('strong', null, title),
            job.createdAt && E('span', { className: 'ap-time' }, new Date(job.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })),
            E('span', { className: 'ap-status', 'data-state': job.status }, names[job.status] || job.status, '　', job.completed, ' / ', job.total)),
          running && E('progress', { 'aria-label': '已处理进度', value: job.progress, max: 100 }),
          job.message && E('p', null, job.message),
          E('div', { className: 'ap-row' },
            button(expanded ? '收起明细' : failures ? failures + ' 张待核对' : '查看明细', () => setExpandedId(expanded ? '' : job.id),
              { 'aria-expanded': expanded, className: failures ? 'ap-error' : '' }),
            button('展示项目', () => act('open', { id: job.id }), { title: '切换到结果项目' }),
            running ? button('停止', () => act('cancel', { id: job.id }), { disabled: !!busy || job.status === 'cancelling', className: 'ap-error' })
              : !expanded && job.status !== 'completed' && button('检查并重试', () => setExpandedId(job.id), { className: 'ap-retry' })),
          expanded && E(AutomationDetails, { job, act, call, busy, names, button, check, budget }));
      };
      const submitLabel = operation === 'flat_psd' ? '转为普通 PSD' : operation === 'layered_export' ? '开始拆层' : automationOperations[operation][0];
      return E('aside', { className: 'dsh-layers-panel dsh-automation-panel', 'aria-label': '后台批处理', onPointerDown: e => e.stopPropagation() },
        E('style', null, automationStyles),
        E('header', { className: 'ap-head' },
          E('span', { className: 'ap-symbol' }, benchIcon('tasks', 20)),
          E('div', null, E('strong', null, '后台批处理'), E('small', null, '保留原图，关闭面板后继续处理')),
          button(benchIcon('close'), props.onClose, { className: 'ap-close', 'aria-label': '关闭后台批处理', disabled: false })),
        E('div', { className: 'ap-scroll' },
          E('div', { className: 'ap-block' },
            E('div', { className: 'ap-source', role: 'group', 'aria-label': '图片来源' },
              button(E(React.Fragment, null, benchIcon('board', 15), '已选中 ' + selectedCount + ' 张'), () => {
                if (folderMode) { setFolderMode(false); setAllowGeneration(false); }
              }, { 'aria-pressed': !folderMode }),
              button(E(React.Fragment, null, benchIcon('folder', 15), '本地文件夹'), () => {
                if (!folderMode) { setFolderMode(true); setAllowGeneration(false); }
              }, { 'aria-pressed': folderMode })),
            folderMode && E(React.Fragment, null,
              E('div', { className: 'ap-file' },
                E('input', { type: 'text', value: folder, placeholder: '粘贴文件夹路径', onChange: e => setFolder(e.target.value), 'aria-label': '批处理输入文件夹' }),
                button('选择文件夹', () => act('pick-folder', {}))),
              check('包含子文件夹', recursive, setRecursive))),
          E('div', { className: 'ap-block' },
            E('span', { className: 'ap-label' }, '处理方式'),
            E('div', { className: 'ap-operations', role: 'group', 'aria-label': '批处理操作' },
              ...Object.entries(automationOperations).map(([value, [name, subtitle, icon]]) =>
                button(E(React.Fragment, null, benchIcon(icon, 19), E('span', null, E('strong', null, name), E('small', null, subtitle))),
                  () => { if (value !== operation) { setOperation(value); setAllowGeneration(false); } },
                  { key: value, 'data-operation': value, 'aria-pressed': value === operation }))),
            operation === 'layered_export' && E(React.Fragment, null,
              E('div', { className: 'ap-row' }, '导出格式', ...['psd', 'ai', 'svg'].map(f =>
                check(f.toUpperCase(), formats.includes(f), enabled => setFormats(current => enabled ? [...current, f] : current.filter(x => x !== f))))),
              E('small', null, '使用当前聊天模型分析图层，文字识别结果需核对。')),
            operation === 'edit_image' && E('textarea', { value: prompt, maxLength: 12000, onChange: e => setPrompt(e.target.value), placeholder: '输入所有图片都需要做的修改', 'aria-label': '批量图片修改要求' }),
            ['layered_export','edit_image'].includes(operation) && budget(allowGeneration, setAllowGeneration, maximum, setMaximum, '允许调用图像引擎，可能消耗额度')),
          E('div', { className: 'ap-block' },
            button(busy === 'submit' ? '正在提交…' : submitLabel + (!folderMode && selectedCount ? ' · ' + selectedCount + ' 张' : ''), () => act('submit', selection.body),
              { className: 'ap-submit', disabled: !!busy || !!selection.error, title: selection.error }),
            selection.error && E('small', { role: 'status' }, selection.error),
            (folderMode || !!selectedCount) && E('small', { className: 'ap-outcome' }, benchIcon('down', 14),
              folderMode ? '结果保存在“画布自动任务”项目，完成后可点“展示项目”。' : '处理结果会放在画布原图下方，文件位置可在任务明细中查看。')),
          error && E('p', { className: 'ap-msg ap-error', role: 'alert' }, error),
          notice && E('p', { className: 'ap-msg', role: 'status' }, notice),
          E('div', { className: 'ap-queue', ref: queueRef },
            E('div', { className: 'ap-row ap-spread' }, E('span', { className: 'ap-label' }, props.project.sessionId ? '本聊天的任务' : '工作台任务'),
              jobs && E('small', null, jobs.length + ' 项')),
            offline && E('p', { className: 'ap-error', role: 'alert' }, '暂时无法读取进度，正在重试'),
            !offline && jobs === null && E('small', { role: 'status' }, '正在加载任务…'),
            jobs && !jobs.length && E('div', { className: 'ap-empty' }, benchIcon('tasks', 22),
              E('strong', null, '还没有后台任务'), E('small', null, '也可以在聊天中指定文件夹或选中图片批量处理。')),
            ordered && ordered.slice(0, limit).map(renderJob),
            jobs && jobs.length > limit && button('显示更多任务', () => setLimit(n => n + 10)))));
    }

    function AutomationDetails({ job, act, call, busy, names, button, check, budget }) {
      const E = React.createElement;
      const [detail, setDetail] = React.useState(Array.isArray(job.items) ? job : null);
      const [offline, setOffline] = React.useState(false);
      const [revision, setRevision] = React.useState(0);
      const [page, setPage] = React.useState(0);
      const [issuesOnly, setIssuesOnly] = React.useState(false);
      const [retryUnknown, setRetryUnknown] = React.useState(false);
      const [raiseBudget, setRaiseBudget] = React.useState(false);
      const [retryLimit, setRetryLimit] = React.useState(job.maxImageRequests || 10);
      const running = automationRunning(job);
      // 列表只传摘要。只在明细展开且宿主记录变化时取完整的逐项进度。
      React.useEffect(() => {
        const controller = new AbortController();
        call('job', { id: job.id }, controller.signal).then(result => {
          if (controller.signal.aborted) return;
          setDetail(result);
          setOffline(false);
        }).catch(() => { if (!controller.signal.aborted) setOffline(true); });
        return () => controller.abort();
      }, [job.id, job.updatedAt, job.status, job.progress, revision]);
      React.useEffect(() => {
        if (!running) return;
        setRaiseBudget(false); setRetryUnknown(false); setIssuesOnly(false); setPage(0);
      }, [running]);
      const items = detail?.items || [];
      const failures = items.filter(automationIssue).length;
      const listed = automationFiles(items, issuesOnly && failures > 0);
      const currentPage = Math.min(page, Math.max(0, Math.ceil(listed.length / 20) - 1));
      const unknown = items.some(i => i.requestState === 'unknown');
      const stale = !detail || offline || detail.status !== job.status || (job.updatedAt && detail.updatedAt < job.updatedAt);
      const canGenerate = ['layered_export', 'edit_image'].includes(job.operation);
      const used = Number(job.imageRequestsUsed || 0);
      const needsAllowance = job.operation === 'edit_image' && (!job.allowGeneration || used >= job.maxImageRequests);
      const budgetError = raiseBudget && (!validAutomationBudget(retryLimit) || Number(retryLimit) <= used);
      const retryDisabled = !!busy || stale || (unknown && !retryUnknown) || (needsAllowance && !raiseBudget) || !!budgetError;
      return E('div', { className: 'ap-detail' },
        E('div', { className: 'ap-row ap-spread' },
          E('strong', null, '任务明细'),
          failures > 0 && button('仅待核对 ' + failures, () => { setIssuesOnly(!issuesOnly); setPage(0); },
            { className: 'ap-filter', 'aria-pressed': issuesOnly }),
          button(benchIcon('refresh', 14), () => setRevision(n => n + 1), { title: '刷新明细', 'aria-label': '刷新明细' })),
        offline && E('small', { className: 'ap-error', role: 'alert' }, '明细更新失败，请点刷新重试。'),
        !offline && !detail && E('small', { role: 'status' }, '正在获取文件进度…'),
        canGenerate && E('small', null, '已使用图像请求　', used, ' / ', job.maxImageRequests),
        !running && job.status !== 'completed' && !stale && E(React.Fragment, null,
          unknown && check('已核对未知请求，接受重试可能重复消耗', retryUnknown, setRetryUnknown),
          canGenerate && budget(raiseBudget, setRaiseBudget, retryLimit, setRetryLimit, '允许图像生成并调整本任务上限'),
          needsAllowance && !raiseBudget && E('small', null, '重试改图需要允许图像生成并增加上限。'),
          budgetError && E('small', { className: 'ap-error' }, '上限应大于已用次数且不超过 10000。'),
          !raiseBudget && job.allowGeneration && used < job.maxImageRequests && E('small', null, '重试将沿用本任务剩余的图像请求额度。'),
          button('重试未完成项', () => act('resume', { id: job.id, retryUnknown: unknown && retryUnknown,
            ...(raiseBudget ? { allowGeneration: true, maxImageRequests: Number(retryLimit) } : {}) }),
            { className: 'ap-retry', disabled: retryDisabled, title: '已成功的结果会保留，仅继续处理未完成项' })),
        ...listed.slice(currentPage * 20, currentPage * 20 + 20).map(item => E('div', { key: item.id, className: 'ap-item', 'data-status': item.status },
          E('div', { className: 'ap-row' },
            E('strong', { title: item.path }, item.name),
            E('span', { className: 'ap-status', 'data-state': item.status },
              item.requestState === 'unknown' ? '请求结果未知' : names[item.status] || item.status)),
          automationIssue(item) && item.path && E('small', null, item.path),
          item.error && E('small', { className: 'ap-error' }, item.error),
          item.status === 'completed' && item.outputs?.some(file => file.kind === 'psd' && file.layers?.length) &&
            E('small', null, ...item.outputs.filter(file => file.kind === 'psd' && file.layers?.length).map(file =>
              file.layers.length + ' 个图层 · ' + file.layers.filter(layer => layer.nativeText).length + ' 个可编辑文字层')),
          item.status === 'completed' && item.warnings?.length > 0 && E('details', null,
            E('summary', null, '查看处理说明'), ...item.warnings.map((message, index) => E('small', { key:index }, String(message)))),
          item.outputs?.length > 0 && E('details', null, E('summary', null, '查看结果路径'),
            ...item.outputs.map((file, index) => E('small', { key: index }, file.path))),
          item.layeredTaskId && job.operation === 'layered_export' && button('核对图层与字体', () => act('review', { id: job.id, itemId: item.id }),
            { disabled: !!busy || running || stale }))),
        listed.length > 20 && E('div', { className: 'ap-pages' },
          button('上一页', () => setPage(currentPage - 1), { disabled: !currentPage }), (currentPage + 1) + ' / ' + Math.ceil(listed.length / 20),
          button('下一页', () => setPage(currentPage + 1), { disabled: (currentPage + 1) * 20 >= listed.length })),
        E('small', null, '项目位置　', job.project));
    }
