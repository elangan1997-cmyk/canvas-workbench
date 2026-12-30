import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { decodeImageData } from '../../shared/utils/data-url.js';
import { parseImageHeaderSize } from '../../shared/utils/image-metadata.js';
import { MAX_IMAGE_BYTES, sniffImageMime } from '../../shared/utils/image-types.js';
import { importVideo } from './video-media.js';
import { findFFmpeg } from './video-storyboard.js';
import { listedVideoCapabilities } from './video-capabilities.js';

export class VideoProviderError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(message, status = 502) { throw new VideoProviderError(status, message); }
const arkPath = '/contents/generations/tasks';
const excluded = new BlockList();
for (const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3','168.63.129.16/32',
  '2001::/23','2001:db8::/32','2002::/16','3fff::/20']) {
  const [ip, bits] = cidr.split('/');
  excluded.addSubnet(ip, Number(bits), isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}
function publicAddress(ip) {
  if (isIP(ip) === 4) return !excluded.check(ip);
  return isIP(ip) === 6 && /^[23][a-f\d]{3}:/i.test(ip) && !excluded.check(ip, 'ipv6');
}
const networkError = () => new VideoProviderError(403, '视频服务或下载地址不受支持，请使用公网 HTTPS 地址');
// Resolve at socket creation, check the actual answers and hand them directly
// to the socket. Never re-resolve a checked hostname or reuse a pooled socket.
function safeLookup(host, options, callback) {
  lookup(host, { all: true, verbatim: false }, (err, answers) => {
    if (err || !answers?.length) return callback(err || new Error('DNS'));
    if (answers.some(a => !publicAddress(a.address))) return callback(networkError());
    if (options.all) callback(null, answers);
    else callback(null, answers[0].address, answers[0].family);
  });
}
function checkUrl(url, localOrigin) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.username || url.password || url.hash || url.href.length > 16384) throw networkError();
  if (url.origin === localOrigin) return;
  if (url.protocol !== 'https:' || /(^|\.)(localhost|local)\.?$/i.test(host) ||
      (isIP(host) && !publicAddress(host))) throw networkError();
}
async function transportRequest(href, { method, headers, body, signal }) {
  const url = new URL(href);
  const local = url.protocol === 'http:';
  if (local) url.hostname = '127.0.0.1';
  return new Promise((resolve, reject) => {
    const req = (local ? http : https)(url, { method, headers, signal, lookup: safeLookup, agent: false }, resolve);
    req.once('error', reject);
    req.setTimeout(90000, () => req.destroy(new VideoProviderError(504, '视频服务响应超时，请先检查服务商任务记录')));
    req.end(body);
  });
}

function session(profile, transport, signal) {
  const base = new URL(profile.baseUrl);
  if (base.search || base.hash || !['ark','openai'].includes(profile.protocol)) throw networkError();
  const localOrigin = base.protocol === 'http:' && base.port && ['localhost','127.0.0.1'].includes(base.hostname)
    ? base.origin : null;
  checkUrl(base, localOrigin);
  const endpoint = path => new URL(base.href.replace(/\/$/, '') + path);
  async function request(url, auth, payload) {
    checkUrl(url, localOrigin);
    signal.throwIfAborted();
    const headers = {};
    if (auth && profile.apiKey) headers.authorization = 'Bearer ' + profile.apiKey;
    if (payload) {
      headers['content-type'] = payload.type;
      headers['content-length'] = payload.body.length;
    }
    return transport(url.href, { method: payload ? 'POST' : 'GET', headers, body: payload?.body, signal });
  }
  function check(response) {
    const code = response.statusCode;
    if (code >= 200 && code < 300) return;
    response.destroy();
    if (code === 401 || code === 403) fail('视频服务拒绝访问，请检查 API Key 和模型权限', code);
    if (code === 429) fail('视频服务限流或额度不足，请检查服务商后台', 429);
    if (code === 404) fail('未找到视频接口，请检查 API 地址、接口协议和模型权限', 404);
    if (code === 400 || code === 422) fail('视频服务拒绝参数，请核对模型 ID、时长和分辨率', 400);
    fail('视频服务响应异常，请先检查服务商任务记录');
  }
  async function json(path, payload) {
    const response = await request(endpoint(path), true, payload);
    check(response);
    let length = 0;
    const chunks = [];
    for await (const chunk of response) {
      length += chunk.length;
      if (length > 4 * 1024 * 1024) fail('视频服务返回数据过大');
      chunks.push(chunk);
    }
    try {
      const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (value && typeof value === 'object' && !value.error && !value.data?.error) return value;
    } catch {}
    fail('视频服务响应格式不符，请核对接口协议和访问权限');
  }
  async function download(root, link, path) {
    let url = link ? new URL(link, base) : endpoint(path);
    for (let redirects = 0; redirects <= 4; redirects++) {
      // Only the exact /videos/{id}/content call receives auth. Signed URLs
      // and all redirects receive no credentials, even on the original host.
      const response = await request(url, !link && redirects === 0);
      try {
        if ([301,302,303,307,308].includes(response.statusCode) && response.headers?.location) {
          url = new URL(response.headers.location, url);
          continue;
        }
        check(response);
        try { return await importVideo(root, response, 'mp4', signal); }
        catch (error) {
          if (error.status === 413) fail('返回视频超过 256 MB，请减少时长或分辨率', 413);
          fail('视频下载或入库失败，请在服务商后台核对 MP4 原片');
        }
      } finally { response.destroy(); }
    }
    fail('视频下载重定向次数过多');
  }
  return { json, download, speech: body => request(endpoint('/audio/speech'), true, { type: 'application/json', body }) };
}

// 语音仅向已配置的同一服务发送一次 POST，不跟随重定向。
export function requestSpeech({ profile, body, signal, transport = transportRequest }) {
  return session({ ...profile, protocol: 'openai' }, transport, signal).speech(body);
}

function sizeFor(ark, { ratio, resolution }) {
  const dims = { '480p': [854,480,640], '720p': [1280,720,960], '1080p': [1920,1080,1440], '4k': [3840,2160,2880] }[resolution];
  if (!Array.isArray(dims) || !['16:9','9:16','1:1'].includes(ratio)) fail('不支持该视频尺寸', 400);
  const [w, h, square] = dims;
  return ratio === '1:1' ? Array(2).fill(ark ? square : h) : ratio === '16:9' ? [w,h] : [h,w];
}

async function prepareFrame(data, [w,h], signal) {
  const img = decodeImageData(data);
  const size = img && parseImageHeaderSize(img.bytes);
  if (!size?.width || !size.height || size.width * size.height > 50000000 || img.bytes.length > MAX_IMAGE_BYTES ||
      !['image/png','image/jpeg'].includes(img.mime) || sniffImageMime(img.bytes) !== img.mime)
    fail('请提供有效的 PNG 或 JPEG 首帧', 400);
  if (size.width === w && size.height === h) return img;
  const binary = await findFFmpeg().catch(() => fail('请安装本地 FFmpeg 以适配首帧尺寸', 503));
  // Only fixed image codecs and byte pipes. No remote protocols, file paths,
  // shell interpolation or user-provided filter expressions are accepted.
  const cw = Math.max(1, Math.min(size.width, Math.round(size.height * w / h)));
  const ch = Math.max(1, Math.min(size.height, Math.round(size.width * h / w)));
  return new Promise((resolve, reject) => {
    const proc = execFile(binary, ['-hide_banner','-loglevel','error','-nostdin','-xerror','-protocol_whitelist','pipe',
      '-f','image2pipe','-c:v',img.mime === 'image/png' ? 'png' : 'mjpeg','-max_pixels','50000000','-noautorotate','-i','pipe:0',
      '-vf','crop=' + cw + ':' + ch + ':exact=1,scale=' + w + ':' + h + ':flags=lanczos,setsar=1',
      '-frames:v','1','-threads','2','-f','image2pipe','-c:v','png','pipe:1'],
    { signal, windowsHide:true, timeout:30000, killSignal:'SIGKILL', encoding:'buffer', maxBuffer:MAX_IMAGE_BYTES }, (err, bytes) => {
      if (err || !bytes?.length) return reject(new VideoProviderError(400, '无法适配首帧尺寸，请检查本机 FFmpeg 和图片格式'));
      resolve({ bytes, mime:'image/png', ext:'png' });
    });
    proc.stdin.on('error', () => {});
    proc.stdin.end(img.bytes);
  });
}

async function createPayload(profile, body, signal) {
  const ark = profile.protocol === 'ark';
  const size = sizeFor(ark, body);
  const frame = await prepareFrame(body.imageData, size, signal);
  if (ark) {
    const data = { model:profile.model, content:[{ type:'text', text:body.prompt },
      { type:'image_url', role:'first_frame', image_url:{ url:'data:' + frame.mime + ';base64,' + frame.bytes.toString('base64') } }],
      resolution:body.resolution, ratio:'adaptive', duration:body.duration };
    return { type:'application/json', body:Buffer.from(JSON.stringify(data)) };
  }
  const boundary = 'dsh-' + randomUUID();
  const fields = { model:profile.model, prompt:body.prompt, size:size.join('x'), seconds:String(body.duration) };
  let head = '';
  for (const [key, value] of Object.entries(fields))
    head += '--' + boundary + '\r\nContent-Disposition: form-data; name="' + key + '"\r\n\r\n' + value + '\r\n';
  head += '--' + boundary + '\r\nContent-Disposition: form-data; name="input_reference"; filename="frame.' + frame.ext +
    '"\r\nContent-Type: ' + frame.mime + '\r\n\r\n';
  return { type:'multipart/form-data; boundary=' + boundary,
    body:Buffer.concat([Buffer.from(head), frame.bytes, Buffer.from('\r\n--' + boundary + '--\r\n')]) };
}

async function guarded({ profile, signal, transport = transportRequest }, timeoutMs, op) {
  const timer = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([timer, signal]) : timer;
  try {
    combined.throwIfAborted();
    return await op(session(profile, transport, combined), combined);
  } catch (error) {
    if (signal?.aborted) fail('已停止等待，已提交的任务可能仍在服务商运行', 499);
    if (timer.aborted) fail('视频服务响应超时，请先检查服务商任务记录', 504);
    if (error instanceof VideoProviderError) throw error;
    fail('无法连接视频服务或读取结果，请核对网络和服务商记录，勿重复提交');
  }
}

export async function testVideoConnection(options) {
  return guarded(options, 15000, async api => {
    const ark = options.profile.protocol === 'ark';
    const value = await api.json(ark ? arkPath + '?page_size=1' : '/models');
    const items = [value.items, value.data, value.data?.items, value.models, value].find(Array.isArray);
    if (!items) fail('服务没有返回预期列表，请核对协议、地址和查询权限');
    // Ark's endpoint is a job list, not a capability declaration.
    const capabilities = !ark && listedVideoCapabilities(items, options.profile.model);
    if (capabilities) return {ok:true, capabilities, message:'连接成功，已识别模型支持的生成选项。保存后在画布上选择。'};
    return { ok:true, message:'已连接列表接口，未提交生成任务。模型权限以实际生成为准。' };
  });
}

export async function generateRemoteVideo(options) {
  const { profile, body, root, pollMs = 3500, onProgress } = options;
  return guarded(options, 30 * 60 * 1000, async (api, signal) => {
    const ark = profile.protocol === 'ark';
    const path = ark ? arkPath : '/videos';
    onProgress?.('正在准备视频首帧');
    const payload = await createPayload(profile, body, signal);
    onProgress?.('正在提交视频任务');
    // A single creation attempt only. Never retry a paid POST after a lost response.
    const initial = await api.json(path, payload);
    let task = initial.data || initial;
    const id = task.id || task.task_id;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,192}$/.test(id))
      fail('未收到有效任务编号，请先检查服务商后台，勿重复提交');
    const statusPath = path + '/' + id;
    for (;;) {
      const state = String(task.status || '').toLowerCase();
      if (['failed','error','cancelled','canceled','expired','rejected'].includes(state))
        fail('视频任务失败、已取消或过期，请查看服务商任务记录');
      if (['completed','success','succeeded','done'].includes(state)) break;
      if (!['','pending','queued','processing','in_progress','running','submitted','created','waiting'].includes(state))
        fail('视频服务返回未知任务状态，请检查服务商记录');
      const percentage = Number(task.progress);
      onProgress?.(state === 'queued' ? '视频任务正在排队' : '正在生成视频' +
        (Number.isFinite(percentage) && percentage > 0 && percentage <= 100 ? ' · ' + Math.floor(percentage) + '%' : ''));
      await delay(pollMs, undefined, { signal });
      const result = await api.json(statusPath);
      task = result.data || result;
      if ((task.id && task.id !== id) || !task.status) fail('视频任务查询响应不匹配，请核对服务商记录');
    }
    const link = task.content?.video_url || task.video_url || task.url || task.output?.url || task.result?.video_url;
    if ((ark || link) && typeof link !== 'string') fail('视频任务缺少下载地址，请核对服务商记录');
    onProgress?.('正在下载视频到当前项目');
    return api.download(root, link, statusPath + '/content');
  });
}
