// A project stores only this bounded, non-secret reference. Runtime secrets,
// request URLs and permission to send narration never come from a project.
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fail = (message,status=400) => { throw Object.assign(new Error(message),{status}); };
export const legacyVoice = Object.freeze({id:'local',version:'local',voice:'Tingting',speed:1});

export function speechChoice(input) {
  if (!input || typeof input!=='object' || Array.isArray(input) ||
    Object.keys(input).some(k=>!['id','version','voice','speed'].includes(k))) fail('请使用配音设置中的音色、模型和语速');
  const {id,version,voice,speed}=input;
  if (typeof id!=='string' || typeof version!=='string' ||
    (id==='local' ? version!=='local' : !uuid.test(id) || !uuid.test(version))) fail('配音模型编号或版本无效，请重新选择');
  if (typeof voice!=='string' || !voice.trim() || voice.length>160 || /[\x00-\x1f\x7f]/.test(voice)) fail('请选有效的音色');
  if (!Number.isFinite(speed) || speed<.5 || speed>2) fail('语速范围为 0.5 至 2 倍');
  return {id,version,voice,speed};
}

export function chooseSpeech(store,input,allowRemote=false) {
  // Unspecified narration stays on this machine, even when the configured
  // default API is remote. Never substitute an explicitly selected voice.
  if (input === undefined) {
    const {id,version,defaultVoice:voice,defaultSpeed:speed}=store.local;
    if (!voice) fail('本机暂无中文音色，请安装系统语音包或在配音面板选择其他模型',409);
    input={id,version,voice,speed};
  }
  const {id,version,voice,speed}=speechChoice(input);
  const profile=id==='local' ? store.local : store.models.find(m=>m.id===id);
  if (!profile || profile.version!==version) fail('配音模型已删除或配置已变更，请在画布重新选择音色',409);
  if (!profile.voices.includes(voice)) fail('音色已不可用，请在画布的配音面板重新选择',409);
  if (id!=='local' && allowRemote!==true) fail('API 配音会发送旁白文字并可能计费。请先征得同意，再传 allow_remote=true',403);
  return {profile,voice,speed};
}

export async function resolveSpeech(input,allowRemote) {
  const {readVoiceSettings}=await import('./voice-settings.js');
  return chooseSpeech(await readVoiceSettings(),input,allowRemote);
}

export async function voiceChoices() {
  const {readVoiceSettings}=await import('./voice-settings.js');
  const {local,models,defaultModelId}=await readVoiceSettings();
  const pack=({id,version,name,voices,defaultVoice,defaultSpeed})=>({id,version,name,voices,defaultVoice,defaultSpeed});
  return {local:pack(local),models:models.map(pack),defaultModelId};
}
