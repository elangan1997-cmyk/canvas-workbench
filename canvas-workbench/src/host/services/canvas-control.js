import { randomBytes } from 'node:crypto';

// A live command has a single renderer owner. Never write UI actions to the
// durable batch queue: a restarted project must not replay an old request.
const nonce = () => randomBytes(16).toString('hex');
function receipt(step, data) {
  if (step.op !== data?.op || !['images','video'].includes(data.mode)) throw new Error('画布未确认操作');
  const value = { op: step.op, mode: data.mode };
  for (const key of ['placed','queued','imageCount','nodeCount','seconds','revision'])
    if (Number.isFinite(data[key]) || key==='queued' && typeof data[key]==='boolean') value[key] = data[key];
  for (const key of ['ids','nodeIds','compared'])
    if (Array.isArray(data[key])) value[key] = data[key].filter(x=>typeof x==='string' && x.length<=200).slice(0,30);
  if (step.op==='image_preset') {
    if (step.count) value.count=step.count;
    if (step.ratio) value.ratio=step.ratio;
  }
  for (const key of ['frames','clips']) {
    if (!Array.isArray(data[key])) continue;
    value[key] = data[key].slice(0,12).map(v=>{
      if (!v || typeof v.nodeId!=='string' || !Number.isFinite(v.seconds)) throw new Error('视频回执无效');
      return {nodeId:v.nodeId.slice(0,200),name:String(v.name||'').slice(0,160),seconds:v.seconds};
    });
  }
  return value;
}

export function canvasControl(chatContexts, commands) {
  function bound({sessionId,project}) {
    const current = chatContexts.get(sessionId);
    return !!project && current?.designMode && current.sessionId === sessionId && current.project === project;
  }
  function lookup(body) {
    const cmd = commands.get(body.id);
    if (!cmd || cmd.kind!=='control' || cmd.sessionId!==body.sessionId || cmd.project!==body.project ||
      (cmd.lease || '')!==(body.lease || '')) throw new Error('工作台指令已失效或已由其他窗口接收');
    if (!bound(cmd) || Date.now()>=cmd.deadline) {
      const error = new Error('指令已超时或项目已切换，请核对画布');
      cmd.reject(error);
      throw error;
    }
    return cmd;
  }
  return {
    start(body, signal) {
      signal.throwIfAborted();
      if (!bound(body)) throw new Error('未绑定当前工作台');
      if ([...commands.values()].some(c=>c.sessionId===body.sessionId && c.kind==='control'))
        throw new Error('当前对话还有画布操作在执行，请等结果返回再继续');
      const id = 'scene-'+nonce();
      return new Promise((resolve,reject)=>{
        const finish = (fn,value) => {
          clearTimeout(cmd.timer);
          signal.removeEventListener('abort',abort);
          commands.delete(id);
          fn(value);
        };
        const abort = ()=>finish(reject,new Error('已停止工作台指令，请核对已完成的步骤'));
        const longTask = body.steps.some(s=>/^(pull|send)_/.test(s.op) || s.op==="vectorize");
        const cmd = {...body,id,kind:'control',deadline:Date.now()+(longTask?225000:65000),
          resolve:value=>finish(resolve,value),reject:error=>finish(reject,error)};
        cmd.timer = setTimeout(()=>cmd.reject(new Error('工作台未响应，请检查当前对话的画布是否已打开')),10000);
        signal.addEventListener('abort',abort,{once:true});
        commands.set(id,cmd);
      });
    },
    claim(body) {
      const cmd = lookup(body);
      if (cmd.lease) return {active:true};
      cmd.lease = nonce();
      clearTimeout(cmd.timer);
      cmd.timer = setTimeout(()=>cmd.reject(new Error('等待画布回执超时，请核对已完成步骤，勿自动重试')),cmd.deadline-Date.now());
      return {lease:cmd.lease,steps:cmd.steps};
    },
    complete(body) {
      const cmd = lookup(body);
      if (!cmd.lease) throw new Error('工作台尚未接收指令');
      try {
        if (body.error) throw new Error(String(body.error).slice(0,400));
        if (!Array.isArray(body.results) || body.results.length!==cmd.steps.length) throw new Error('画布回执不完整');
        cmd.resolve({results:cmd.steps.map((s,i)=>receipt(s,body.results[i]))});
      } catch (error) { cmd.reject(error); }
      return {acknowledged:true};
    }
  };
}
