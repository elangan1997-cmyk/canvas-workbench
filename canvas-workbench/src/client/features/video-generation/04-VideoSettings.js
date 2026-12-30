    // Keep each visited form mounted until the window closes. In particular,
    // switching categories must not lose an unsaved key or fetch another one.
    function CanvasModelSettings({ category, onSelect, onClose, imageBusy, imageSaved, children, setup, setSetup, loadingImage, onAsk }) {
      const E = React.createElement;
      const dialog = React.useRef(null);
      const [visited, setVisited] = React.useState(() => new Set([category]));
      const [writing, setWriting] = React.useState(false);
      const cancelDelete = React.useRef(null);
      // Keep only category flags here. A provider key stays in its own field.
      const [dirty, setDirty] = React.useState({});
      const [discard, setDiscard] = React.useState(null);
      const mark = (id, value=true) => setDirty(v=>v[id]===value?v:{...v,[id]:value});
      React.useLayoutEffect(()=>{ if(setup?.category) mark(setup.category); },[setup]);
      React.useLayoutEffect(()=>{ if(imageSaved) mark('image',false); },[imageSaved]);
      const pendingChanges = id => dirty[id] ||
        !!dialog.current?.querySelector('.cw-setup[data-for="'+id+'"] input[type=password]')?.value;
      const guard = (ids, finish) => {
        const pending = ids.filter(pendingChanges);
        if (pending.length) setDiscard({ids:pending,finish});
        else finish();
      };
      const locked = imageBusy || writing;
      const close = () => {
        if (locked) return;
        if (discard) return setDiscard(null);
        if (cancelDelete.current) return cancelDelete.current();
        guard(Array.from(visited), onClose);
      };
      React.useLayoutEffect(() => {
        const element = dialog.current;
        if (!element.open) element.showModal();
        return () => element.close();
      }, []);
      React.useLayoutEffect(() => {
        if (!visited.has(category)) setVisited(new Set([...visited, category]));
      }, [category, visited]);
      React.useEffect(() => {
        // Canvas hotkeys are captured on the document.
        const escape = e => {
          if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
          e.preventDefault(); e.stopPropagation(); close();
        };
        window.addEventListener('keydown', escape, true);
        return () => window.removeEventListener('keydown', escape, true);
      });
      const groups = [
        ['image', 'assets', '图像', '图像生成与编辑'],
        ['video', 'film', '视频', '视频生成'],
        ['voice', 'mic', '音频', '语音合成与配音']
      ];
      const panel = (id, Component) => visited.has(id) && E(Component, {
        active: category === id, setWriting, cancelDelete, setup, setSetup,
        saved:()=>mark(id,false), back:fn=>dirty[id] ? guard([id],fn) : fn()
      });
      return E('dialog', { className:'cw-model-dialog', 'aria-label':'模型设置', ref:dialog,
        onChangeCapture:e=>{
          if(e.target.closest('.cvp-dialog fieldset,.dsh-canvas-engine-options,.dsh-canvas-engine-setup')) mark(category);
        },
        onCancel:e => { e.preventDefault(); close(); }, onKeyDown:e => e.stopPropagation() },
        E('style', null, videoModelSettingsCss + modelSetupCss),
        E('div', { className:'cw-model-head' },
          E('strong', null, '模型设置'),
          E('div', { className:'cw-model-nav', role:'group', 'aria-label':'模型类型' },
            groups.map(([id, icon, title, description]) => E('button', {
              type:'button', key:id, title:description + (dirty[id]?' · 有未保存的修改':''), 'aria-pressed':category === id,
              'data-edited':!!dirty[id],
              disabled:locked, onClick:() => { if (category !== id) onSelect(id); }
            }, benchIcon(icon, 16), title))),
          E('button', { className:'cw-model-close', type:'button', 'aria-label':'关闭模型设置',
            disabled:locked, onClick:close }, benchIcon('close', 17))),
        groups.map(([id]) => visited.has(id) && E(ModelSetupBar, {key:id,category:id,active:id===category,
          disabled:locked || id==='image' && loadingImage, dirty:dirty[id],
          onAsk:kind => Array.from(visited).some(pendingChanges)
            ? '还有未保存的设置。请先保存或取消修改，再切换到聊天。' : onAsk(kind),onFill:setSetup})),
        children(close),
        panel('video', VideoModelSettings),
        panel('voice', VoiceModelSettings),
        discard && E(WorkbenchDialog,{label:'放弃未保存的修改',className:'cw-discard',onClose:()=>setDiscard(null)},
          E('h2',null,'还有未保存的修改'),
          E('p',null,groups.filter(([id])=>discard.ids.includes(id)).map(g=>g[2]).join('、')+
            '设置有改动。放弃后，本次填写的内容会丢失，已保存的配置会保留。'),
          E('footer',null,E('button',{onClick:()=>setDiscard(null)},'继续编辑'),
            E('button',{onClick:()=>{
              discard.ids.forEach(id=>mark(id,false));
              setDiscard(null); discard.finish();
            }},'放弃修改'))));
    }
    function useModelPanel(active, busy, deleting, setDeleting, setWriting, cancelDelete) {
      React.useLayoutEffect(() => {
        if (!active) return;
        setWriting(busy);
        cancelDelete.current = deleting ? () => setDeleting(null) : null;
        return () => { cancelDelete.current = null; };
      }, [active, busy, deleting, setDeleting, setWriting, cancelDelete]);
    }

    // A key pasted on its own belongs to the form the user is looking at.
    // Agent suggestions always start a fresh profile with no password.
    function useSuggestedProfile({active, setup, setSetup, config, busy, draft, keyField, setNotice, begin}) {
      const pendingKey = React.useRef(null);
      React.useLayoutEffect(() => {
        if (!active || !setup || !config || busy) return;
        pendingKey.current = setup.apiKey || '';
        if (keyOnlySetup(setup) && draft) setNotice({text:'已填入密钥，请核对服务地址并保存。'});
        else begin(setup);
        setSetup(null);
      }, [active, setup, config, busy]);
      React.useLayoutEffect(() => {
        if (setup || !draft || pendingKey.current === null || !keyField.current) return;
        keyField.current.value = pendingKey.current;
        pendingKey.current = null;
      }, [setup, draft]);
    }
    // Focus the actual missing field, including fields outside a short window's
    // scroll area. The alert is also its description for keyboard/screen readers.
    function useProfileField(category, notice, active) {
      const invalid = React.useRef(null);
      React.useLayoutEffect(() => {
        if (!active || !notice?.field) return;
        const control=invalid.current?.querySelector('[aria-invalid=true]');
        control?.focus({preventScroll:true});
        control?.scrollIntoView({block:'nearest'});
      }, [notice,active]);
      return (label, input, hint) => React.createElement('label', { className:'cvp-field',ref:label===notice?.field?invalid:null },
        React.createElement('span', null, label),
        label === notice?.field ? React.cloneElement(input, {
          'aria-invalid':true,'aria-describedby':'cw-'+category+'-notice'
        }) : input,
        hint && React.createElement('small', null, hint));
    }
    function VideoModelSettings({ active, setWriting, cancelDelete, setup, setSetup, saved, back }) {
      const E = React.createElement;
      const keyField = React.useRef(null), pending = React.useRef(null);
      const [config, setConfig] = React.useState(null), [draft, setDraft] = React.useState(null);
      const [busy, setBusy] = React.useState('load'), [notice, setNotice] = React.useState(null);
      const [deleting, setDeleting] = React.useState(null), [makeDefault, setMakeDefault] = React.useState(false);
      const ark = 'https://ark.cn-beijing.volces.com/api/v3';
      const preset = protocol => ({ protocol, baseUrl: protocol === 'ark' ? ark : '' });
      const current = draft?.id && config?.models.find(m => m.id === draft.id);
      const keepKey = current?.hasKey && current.protocol === draft.protocol && current.baseUrl.replace(/\/+$/, '') === draft.baseUrl.trim().replace(/\/+$/, '');
      const writing = !!busy && !['test', 'load'].includes(busy);
      useModelPanel(active, writing, deleting, setDeleting, setWriting, cancelDelete);
      useSuggestedProfile({active, setup: setup?.category === 'video' ? setup : null, setSetup, config, busy, draft, keyField, setNotice,
        begin: data => {
          setDeleting(null);
          setDraft({...preset(data.protocol), baseUrl:data.baseUrl, name:'', model:data.model});
          setMakeDefault(false);
          setNotice({text:data.apiKey && !data.baseUrl ? '已填入密钥，请确认协议并补充服务地址和模型 ID。' :
            '已预填视频 API，请核对协议、服务地址和模型 ID，' + (data.apiKey ? '' : '填写密钥后') + '保存模型。'});
        }});
      const request = async (action, params = {}) => {
        if (pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(action); setNotice(null);
        try {
          const response = await fetch('/dsh-canvas/video-settings', {
            signal: controller.signal, cache: 'no-store',
            ...(action === 'load' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action, ...params }) })
          });
          const data = await response.json();
          if (controller.signal.aborted) return;
          if (!response.ok || !data?.ok) {
            setNotice({ error: true, text: data?.error || '视频模型设置暂时不可用，请稍后重试。' });
            return;
          }
          if (action === 'test') {
            setNotice({ text: data.message || '已连接到服务，未提交生成任务。' });
            return;
          }
          if (!Array.isArray(data.models)) throw new Error();
          setConfig({ models: data.models, defaultModelId: data.defaultModelId || 'local' });
          setDraft(null); setDeleting(null);
          if (action==='save') saved();
          if (action !== 'load') {
            window.dispatchEvent(new Event('dsh-canvas:video-settings-changed'));
            setNotice({ text: action === 'delete' ? '已移除模型，保留项目中的视频。' :
              action === 'default' ? '已更新默认模型。' : '模型已保存，可在视频节点中选择。' });
          }
        } catch {
          if (!controller.signal.aborted) setNotice({ error: true, text: '无法访问视频模型设置。请确认 DSH 已加载新版工作台。' });
        } finally {
          if (pending.current === controller) { pending.current = null; setBusy(''); }
        }
      };
      React.useEffect(() => {
        void request('load');
        return () => { pending.current?.abort(); pending.current = null; };
      }, []);
      const edit = item => {
        setNotice(null); setDeleting(null);
        setDraft(item || { ...preset('ark'), name: '', model: '' });
        setMakeDefault(item ? item.id === config.defaultModelId : !config.models.length);
      };
      const update = patch => { setNotice(null); setDraft(v => ({ ...v, ...patch })); };
      const submit = action => {
        const apiKey = keyField.current?.value.trim();
        const { id, version, protocol } = draft;
        const model = draft.model.trim(), name = draft.name.trim() || model, baseUrl = draft.baseUrl.trim().replace(/\/+$/, '');
        const fail = (field,text) => setNotice({error:true,field,text});
        if (!baseUrl) return fail('API 地址','请填写服务地址。');
        if (!model) return fail('模型 ID','请填写服务商提供的模型 ID。');
        if (name.length>80) return fail('显示名称','请另填一个 80 字以内的显示名称。');
        if (!apiKey && !keepKey) return fail('API Key',current?.hasKey ? '服务地址或协议已更改，请重新输入 API Key。' : '请填写 API Key。');
        void request(action, { model: { ...(id ? { id, version } : {}), protocol, model, name, baseUrl, ...(apiKey ? { apiKey } : {}) },
          ...(action === 'save' ? { makeDefault } : {}) });
      };
      const button = (title, fn, cls = '', icon, extra = {}) => E('button', {
        type: 'button', className: cls, onClick: fn, disabled: !!busy, ...extra
      }, icon && benchIcon(icon, 16), title);
      const row = profile => {
        const local = profile.id === 'local';
        const chosen = config.defaultModelId === profile.id;
        const remove = deleting === profile.id;
        return E('div', { className: 'cvp-row', key: profile.id },
          E('span', { className: 'cvp-glyph' }, benchIcon(local ? 'tools' : 'film', 19)),
          E('div', { className: 'cvp-summary' },
            E('div', { className: 'cvp-name' }, E('strong', { title: profile.name }, profile.name), chosen && E('em', null, '默认')),
            E('small', null, local ? 'AI 生成需启动 ComfyUI。仅用图片做运镜可直接本地导出。' :
              profile.protocol === 'ark' ? '火山方舟' : 'OpenAI Videos 兼容'),
            !local && E('small', { title: profile.model }, profile.model)),
          !remove && E('div', { className: 'cvp-actions' },
            !chosen && button('设为默认', () => request('default', { id: profile.id }), '', null, { 'aria-label': '将' + profile.name + '设为默认' }),
            !local && button('编辑', () => edit(profile), '', null, { 'aria-label': '编辑' + profile.name }),
            !local && button(null, () => {setNotice(null); setDeleting(profile.id);}, 'cvp-icon cvp-danger', 'trash', { 'aria-label': '删除' + profile.name, title: '删除模型' })),
          remove && E('div', { className: 'cvp-remove' },
            E('span', null, '移除配置和密钥？已生成的视频将保留。'),
            E('div', { className: 'cvp-actions' }, button('取消', () => setDeleting(null)),
              button('确认删除', () => request('delete', { id: profile.id }), 'cvp-danger'))));
      };
      const field = useProfileField('video',notice,active);
      const form = () => E('fieldset', { disabled: !!busy },
        E('div', { className: 'cvp-split' },
          field('接口协议', E('select', { value: draft.protocol, 'aria-label': '接口协议', onChange: e => {
            if (draft.baseUrl && keyField.current) keyField.current.value = '';
            update({ ...preset(e.target.value), model: '' });
          } }, E('option', { value: 'ark' }, '火山方舟 · Seedance'), E('option', { value: 'openai' }, 'OpenAI Videos 兼容'))),
          field('显示名称', E('input', { placeholder: '留空使用模型 ID', value: draft.name, maxLength: 80, onChange: e => update({ name: e.target.value }) }))),
        field('API 地址', E('input', { placeholder: 'https://…/v1', spellCheck: false, autoComplete: 'off', value: draft.baseUrl,
          onFocus:e => { e.target.dataset.originalUrl = draft.baseUrl.trim(); },
          onChange: e => { if (e.target.dataset.originalUrl && keyField.current) keyField.current.value = ''; update({ baseUrl: e.target.value }); } }),
          '填写基础地址，工作台会自动追加 ' + (draft.protocol === 'ark' ? '/contents/generations/tasks' : '/videos')),
        field('模型 ID', E('input', { placeholder: draft.protocol === 'ark' ? '模型名称或推理接入点 ID' : '输入网关提供的模型 ID',
          value: draft.model, maxLength: 160, spellCheck: false, autoComplete: 'off', onChange: e => update({ model: e.target.value }) })),
        field('API Key', E('input', { ref: keyField, type: 'password', maxLength: 4096, placeholder: keepKey ? '已保存，留空沿用原密钥' : '请输入服务商的密钥',
          spellCheck: false, autoComplete: 'new-password', onChange: () => setNotice(null) })),
        E('label', { className: 'cvp-check' }, E('input', { type: 'checkbox', checked: makeDefault,
          disabled: draft.id === config.defaultModelId, onChange: e => {setMakeDefault(e.target.checked); setNotice(null);} }), '设为默认视频模型'),
        E('small', null, '保存不会生成视频。使用 API 时会向服务商发送首帧和提示词，可能产生费用。'));
      return E('section', { className:'cvp-dialog', hidden:!active, 'aria-label':'视频模型设置' },
        E('div', { className:'cvp-head' },
          E('div', { className: 'cvp-name' }, draft && button(null, () => back(()=>{setDraft(null); setNotice(null);}), 'cvp-icon', 'left', { 'aria-label': '返回模型列表' }),
            E('strong', null, !draft ? '视频模型设置' : draft.id ? '编辑视频模型' : '添加视频模型'))),
        E('div', { className: 'cvp-scroll', key: draft ? 'edit' : 'models' }, !config
          ? busy && E('small', null, '正在读取模型设置…') : draft ? form() :
          E(React.Fragment, null,
            E('p', null, '在这里连接服务。新建视频节点会使用默认模型，生成参数在节点上选择。'),
            row({ id: 'local', name: '本机 ComfyUI' }),
            config.models.map(row),
            !config.models.length && E('p', { className: 'cvp-tip' }, '可接入火山方舟 Seedance 或兼容 OpenAI Videos 的服务。'))),
        notice && E('div', { id:'cw-video-notice',role: notice.error ? 'alert' : 'status', className: 'cvp-notice' }, notice.text),
        E('div', { className: 'cvp-foot' }, !config
          ? !busy && button('重试', () => request('load'), 'cvp-primary', 'refresh')
          : draft ? E(React.Fragment, null,
            E('small', null, '检测仅请求列表，不生成视频。'),
            button(busy === 'test' ? '检测中…' : '检测连接', () => submit('test'), 'cvp-secondary'),
            button(busy === 'save' ? '保存中…' : '保存模型', () => submit('save'), 'cvp-primary'))
          : button('添加视频模型', () => edit(), 'cvp-primary', 'plus')));
    }

    const videoModelSettingsCss = `
.cvp-dialog{--vp-paper:#fff;--vp-ink:#222936;--vp-muted:#636c7e;--vp-edge:#dfe3ec;--vp-soft:#f4f6fa;--vp-blue:#3856cc;--vp-tint:#eef2ff;--vp-red:#b72e41;--vp-ok:#137555;color-scheme:light;box-sizing:border-box;min-height:0;overflow:hidden;background:var(--vp-paper);color:var(--vp-ink);font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;container:cvprefs / inline-size}
.cvp-dialog:not([hidden]){display:flex;flex-direction:column}
.cw-model-dialog [hidden]{display:none!important}
[data-ds-dark-theme] .cvp-dialog:not([data-video-theme=light] *),[data-video-theme=dark] .cvp-dialog{--vp-paper:#232429;--vp-ink:#eff0f6;--vp-muted:#afb3c0;--vp-edge:#3e4049;--vp-soft:#1b1c20;--vp-blue:#a6baff;--vp-tint:#313852;--vp-red:#ff9ca8;--vp-ok:#81d7b5;color-scheme:dark}
.cvp-dialog *{box-sizing:border-box}
.cvp-dialog :is(.cvp-head,.cvp-foot,.cvp-name,.cvp-row,.cvp-check,.cvp-actions,.cvp-remove){display:flex;align-items:center;gap:9px}
.cvp-dialog .cvp-head,.cvp-dialog .cvp-foot{flex:none;justify-content:space-between;padding:13px 19px;flex-wrap:wrap}
.cvp-dialog .cvp-head{font-size:15px;padding-bottom:0}
.cvp-dialog .cvp-foot{border-top:1px solid var(--vp-edge);justify-content:flex-end}
.cvp-dialog .cvp-foot small{margin-right:auto}
.cvp-dialog .cvp-scroll{overflow:auto;min-height:0;padding:17px 21px;overscroll-behavior:contain;scrollbar-width:thin}
.cvp-dialog .cvp-row{border-top:1px solid var(--vp-edge);padding:15px 0;flex-wrap:wrap}
.cvp-dialog .cvp-row:last-child{padding-bottom:2px}
.cvp-dialog .cvp-glyph{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:var(--vp-tint);color:var(--vp-blue)}
.cvp-dialog .cvp-summary{min-width:110px;flex:1}
.cvp-dialog .cvp-name strong,.cvp-dialog .cvp-summary small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cvp-dialog .cvp-summary small:not([title]){white-space:normal}
.cvp-dialog .cvp-name strong{font-weight:600}
.cvp-dialog .cvp-name em{font:500 11px/1.7 -apple-system,"PingFang SC",sans-serif;flex:none;background:var(--vp-tint);color:var(--vp-blue);padding:0 7px;border-radius:6px}
.cvp-dialog .cvp-actions{margin-left:auto;gap:3px}
.cvp-dialog p{margin:0 0 15px;font:inherit;color:var(--vp-muted)}
.cvp-dialog p.cvp-tip{background:var(--vp-soft);border-radius:10px;padding:13px 15px;margin:0}
.cvp-dialog small{display:block;font-size:12px;line-height:1.55;color:var(--vp-muted);overflow-wrap:anywhere}
.cvp-dialog button{display:inline-flex;justify-content:center;align-items:center;gap:5px;cursor:pointer;color:var(--vp-ink);font:500 13px/1.2 -apple-system,"PingFang SC",sans-serif;border:1px solid transparent;border-radius:9px;background:transparent;min-height:32px;padding:5px 9px;white-space:nowrap}
.cvp-dialog .cvp-icon{width:32px;padding:0;color:var(--vp-muted)}
.cvp-dialog button:hover:enabled,.cvp-dialog button[aria-pressed=true]{color:var(--vp-blue);background:var(--vp-tint)}
.cvp-dialog button.cvp-danger:hover:enabled,.cvp-dialog .cvp-remove{color:var(--vp-red)}
.cvp-dialog .cvp-remove{justify-content:space-between;flex-wrap:wrap;width:100%;font-size:12px}
.cvp-dialog .cvp-remove .cvp-danger{color:var(--vp-red);border-color:currentColor}
.cvp-dialog .cvp-primary,.cvp-dialog .cvp-secondary{min-height:35px;padding-inline:15px;border-color:var(--vp-edge)}
.cvp-dialog button.cvp-primary{color:#fff;background:#425edf;border-color:transparent}
.cvp-dialog button.cvp-primary:hover:enabled{background:#314fcf;color:#fff}
.cvp-dialog :is(button,input,select):disabled{cursor:default;opacity:.6}
.cvp-dialog :is(input,select,button,summary):focus-visible{outline:2px solid var(--vp-blue);outline-offset:1px}
.cvp-dialog fieldset{border:0;padding:0;margin:0;display:grid;gap:13px;min-width:0}
.cvp-dialog .cvp-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.cvp-dialog .cvp-field{display:grid;gap:5px;font-size:13px;min-width:0}
.cvp-dialog .cvp-field :is(input,select){min-width:0;width:100%;height:36px;appearance:auto;font:inherit;padding:0 10px;border:1px solid var(--vp-edge);border-radius:9px;background:var(--vp-soft);color:var(--vp-ink);user-select:text}
.cvp-dialog .cvp-field input::placeholder{color:var(--vp-muted);opacity:.82}
.cvp-dialog .cvp-check{cursor:pointer;width:max-content;max-width:100%}
.cvp-dialog .cvp-check input{width:15px;height:15px;margin:0;accent-color:#425edf}
.cvp-dialog .cvp-notice{flex:none;color:var(--vp-ok);font-size:13px;line-height:1.5;padding:10px 20px;max-height:18vh;overflow:auto;overflow-wrap:anywhere}
.cvp-dialog .cvp-notice[role=alert]{color:var(--vp-red)}
.cvp-dialog .cvp-field [aria-invalid=true]{outline:2px solid var(--vp-red);outline-offset:1px;scroll-margin-block:24px}
@media(max-height:710px){
 .cvp-dialog fieldset{gap:9px}
 .cvp-dialog .cvp-scroll{padding-block:10px}
 .cvp-dialog .cvp-head,.cvp-dialog .cvp-foot,.cvp-dialog .cvp-notice{padding-block:7px}
 .cvp-dialog .cvp-field{gap:3px}
}
@container cvprefs (max-width:450px){
 .cvp-dialog .cvp-scroll{padding:14px}
 .cvp-dialog .cvp-foot,.cvp-dialog .cvp-head{padding:10px 14px}
 .cvp-dialog .cvp-foot small{width:100%}
 .cvp-dialog .cvp-split:first-child{grid-template-columns:minmax(0,1fr)}
 .cvp-dialog .cvp-actions{justify-content:flex-end}
}
`;

    // Saving a voice profile is a local operation. Only the canvas initiates speech.
    function VoiceModelSettings({ active, setWriting, cancelDelete, setup, setSetup, saved, back }) {
      const E = React.createElement;
      const keyField = React.useRef(null), pending = React.useRef(null);
      const [config, setConfig] = React.useState(null), [draft, setDraft] = React.useState(null);
      const [busy, setBusy] = React.useState('load'), [notice, setNotice] = React.useState(null);
      const [deleting, setDeleting] = React.useState(''), [makeDefault, setMakeDefault] = React.useState(false);
      const writing = !!busy && busy !== 'load';
      useModelPanel(active, writing, deleting, setDeleting, setWriting, cancelDelete);
      useSuggestedProfile({active, setup: setup?.category === 'voice' ? setup : null, setSetup, config, busy, draft, keyField, setNotice,
        begin: data => {
          setDeleting('');
          setDraft({name:'',baseUrl:data.baseUrl,model:data.model,voiceText:data.voice,defaultVoice:data.voice,defaultSpeed:1});
          setMakeDefault(false);
          setNotice({text:data.apiKey && !data.baseUrl ? '已填入密钥，请补充服务地址、模型和音色 ID。' :
            '已预填配音 API，请核对服务地址、模型和音色 ID，' + (data.apiKey ? '' : '填写密钥后') + '保存模型。'});
        }});
      const fail = (text,field) => setNotice({ error: true, text,field });
      const request = async (action, params = {}) => {
        if (pending.current) return;
        const ctrl = new AbortController();
        pending.current = ctrl;
        setBusy(action); setNotice(null);
        try {
          const response = await fetch('/dsh-canvas/voice-settings', {
            signal: ctrl.signal, cache: 'no-store',
            ...(action === 'load' ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action, ...params }) })
          });
          const data = await response.json();
          if (ctrl.signal.aborted) return;
          if (!response.ok || !data?.ok) return fail(data?.error || '配音模型设置暂时不可用，请稍后重试。');
          if (!Array.isArray(data.models) || !data.local) throw new Error();
          setConfig(data); setDraft(null); setDeleting('');
          if (action==='save') saved();
          if (action !== 'load') {
            window.dispatchEvent(new Event('dsh-canvas:voice-settings-changed'));
            setNotice({ text: action === 'delete' ? '已删除配置，已生成的配音会保留。' :
              action === 'default' ? '已更新默认配音模型。' : '配音模型已保存，可回到视频画布试听。' });
          }
        } catch {
          if (!ctrl.signal.aborted) fail('无法读取或更新配音设置，请检查工作台服务后重试。');
        } finally {
          if (pending.current === ctrl) { pending.current = null; setBusy(''); }
        }
      };
      React.useEffect(() => {
        void request('load');
        return () => { pending.current?.abort(); pending.current = null; };
      }, []);
      const edit = item => {
        setNotice(null); setDeleting('');
        setDraft(item ? { ...item, voiceText: item.voices.join('\n') } :
          { name: '', baseUrl: '', model: '', voiceText: '', defaultVoice: '', defaultSpeed: 1 });
        setMakeDefault(!!item && item.id === config.defaultModelId);
      };
      const update = patch => { setNotice(null); setDraft(v => ({ ...v, ...patch })); };
      const current = draft?.id && config?.models.find(m => m.id === draft.id);
      const normalize = value => value.trim().replace(/\/+$/, '');
      const keepKey = current?.hasKey && normalize(current.baseUrl) === normalize(draft.baseUrl);
      const voices = draft ? [...new Set(draft.voiceText.split(/[\r\n,，、;；]+/).map(v => v.trim()).filter(Boolean))] : [];
      const defaultVoice = voices.includes(draft?.defaultVoice) ? draft.defaultVoice : voices[0] || '';
      const submit = () => {
        const { id, version } = draft, apiKey = keyField.current?.value.trim();
        const baseUrl = normalize(draft.baseUrl), model = draft.model.trim(), name = draft.name.trim() || model;
        const defaultSpeed = Number(draft.defaultSpeed);
        if (!baseUrl || /\/audio\/speech$/i.test(baseUrl)) return fail('请填写 API 基础地址，省略末尾的 /audio/speech。','API 地址');
        if (!model) return fail('请填写服务商提供的模型 ID。','模型 ID');
        if (name.length > 80) return fail('请另填一个 80 字以内的显示名称。','显示名称');
        if (!keepKey && !apiKey) return fail(current?.hasKey ? '服务地址已更改，请重新填写 API Key。' : '请填写 API Key。','API Key');
        if (!voices.length || voices.length > 48 || voices.some(v => v.length > 100)) return fail('请填写 1 至 48 个音色 ID，每个最多 100 字。','音色 ID');
        if (!Number.isFinite(defaultSpeed) || defaultSpeed < .5 || defaultSpeed > 2) return fail('默认语速范围为 0.5 至 2 倍。','默认语速（0.5–2 倍）');
        void request('save', { model: { ...(id ? { id, version } : {}), name, baseUrl, model, voices, defaultVoice, defaultSpeed,
          ...(apiKey ? { apiKey } : {}) }, makeDefault });
      };
      const button = (text, fn, cls = '', icon, props = {}) => E('button', {
        type:'button', className: cls, disabled: !!busy, onClick: fn, ...props
      }, icon && benchIcon(icon, 16), text);
      const row = profile => {
        const { id, version, name, defaultVoice, defaultSpeed } = profile;
        const local = id === 'local', chosen = config.defaultModelId === id;
        return E('div', { className:'cvp-row', key:id },
          E('span', { className:'cvp-glyph' }, benchIcon(local ? 'tools' : 'mic', 19)),
          E('div', { className:'cvp-summary' },
            E('div', { className:'cvp-name' }, E('strong', { title:name }, name), chosen && E('em', null, '默认')),
            E('small', null, defaultVoice ? defaultVoice + ' · ' + defaultSpeed + '× · ' + profile.voices.length + ' 个音色' : '本机暂无可用音色'),
            E('small', { title:profile.model }, local ? '使用系统语音' : profile.model)),
          deleting !== id ? E('div', { className:'cvp-actions' },
            !chosen && button('设为默认', () => request('default', { id, version }), '', null, { 'aria-label':'将' + name + '设为默认' }),
            !local && button('编辑', () => edit(profile), '', null, { 'aria-label':'编辑' + name }),
            !local && button(null, () => {setNotice(null); setDeleting(id);}, 'cvp-icon cvp-danger', 'trash', { 'aria-label':'删除' + name, title:'删除配音模型' }))
          : E('div', { className:'cvp-remove' }, E('span', null, '删除模型配置和密钥？已生成的配音会保留。'),
            E('div', { className:'cvp-actions' }, button('取消', () => setDeleting('')),
              button('确认删除', () => request('delete', { id, version }), 'cvp-danger'))));
      };
      const field = useProfileField('voice',notice,active);
      const form = () => E('fieldset', { disabled: !!busy },
        E('div', { className:'cvp-split' },
          field('显示名称', E('input', { value:draft.name, maxLength:80, placeholder:'留空使用模型 ID', onChange:e => update({ name:e.target.value }) })),
          field('模型 ID', E('input', { value:draft.model, maxLength:160, spellCheck:false, autoComplete:'off',
            placeholder:'服务商提供的配音模型 ID', onChange:e => update({ model:e.target.value }) }))),
        field('API 地址', E('input', { value:draft.baseUrl, placeholder:'https://api.openai.com/v1', spellCheck:false, autoComplete:'off',
          onFocus:e => { e.target.dataset.originalUrl = draft.baseUrl.trim(); },
          onChange:e => { if (e.target.dataset.originalUrl && keyField.current) keyField.current.value = ''; update({ baseUrl:e.target.value }); } }),
          '填写兼容 OpenAI 语音合成的基础地址，工作台会自动追加 /audio/speech。'),
        field('API Key', E('input', { type:'password', ref:keyField, maxLength:4096, autoComplete:'new-password', spellCheck:false,
          placeholder:keepKey ? '已保存，留空沿用原密钥' : '请输入服务商的密钥', onChange:() => setNotice(null) })),
        field('音色 ID', E('textarea', { className:'cvp-voices', value:draft.voiceText, rows:3, spellCheck:false,
          placeholder:'每行一个，或用逗号分隔', onChange:e => update({ voiceText:e.target.value }) }),
          '按服务商提供的 ID 填写，最多 48 个。音色名称中的空格会保留。'),
        E('div', { className:'cvp-split' },
          field('默认音色', E('select', { value:defaultVoice, disabled:!voices.length, onChange:e => update({ defaultVoice:e.target.value }) },
            !voices.length && E('option', {value:''}, '请先填写音色 ID'),
            voices.map(v => E('option', {key:v, value:v}, v)))),
          field('默认语速（0.5–2 倍）', E('input', { type:'number', min:0.5, max:2, step:'any', value:draft.defaultSpeed,
            onChange:e => update({ defaultSpeed:e.target.value }) }))),
        E('label', { className:'cvp-check' }, E('input', { type:'checkbox', checked:makeDefault, disabled:draft.id === config.defaultModelId,
          onChange:e => setMakeDefault(e.target.checked) }), '设为默认配音模型'),
        E('small', null, '保存只更新配置。使用 API 试听或配音会向服务商发送文案，可能产生费用。'));
      return E('section', { className:'cvp-dialog', hidden:!active, 'aria-label':'配音模型设置' },
        E('div', { className:'cvp-head' },
          E('div', { className:'cvp-name' }, draft && button(null, () => back(()=>{setDraft(null);setNotice(null);}), 'cvp-icon', 'left', { 'aria-label':'返回配音模型列表' }),
            E('strong', null, draft ? draft.id ? '编辑配音模型' : '添加配音模型' : '配音模型设置'))),
        E('div', { className:'cvp-scroll', key:draft ? 'edit' : 'models' },
          !config ? busy && E('small', null, '正在读取配音设置…') : draft ? form() : E(React.Fragment, null,
            E('p', null, '使用系统语音或接入语音合成 API。可在视频画布中选择音色、调整语速并试听。'),
            row(config.local), config.models.map(row))),
        notice && E('div', { id:'cw-voice-notice',className:'cvp-notice', role:notice.error ? 'alert' : 'status' }, notice.text),
        E('div', { className:'cvp-foot' }, !config ? !busy && button('重试', () => request('load'), 'cvp-primary', 'refresh')
          : draft ? button(busy === 'save' ? '保存中…' : '保存模型', submit, 'cvp-primary')
          : button('添加配音模型', () => edit(), 'cvp-primary', 'plus')));
    }
