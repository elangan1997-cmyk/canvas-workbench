    // The canvas binds only an opaque voice choice to the live video selection.
    // The preview cache is scoped to this panel, never to the project or chat.
    function voiceName(id) {
      if (typeof id !== 'string') return '';
      const names = {Tingting:'婷婷', Meijia:'美佳', Sinji:'善怡'};
      return Object.hasOwn(names,id) ? names[id] : id.replace(/ \(中文（(.+)）\)$/, ' · $1');
    }
    function voiceFormChoice(catalog, saved) {
      const profiles = [catalog.local,...catalog.models];
      const model = profiles.find(v => v.id === (saved?.id || catalog.defaultModelId));
      if (!model || saved && (model.version !== saved.version || !model.voices.includes(saved.voice) ||
          !Number.isFinite(saved.speed) || saved.speed < .5 || saved.speed > 2)) return null;
      return {id:model.id, version:model.version, voice:saved?.voice || model.defaultVoice, speed:saved?.speed ?? model.defaultSpeed};
    }
    function VoicePanel({ title, selected, prior, lines, speech, change, close, confirm, binding, retry, canAsk }) {
      const E = React.createElement;
      const [catalog,setCatalog] = React.useState(null);
      const [error,setError] = React.useState('');
      const [playback,setPlayback] = React.useState('');
      const [line,setLine] = React.useState(0);
      const [duration,setDuration] = React.useState(0);
      const task = React.useRef(null), cache = React.useRef(null), sound = React.useRef(null);
      const [attempt,setAttempt] = React.useState(0);
      const stop = () => {
        const active = task.current;
        task.current = null;
        active?.controller.abort();
        if (active?.source) { active.source.onended=null; active.source.stop(); active.source.disconnect(); }
      };
      React.useEffect(() => {
        let controller;
        const reload = async () => {
          controller?.abort(); stop(); cache.current=null;
          setPlayback(''); setDuration(0); setError(''); setCatalog(null);
          const ctrl = controller = new AbortController();
          try {
            const res=await fetch('/dsh-canvas/voice-settings',{cache:'no-store',signal:ctrl.signal});
            const data=await res.json();
            if (ctrl.signal.aborted) return;
            if (!res.ok || !data.ok) throw new Error(data.error || '无法读取配音模型');
            setCatalog(data);
          } catch (err) { if (!ctrl.signal.aborted) setError(err.message || '无法读取音色'); }
        };
        reload();
        window.addEventListener('dsh-canvas:voice-settings-changed',reload);
        return () => {
          controller?.abort(); stop(); cache.current=null;
          sound.current?.close().catch(()=>{}); sound.current=null;
          window.removeEventListener('dsh-canvas:voice-settings-changed',reload);
        };
      },[attempt]);
      const choice = catalog && voiceFormChoice(catalog,speech || prior);
      const models = catalog ? [catalog.local,...catalog.models] : [];
      const model = models.find(m=>m.id===choice?.id);
      const valid = !!model?.voices.includes(choice.voice);
      const remote = valid && choice.id!=='local';
      const text = lines[line] || '请听一听这段旁白的声音和节奏。';
      const reset = () => { stop();setPlayback('');setError('');setDuration(0); };
      const update = next => { reset();change(next); };
      const sample = async () => {
        reset();
        if (playback || !valid) return;
        const active = task.current = {controller:new AbortController()};
        setPlayback('loading');
        try {
          const ctx = sound.current || (sound.current = new AudioContext());
          if (ctx.state==='suspended') await ctx.resume();
          if (task.current!==active) return;
          const body=JSON.stringify({speech:choice,text,allow_remote:remote});
          if (cache.current?.body!==body) {
            const response=await fetch('/dsh-canvas/voice-preview',{method:'POST',signal:active.controller.signal,
              headers:{'content-type':'application/json'},body});
            if (!response.ok) throw new Error((await response.json()).error || '试听未成功');
            const audio=await ctx.decodeAudioData(await response.arrayBuffer());
            if (task.current!==active) return;
            cache.current={body,audio};
          }
          const src=active.source=ctx.createBufferSource();
          src.buffer=cache.current.audio;
          src.connect(ctx.destination);
          src.onended=()=>{
            if (task.current!==active) return;
            task.current=null; src.disconnect(); setPlayback('');
          };
          setDuration(src.buffer.duration); src.start(); setPlayback('playing');
        } catch (err) {
          if (task.current!==active) return;
          task.current=null; setPlayback(''); setError(err.message || '无法播放，请重试');
        }
      };
      const launchSettings = () => { reset(); window.dispatchEvent(new Event('dsh-canvas:open-voice-settings')); };
      const disabled = !valid || !canAsk || !selected || binding==='pending';
      const bad = binding==='expired' || binding==='failed';
      return E('aside',{className:'vg-drawer vg-scroll vg-voice', 'aria-label':'画布配音',onPointerDown:e=>e.stopPropagation()},
        E('header',null,benchIcon('mic',17),E('strong',null,'配音'),E('button',{type:'button',onClick:launchSettings,
          title:'配音模型设置','aria-label':'配音模型设置'},benchIcon('settings',16),'设置'),
          E('button',{type:'button',onClick:close,'aria-label':'关闭配音面板'},benchIcon('close',16))),
        E('div',{className:'vg-voice-form'},
          E('small',{title},title || '选中视频后，可将配音交给 Agent'),
          catalog && E(React.Fragment,null,
            E('label',null,'模型',E('select',{'aria-label':'配音模型',value:choice?.id || '',onChange:e=>{
              const item=models.find(m=>m.id===e.target.value);
              if (item) update({id:item.id,version:item.version,voice:item.defaultVoice,speed:item.defaultSpeed});
            }},!choice && E('option',{disabled:true,value:''},'配置已变更，请重选'),
              models.map(m=>E('option',{key:m.id,value:m.id,disabled:!m.voices.length},m.name+(m.id===catalog.defaultModelId?' · 默认':''))))),
            model && !model.voices.length && E('div',{className:'vg-voice-note'}, IS_WINDOWS_UI
              ? '请安装可供 Windows 桌面应用使用的中文语音包，或在设置中添加配音 API。'
              : '请先安装系统中文音色，或在设置中添加配音 API。'),
            choice && E('label',null,'音色',E('select',{'aria-label':'配音音色',value:choice.voice,
              disabled:!model.voices.length,onChange:e=>update({...choice,voice:e.target.value})},
              !model.voices.length && E('option',null,'本机暂无中文音色'),model.voices.map(v=>E('option',{key:v,value:v},
                remote ? v : voiceName(v))))),
            valid && E(React.Fragment,null,
              E('div',{className:'vg-voice-rate'},E('span',null,'语速'),
                E('button',{type:'button',onClick:()=>update({...choice,speed:Math.max(.5,Math.round((choice.speed-.05)*100)/100)}),
                  'aria-label':'降低语速',disabled:choice.speed<=.5},benchIcon('minus',13)),
                E('input',{type:'range',min:.5,max:2,step:.01,value:choice.speed,'aria-label':'配音语速',
                  'aria-valuetext':choice.speed+' 倍',onChange:e=>update({...choice,speed:Number(e.target.value)})}),
                E('button',{type:'button',onClick:()=>update({...choice,speed:Math.min(2,Math.round((choice.speed+.05)*100)/100)}),
                  'aria-label':'提高语速',disabled:choice.speed>=2},benchIcon('plus',13)),
                E('button',{type:'button',onClick:()=>update({...choice,speed:1}),title:'恢复原速','aria-label':'恢复原速'},choice.speed.toFixed(2)+'×')),
              E('div',{className:'vg-voice-sample'},
                E('div',null,E('small',null,lines.length?'第 '+(line+1)+' 句 / '+lines.length:'试听示例'),
                  duration>0 && E('small',{role:'status'},duration.toFixed(2)+' 秒'),
                  lines.length>1 && E(React.Fragment,null,
                    E('button',{type:'button','aria-label':'上一句',disabled:line===0,onClick:()=>{reset();setLine(line-1);}},benchIcon('left',14)),
                    E('button',{type:'button','aria-label':'下一句',disabled:line===lines.length-1,onClick:()=>{reset();setLine(line+1);}},benchIcon('right',14)))),
                E('p',null,text),
                E('button',{type:'button',onClick:sample,className:'vg-voice-listen'},benchIcon(playback?'pause':'play',14),
                  playback==='loading'?'取消合成':playback?'停止试听':duration?'再次试听':remote?'发送本句并试听':'试听')),
              E('div',{className:'vg-voice-note'},remote?'试听会把这句文字发送至所选 API，可能计费。':'本机合成，试听不会修改成片。'))),
          !catalog && !error && E('small',null,'读取音色…'),
          error && E('div',{role:'alert'},error,!catalog && E('button',{type:'button',onClick:()=>setAttempt(a=>a+1)},'重试')),
          selected && E('button',{type:'button',className:'vg-primary',disabled,onClick:()=>{
            if (bad) return retry();
            reset(); confirm(choice);
          }},benchIcon('chat',15),bad?'重新绑定选区':binding==='pending'?'同步中…':'用此配音和 Agent 聊'),
          valid && selected && E('div',{className:'vg-voice-note'},'在聊天中说「换成这个声音」，字幕会随配音重排。')));
    }
