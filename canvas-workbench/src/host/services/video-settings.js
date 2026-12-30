// Only this host-side store holds video API keys. Projects refer to opaque
// model IDs and revisions, so opening or sharing a board cannot change a URL.
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { respond } from '../server/http.js';
import { dshHome } from './image-engine-settings.js';
import { videoCapabilities, videoResolutions } from './video-capabilities.js';

const limit = 24;
const local = 'local';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const settingsDir = () => join(dshHome(), 'canvas-workbench');
const settingsFile = kind => kind === '配音' ? 'voice-settings.json' : 'video-settings.json';
class SettingsError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(status, message) { throw new SettingsError(status, message); }

function checkedText(value, max, message) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\x00-\x1f\x7f]/.test(value))
    fail(400, message);
  return value.trim();
}

function endpoint(value, kind = '视频') {
  const raw = checkedText(value, 512, '请填写' + kind + ' API 基础地址');
  const invalid = '请使用公开 HTTPS 地址，或带端口的本机 HTTP 地址。请勿在地址中填写凭据、查询参数或片段';
  if (/[\s\\?#@]/.test(raw) || !/^https?:\/\/[^/]+/i.test(raw)) fail(400, invalid);
  let url;
  try { url = new URL(raw); } catch { fail(400, invalid); }
  // Match raw addresses too: URL parsing normalizes odd forms like 127.1.
  const host = url.hostname;
  const loopback = /^http:\/\/(?:localhost|127\.0\.0\.1):[1-9]\d{0,4}(?:\/|$)/i.test(raw);
  if (!loopback && (url.protocol !== 'https:' || isIP(host) || !host.includes('.') || host.length > 253 ||
      /(?:^|\.)(?:local|localhost|internal|lan|home|localdomain|arpa)$/i.test(host) ||
      host.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)))) fail(400, invalid);
  if (loopback && !url.port) fail(400, '请使用非默认的本机 HTTP 端口');
  return url.href.replace(/\/+$/, '');
}

function choices(values, valid, max, message) {
  if (!Array.isArray(values) || !values.length || values.length > max || !values.every(valid)) fail(400, message);
  return [...new Set(values)];
}

function profile(input, old, fromDisk = false) {
  const { protocol } = input;
  if (!['ark', 'openai'].includes(protocol)) fail(400, '请选择视频 API 协议');
  const baseUrl = endpoint(input.baseUrl);
  const model = checkedText(input.model, 160, '请填写模型 ID，最多 160 个字符');
  const name = checkedText(input.name || model, 80, '请填写显示名称，最多 80 个字符');
  const same = old && old.protocol === protocol && old.baseUrl === baseUrl && old.model === model;
  const supplied = ['resolutions','durations','defaultResolution','defaultDuration'].some(k => Object.hasOwn(input,k));
  // Keep existing per-model overrides and older client payloads. Editing
  // only a label or key must not discard a previously supported duration.
  const limits = supplied ? input : same ? old : videoCapabilities(protocol, model);
  const capabilitySource = (fromDisk || !supplied) && ['gateway','model','fallback'].includes(limits.capabilitySource)
    ? limits.capabilitySource : undefined;
  const { defaultResolution, defaultDuration } = limits;
  const resolutions = choices(limits.resolutions, r => videoResolutions.includes(r), videoResolutions.length, '请检查分辨率选项');
  const max = capabilitySource ? 30 : 15;
  const durations = choices(limits.durations, s => Number.isInteger(s) && s >= 1 && s <= max, max, '请检查时长选项').sort((a, b) => a - b);
  if (!resolutions.includes(defaultResolution) || !durations.includes(defaultDuration))
    fail(400, '请从可用档位中选择默认分辨率和时长');
  let apiKey = input.apiKey;
  if (old && (apiKey == null || apiKey === '')) {
    if (old.baseUrl !== baseUrl || old.protocol !== protocol) fail(400, '地址或协议已更改，请重新输入 API Key');
    apiKey = old.apiKey;
  }
  apiKey = checkedText(apiKey, 4096, '请填写有效的 API Key');
  if (!/^[\x21-\x7e]+$/.test(apiKey)) fail(400, '请检查 API Key 中的空格或特殊字符');
  if ([apiKey, old?.apiKey].some(key => key && [baseUrl, model, name].some(s => s === key || (key.length >= 8 && s.includes(key)))))
    fail(400, 'API Key 只能填写在密钥栏');
  const id = fromDisk ? input.id : old?.id || randomUUID();
  const version = fromDisk ? input.version : randomUUID();
  if (typeof id !== 'string' || typeof version !== 'string' || !uuid.test(id) || !uuid.test(version))
    fail(400, '视频模型记录无效');
  return { id, version, name, protocol, baseUrl, model, apiKey, resolutions, durations, defaultResolution, defaultDuration, capabilitySource };
}

export function publicVideoSettings({ models, defaultModelId }) {
  return { defaultModelId, models: models.map(({ id, version, name, protocol, baseUrl, model, apiKey, resolutions, durations, defaultResolution, defaultDuration, capabilitySource }) =>
    ({ id, version, name, protocol, baseUrl, model, hasKey: !!apiKey, resolutions, durations, defaultResolution, defaultDuration,
      ...(capabilitySource ? {capabilitySource} : {}) })) };
}

async function verifyDirectory(dir) {
  if (!(await lstat(dir)).isDirectory()) fail(500, '模型设置目录不可用，不能使用符号链接');
}

export function readVideoSettings() {
  return readStore('视频', profile);
}

async function readStore(kind, parse) {
  const dir = settingsDir();
  const path = join(dir, settingsFile(kind));
  try {
    await verifyDirectory(dshHome());
    await verifyDirectory(dir);
    const entry = await lstat(path);
    if (!entry.isFile() || entry.nlink !== 1 || entry.size > 512 * 1024) throw new Error();
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    let value;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.nlink !== 1 || entry.ino !== stat.ino || entry.dev !== stat.dev) throw new Error();
      value = JSON.parse((await handle.readFile('utf8')).replace(/^\uFEFF/,''));
    } finally { await handle.close(); }
    if (!Array.isArray(value.models) || value.models.length > limit) throw new Error();
    const models = value.models.map(input => parse(input, null, true));
    const ids = new Set(models.map(m => m.id));
    if (ids.size !== models.length || (value.defaultModelId !== local && !ids.has(value.defaultModelId))) throw new Error();
    return { models, defaultModelId: value.defaultModelId };
  } catch (error) {
    if (error.code === 'ENOENT') return { models: [], defaultModelId: local };
    fail(500, '无法安全读取' + kind + '模型设置，请检查本机配置文件。原设置已保留');
  }
}

function draft(settings, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, '请填写视频模型设置');
  const old = settings.models.find(m => m.id === input.id);
  if (input.id && !old) fail(409, '模型已删除，请重新打开设置');
  if (old && input.version && input.version !== old.version) fail(409, '模型已修改，请重新打开设置');
  return profile(input, old);
}

// Serialize the entire read/modify/write across windows sharing the host.
// A unique, private temp file and atomic rename keep readers on whole versions.
let writes = Promise.resolve();
function connectionId({protocol,baseUrl,model,apiKey}) {
  return createHash('sha256').update(JSON.stringify([protocol,baseUrl,model,apiKey])).digest('hex');
}

async function update({ action, id, model, makeDefault }, tested) {
  const settings = await readVideoSettings();
  const { models } = settings;
  if (action === 'save') {
    const next = draft(settings, model);
    const key = connectionId(next), report = tested.get(key);
    if (report && report.expires > Date.now()) Object.assign(next, report.options);
    tested.delete(key);
    const index = models.findIndex(m => m.id === next.id);
    if (index >= 0) models[index] = next;
    else if (models.length < limit) models.push(next);
    else fail(400, '最多保留 24 个视频模型');
    if (makeDefault === true) settings.defaultModelId = next.id;
  } else if (action === 'delete') {
    const index = models.findIndex(m => m.id === id);
    if (index < 0) fail(404, '未找到要移除的视频模型');
    models.splice(index, 1);
    if (settings.defaultModelId === id) settings.defaultModelId = local;
  } else if (action === 'default') {
    if (id !== local && !models.some(m => m.id === id)) fail(404, '未找到选中的视频模型');
    settings.defaultModelId = id;
  } else fail(400, '未知的视频设置操作');
  await writeStore('视频', settings);
  return settings;
}

async function writeStore(kind, { models, defaultModelId }) {
  const dir = settingsDir(), fileName = settingsFile(kind);
  const data = JSON.stringify({ models, defaultModelId }) + '\n';
  if (Buffer.byteLength(data) > 512 * 1024) fail(400, '模型设置过大，请减少条目');
  await mkdir(dshHome(), { recursive: true, mode: 0o700 });
  await verifyDirectory(dshHome());
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await verifyDirectory(dir);
  const tmp = join(dir, fileName + '.' + randomUUID() + '.tmp');
  const handle = await open(tmp, 'wx', 0o600);
  try {
    try { await handle.writeFile(data); await handle.sync(); }
    finally { await handle.close(); }
    await rename(tmp, join(dir, fileName));
  } catch (err) {
    await unlink(tmp).catch(() => {});
    throw err;
  }
}

async function requestData(req, kind = '视频') {
  const parts = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 32 * 1024) fail(413, kind + '模型设置过大');
    parts.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); }
  catch { fail(400, '无法解析' + kind + '设置请求'); }
}

// Host-only helpers shared by the video and speech profile stores.
export const modelSettings = Object.freeze({
  readStore, writeStore, checkedText, endpoint, requestData, limit, uuid, fail, SettingsError
});

export function videoSettingsHandler(_host, { testConnection } = {}) {
  // Only a user-initiated connection check queries a provider. Retain a
  // short-lived, sanitized result until Save, never the draft or the key.
  const tested = new Map();
  return async (req, res, { sameOriginRequest }) => {
    const send = (status, body) => respond(res, status, {
      'content-type': 'application/json', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin'
    }, JSON.stringify(body));
    const site = req.headers?.['sec-fetch-site'];
    const controller = new AbortController();
    const cancel = () => controller.abort();
    try {
      if (!sameOriginRequest() || (site && site !== 'same-origin')) fail(403, '仅允许当前工作台访问视频设置');
      if (req.method === 'GET') return send(200, { ok: true, ...publicVideoSettings(await readVideoSettings()) });
      if (req.method !== 'POST') fail(405, '视频设置只接受 GET 或 POST');
      if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || '')) fail(415, '视频设置需要 JSON 请求');
      const body = await requestData(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, '视频设置请求无效');
      if (body.action === 'test') {
        const candidate = draft(await readVideoSettings(), body.model);
        res.once?.('close', cancel);
        const provider = testConnection ? null : await import('./video-provider.js');
        const test = testConnection || provider.testVideoConnection;
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
        try {
          const key = connectionId(candidate);
          tested.delete(key);
          const result = await test({ profile: candidate, signal });
          if (result.capabilities) {
            if (tested.size >= limit) tested.delete(tested.keys().next().value);
            tested.set(key, {options:result.capabilities,expires:Date.now()+600000});
          }
          return send(200, { ok: true, message: result.message });
        } catch (error) {
          if (provider?.VideoProviderError && error instanceof provider.VideoProviderError) fail(error.status, error.message);
          fail(502, '无法连接视频服务，请检查地址、网络和 API Key');
        }
      }
      const operation = writes.then(() => update(body, tested));
      writes = operation.catch(() => {});
      return send(200, { ok: true, ...publicVideoSettings(await operation) });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof SettingsError) return send(error.status, { ok: false, error: error.message });
      return send(500, { ok: false, error: '无法访问视频设置，请检查本机目录权限' });
    } finally {
      res.off?.('close', cancel);
    }
  };
}
