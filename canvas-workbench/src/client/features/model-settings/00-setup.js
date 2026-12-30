    const modelSetupLabels = {image:'图像', video:'视频', voice:'配音'};
    function modelSetupPrompt(category) {
      return '帮我配置画布的' + modelSetupLabels[category] + ' API。请用画布工具 model_setup 预填设置。' +
        '如果缺少服务地址、模型 ID' + (category === 'voice' ? ' 或音色 ID' : '') + '，请问我。密钥我会在本机填写，请勿索取。';
    }

    // Parse a pasted snippet locally. Only labelled values, a URL and known
    // credential forms are recognized. Never send pasted text to the Agent.
    function parseCanvasModelPaste(text, category) {
      const raw = text.trim();
      if (!raw || raw.length > 16384) throw new Error('请粘贴一组 API 配置，最多 16384 个字符。');
      const values = (pattern, index = 1) => {
        const found = [...new Set(Array.from(raw.matchAll(pattern), match => match[index]))];
        if (found.length > 1) throw new Error('检测到多组参数，请每次只粘贴一组配置。');
        return found[0] || '';
      };
      const baseUrl = values(/(https?:\/\/[^\s"'，,；;。<>)}\]]+)/gi);
      const model = values(/(?:\b(?:[a-z]+_)*model(?:[_ -]?id)?\b|模型(?:名称|名|[ ]*ID)?|接入点(?:[ ]*ID)?)["']?\s*(?:[:=：是为]|\s)\s*["']?([a-z0-9._:/-]+)/gi);
      const voice = values(/(?:\bvoice(?:[_ -]?id)?\b|音色(?:[ ]*ID)?)["']?\s*(?:[:=：是为]|\s)\s*["']?([^\s"'，,；;。}\]]+)/gi);
      const labelled = values(/(?:\b(?:[a-z]+_)*(?:api[_ -]?key|token|key)\b|密钥|令牌|Bearer)["']?\s*(?:[:=：]|\s)\s*["']?([^\s"'，,；;}\]]+)/gi);
      const token = values(/(?:^|[\s"'=:：，,])((?:sk-|ark-|AIza)[a-z0-9._-]{6,})/gi);
      if (labelled && token && labelled !== token) throw new Error('检测到多把密钥，请只粘贴一组配置。');
      const apiKey = labelled || token || (!baseUrl && !model && !voice && /^[\x21-\x7e]{8,4096}$/.test(raw) ? raw : '');
      if (apiKey && (!/^[\x21-\x7e]{1,4096}$/.test(apiKey) ||
          [baseUrl,model,voice].some(s => s && (s === apiKey || apiKey.length >= 6 && s.includes(apiKey))))) {
        throw new Error('密钥格式有误，请单独填写 API Key。');
      }
      const publicText = apiKey ? raw.replaceAll(apiKey, '') : raw;
      const protocol = category === 'video' && !/\/videos\/?$/i.test(baseUrl) &&
        (/火山方舟|(?:^|\s)ark(?:\s|$)|\bprotocol["']?\s*[:=]\s*["']?ark\b/i.test(publicText) ||
          !baseUrl && /seedance/i.test(model)) ? 'ark' : undefined;
      const proposal = canvasModelProposal({category, baseUrl, model, voice, protocol});
      if (!proposal.baseUrl && !model && !apiKey && !voice) throw new Error('未识别出配置。请粘贴服务商提供的地址、模型 ID 或 API Key。');
      return {...proposal, apiKey};
    }

    function keyOnlySetup(data) {
      return !!data.apiKey && !data.baseUrl && !data.model && !data.voice;
    }

    function ModelSetupBar({category, active, disabled, dirty, onAsk, onFill}) {
      const E = React.createElement, input = React.useRef(null);
      const [open, setOpen] = React.useState(false), [error, setError] = React.useState('');
      const [replacing, setReplacing] = React.useState(false);
      const reset = () => { setReplacing(false); setError(''); };
      const fill = (confirmed = false) => {
        try {
          const data = parseCanvasModelPaste(input.current.value, category);
          if (dirty && !keyOnlySetup(data) && !confirmed) {
            setError('填入整组配置会替换当前表单中未保存的内容。要保留原内容，请取消粘贴。');
            setReplacing(true);
            return;
          }
          input.current.value = '';
          onFill(data);
          setOpen(false); reset();
        } catch (err) { setError(err.message); }
      };
      const ask = () => {
        try {
          const result = onAsk(category);
          if (result === true) return;
          if (typeof result === 'string') { setError(result); return; }
          setError('当前聊天已有草稿或输入框不可用。可在聊天中直接说“帮我配置' + modelSetupLabels[category] + ' API”。');
        } catch { setError('当前聊天不可用，请使用本机粘贴配置。'); }
      };
      return E('section', {className:'cw-setup','data-for':category,hidden:!active,'aria-label':'API 配置助手'},
        E('div', {className:'cw-setup-actions'},
          E('button', {type:'button',disabled:disabled || open,onClick:ask,title:'把配置请求放入聊天输入框，确认后再发送'}, benchIcon('spark',16),'让 Agent 配置'),
          E('span', null, '只发服务信息，密钥在本机填写'),
          E('button', {type:'button',disabled,'aria-expanded':open,onClick:()=>{reset();setOpen(!open);}},
            open ? '取消粘贴' : '粘贴 API 配置', benchIcon(open?'up':'down',14))),
        open && E('div',{className:'cw-setup-local'},
          E('small',null,'可粘贴地址、模型 ID、API Key' + (category==='voice'?' 和音色 ID':'') + '，支持整段 JSON 或环境变量。仅在本机识别。'),
          E('div',{className:'cw-setup-actions'},
            E('input',{ref:input,type:'password', autoFocus:true, disabled, autoComplete:'new-password', spellCheck:false,
              'aria-label':'粘贴服务商配置',placeholder:'粘贴一组 API 信息或密钥',
              onInput:reset,
              onPaste:e=>{const text=e.clipboardData.getData('text/plain');if(text){e.preventDefault();reset();e.currentTarget.value=text.replace(/[\r\n]+/g,' ');}},
              onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();fill();}}}),
            E('button',{type:'button',disabled,onClick:()=>fill(replacing)},replacing ? '替换当前填写' : '填入设置'))),
        error && E('small',{role:'alert'},error));
    }

    const modelSetupCss = `
.cw-setup{flex:none;box-sizing:border-box;padding:9px 19px;background:var(--cw-soft);border-bottom:1px solid var(--cw-edge);max-height:32dvh;overflow:auto}
.cw-setup-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.cw-setup-actions button{display:inline-flex;align-items:center;gap:5px;min-height:30px;padding:4px 8px;border:0;border-radius:8px;cursor:pointer;color:var(--cw-blue);background:none;font:550 13px/1.4 -apple-system,"PingFang SC",sans-serif}
.cw-setup-actions button:last-child{margin-left:auto}
.cw-setup-actions button:enabled:hover{background:var(--cw-hover)}
.cw-setup-actions button:disabled{opacity:.55;cursor:default}
.cw-setup-actions span,.cw-setup small{color:var(--cw-muted);font-size:12px}
.cw-setup small{display:block;margin:5px 0 7px}
.cw-setup small[role=alert]{color:light-dark(#ad273d,#ffabb7)}
.cw-setup-actions input{box-sizing:border-box;flex:1;min-width:100px;height:34px;font:inherit;padding:0 10px;border-radius:9px;background:var(--cw-surface);border:1px solid var(--cw-edge);color:var(--cw-ink);user-select:text}
.cw-setup-local .cw-setup-actions button:enabled{background:#425edf;color:#fff;padding-inline:14px}
@container cwmodels (max-width:440px){.cw-setup{padding:7px 8px}.cw-setup-actions span{order:3;flex-basis:100%;padding-left:8px}.cw-setup-actions{gap:4px}}
`;
