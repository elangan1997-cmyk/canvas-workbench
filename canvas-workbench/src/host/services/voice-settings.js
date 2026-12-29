// OpenAI-compatible speech settings live on this host. Neither API keys nor
// machine-specific local voice lists are part of a canvas project.
import { randomUUID } from 'node:crypto';
import { respond } from '../server/http.js';
import { modelSettings } from './video-settings.js';

const { readStore, writeStore, checkedText, endpoint, requestData, limit, uuid, fail, SettingsError } = modelSettings;
const kind = '配音';
const local = 'local';

function profile(input, old, fromDisk = false) {
  const baseUrl = endpoint(input.baseUrl, kind);
  if (/\/audio\/speech$/i.test(baseUrl)) fail(400, '请填写基础地址，去掉末尾的 /audio/speech');
  const model = checkedText(input.model, 160, '请填写模型 ID，最多 160 个字符');
  const name = checkedText(input.name || model, 80, '请填写显示名称，最多 80 个字符');
  if (!Array.isArray(input.voices) || !input.voices.length || input.voices.length > 48)
    fail(400, '请填写 1 至 48 个音色');
  const voiceName = value => checkedText(value, 100, '音色名称不能为空或超过 100 个字符');
  const voices = input.voices.map(voiceName);
  const defaultVoice = voiceName(input.defaultVoice), { defaultSpeed } = input;
  if (new Set(voices).size !== voices.length || !voices.includes(defaultVoice))
    fail(400, '请勿重复填写音色，并从列表中选择默认音色');
  if (!Number.isFinite(defaultSpeed) || defaultSpeed < .5 || defaultSpeed > 2)
    fail(400, '语速应在 0.5 至 2 倍之间');
  let apiKey = input.apiKey;
  if (old && (apiKey == null || apiKey === '')) {
    if (old.baseUrl !== baseUrl) fail(400, '地址已更改，请重新输入 API Key');
    apiKey = old.apiKey;
  }
  apiKey = checkedText(apiKey, 4096, '请填写有效的 API Key');
  if (!/^[\x21-\x7e]+$/.test(apiKey)) fail(400, '请检查 API Key 中的空格或特殊字符');
  if ([apiKey, old?.apiKey].some(key => key && [baseUrl, input.baseUrl, name, model, ...voices]
    .some(value => value === key || (key.length >= 8 && value.includes(key)))))
    fail(400, 'API Key 只能填写在密钥栏');
  const id = fromDisk ? input.id : old?.id || randomUUID();
  const version = fromDisk ? input.version : randomUUID();
  if (typeof id !== 'string' || typeof version !== 'string' || !uuid.test(id) || !uuid.test(version))
    fail(400, '配音模型记录无效');
  return { id, version, name, baseUrl, model, voices, defaultVoice, defaultSpeed, apiKey };
}

async function localProfile(localVoices) {
  const list = localVoices || (await import('./voice-provider.js')).localVoices;
  const voices = await list();
  const defaultVoice = voices.includes('Tingting') ? 'Tingting' : voices[0] || '';
  return { id:local, name:'本机配音', version:local, voices, defaultVoice, defaultSpeed:1 };
}

export async function readVoiceSettings(localVoices) {
  const store = await readStore(kind, profile);
  return { ...store, local:await localProfile(localVoices) };
}

export function publicVoiceSettings({ defaultModelId, models, local }) {
  const { id, name, version, voices, defaultVoice, defaultSpeed } = local;
  return {
    defaultModelId,
    local:{ id, name, version, voices:[...voices], defaultVoice, defaultSpeed },
    models:models.map(({ id, version, name, baseUrl, model, voices, defaultVoice, defaultSpeed, apiKey }) =>
      ({ id, version, name, baseUrl, model, voices:[...voices], defaultVoice, defaultSpeed, hasKey:!!apiKey }))
  };
}

// Compare versions inside the write queue, including for delete and default.
let writes = Promise.resolve();
async function update({ action, model, id, version, makeDefault }) {
  const settings = await readStore(kind, profile);
  const { models } = settings;
  function current(id, version) {
    const existing = models.find(item => item.id === id);
    if (!existing || existing.version !== version) fail(409, '配音模型已变更，请重新打开设置');
    return existing;
  }
  if (action === 'save') {
    if (!model || typeof model !== 'object' || Array.isArray(model) ||
        (makeDefault !== undefined && typeof makeDefault !== 'boolean')) fail(400, '配音模型设置无效');
    const old = model.id || model.version ? current(model.id, model.version) : null;
    const next = profile(model, old);
    if (old) models[models.indexOf(old)] = next;
    else if (models.length < limit) models.push(next);
    else fail(400, '最多保留 24 个配音模型');
    if (makeDefault) settings.defaultModelId = next.id;
  } else if (action === 'delete') {
    if (id === local) fail(400, '本机配音不可删除');
    models.splice(models.indexOf(current(id, version)), 1);
    if (id === settings.defaultModelId) settings.defaultModelId = local;
  } else if (action === 'default') {
    if (id !== local || version !== local) current(id, version);
    settings.defaultModelId = id;
  } else fail(400, '未知的配音设置操作');
  await writeStore(kind, settings);
  return settings;
}

export function voiceSettingsHandler(_host, { localVoices } = {}) {
  return async (req, res, { sameOriginRequest }) => {
    const send = (status, body) => respond(res, status, {
      'content-type':'application/json', 'cache-control':'no-store', 'cross-origin-resource-policy':'same-origin'
    }, JSON.stringify(body));
    try {
      const site = req.headers?.['sec-fetch-site'];
      if (!sameOriginRequest() || (site && site !== 'same-origin')) fail(403, '仅允许当前工作台访问配音设置');
      if (req.method === 'GET') return send(200, { ok:true, ...publicVoiceSettings(await readVoiceSettings(localVoices)) });
      if (req.method !== 'POST') fail(405, '配音设置只接受 GET 或 POST');
      if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || '')) fail(415, '配音设置需要 JSON 请求');
      const body = await requestData(req, kind);
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, '配音设置请求无效');
      const machine = await localProfile(localVoices);
      const operation = writes.then(() => update(body));
      writes = operation.catch(() => {});
      return send(200, { ok:true, ...publicVoiceSettings({ ...await operation, local:machine }) });
    } catch (error) {
      if (error instanceof SettingsError) return send(error.status, { ok:false, error:error.message });
      return send(500, { ok:false, error:'无法访问配音设置，请检查本机目录权限' });
    }
  };
}
