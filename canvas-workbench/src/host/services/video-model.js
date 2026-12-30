import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { request } from 'node:http';
import { isAbsolute, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { decodeImageData } from '../../shared/utils/data-url.js';
import { parseImageHeaderSize } from '../../shared/utils/image-metadata.js';
import { MAX_IMAGE_BYTES, sniffImageMime } from '../../shared/utils/image-types.js';
import { expandHome } from '../../shared/utils/paths.js';
import { respond } from '../server/http.js';
import { dshHome } from './image-engine-settings.js';
import { importVideo } from './video-media.js';
import { readVideoSettings } from './video-settings.js';
import { generateRemoteVideo } from './video-provider.js';
import { videoMediaRoot } from './video-storyboard.js';

// The browser supplies only media and creative parameters. A trusted, local
// API export provides the model and graph. Never accept a URL or graph over HTTP.
const nativeNodes = new Set([
  'LoadImage', 'CLIPTextEncode', 'CLIPLoader', 'DualCLIPLoader', 'CLIPVisionLoader', 'CLIPVisionEncode',
  'VAELoader', 'UNETLoader', 'CheckpointLoaderSimple', 'ModelSamplingSD3', 'LoraLoader', 'LoraLoaderModelOnly',
  'ImageScale', 'ImageScaleBy', 'ImageScaleToTotalPixels', 'ConditioningZeroOut', 'KSampler', 'KSamplerAdvanced',
  'LTXVImgToVideo', 'LTXVConditioning', 'ModelSamplingLTXV', 'ManualSigmas', 'KSamplerSelect', 'SamplerCustom',
  'WanImageToVideo', 'Wan22ImageToVideoLatent', 'VAEDecode', 'VAEDecodeTiled', 'CreateVideo', 'SaveVideo'
]);
const dimensions = new Map([['16:9', [16, 9]], ['9:16', [9, 16]], ['1:1', [1, 1]]]);
const configPath = () => process.env.DSH_COMFYUI_VIDEO_WORKFLOW ||
  join(dshHome(), 'canvas-workbench', 'comfy-video-api.json');
const maxJson = 1024 * 1024;
const maxOrder = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 128 * 1024;
class ModelError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(status, message) { throw new ModelError(status, message); }

async function readJson(stream, cap = maxJson) {
  let length = 0;
  const input = [];
  for await (const chunk of stream) {
    length += chunk.length;
    if (length > cap) fail(413, '图生视频数据过大');
    input.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(input).toString('utf8').replace(/^\uFEFF/,'')); }
  catch { fail(400, '无法解析图生视频请求或 ComfyUI 响应'); }
}

async function loadWorkflow(path) {
  if (!isAbsolute(path) || /^[\\/]{2}/.test(path)) fail(400, '请选择本机 ComfyUI 工作流文件');
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > maxJson) fail(400, '请使用 1 MB 以内的本地 API 工作流文件');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  let graph;
  try { graph = await readJson(file.createReadStream({ autoClose: false })); }
  finally { await file.close(); }
  const entries = Object.entries(graph || {});
  if (!entries.length || entries.length > 128 || entries.some(([id, node]) =>
    !/^[\d:]+$/.test(id) || (!nativeNodes.has(node?.class_type) && node?.class_type !== 'DSHLTXStaged') || !node.inputs || typeof node.inputs !== 'object' || Array.isArray(node.inputs)))
    fail(400, '请使用原生 Wan 或 LTX-Video 图生视频 API 工作流，只支持允许的本地节点');
  const find = (...types) => entries.filter(([, node]) => types.includes(node.class_type));
  function one(...types) {
    const matches = find(...types);
    if (matches.length !== 1) fail(400, '工作流需要恰好一个 ' + types.join(' 或 ') + ' 节点');
    return matches[0];
  }
  const [source, load] = one('LoadImage');
  // The optional low-memory worker is a fixed four-node pipeline. No other
  // custom nodes, arbitrary model paths, scripts or endpoints are accepted.
  if (find('DSHLTXStaged').length) {
    const [stage, encoder] = one('DSHLTXStaged');
    const [video, create] = one('CreateVideo');
    const [output, save] = one('SaveVideo');
    const matches = (value, id) => Array.isArray(value) && value.length === 2 && value[0] === id && value[1] === 0;
    if (entries.length !== 4 || !matches(encoder.inputs.image, source) || !matches(create.inputs.images, stage) ||
        !matches(save.inputs.video, video) || encoder.inputs.width !== 512 || encoder.inputs.height !== 288 ||
        create.inputs.fps !== 16 || !Number.isInteger(encoder.inputs.seed) || encoder.inputs.seed < 0 || encoder.inputs.seed > 2147483647)
      fail(400, '请使用工作台提供的 LTX 分阶段工作流');
    return { graph, image: load.inputs, text: encoder.inputs, encoder, conditioning: encoder.inputs, staged: true,
      create: create.inputs, save: save.inputs, output };
  }
  const [latent, encoder] = one('WanImageToVideo', 'Wan22ImageToVideoLatent', 'LTXVImgToVideo');
  const ltx = encoder.class_type === 'LTXVImgToVideo';
  const [video, create] = one('CreateVideo');
  const [output, save] = one('SaveVideo');
  const linked = value => Array.isArray(value) && value.length === 2 ? String(value[0]) : '';
  const reachable = new Set();
  function visit(id) {
    if (!id || reachable.has(id)) return;
    if (!Object.hasOwn(graph, id)) fail(400, '工作流中有缺失的节点');
    reachable.add(id);
    for (const input of Object.values(graph[id].inputs)) visit(linked(input));
  }
  visit(linked(ltx ? encoder.inputs.image : encoder.inputs.start_image));
  if (!reachable.has(source)) fail(400, '请把 LoadImage 连接到图生视频节点的首帧输入');
  reachable.clear();
  visit(output);
  const samplers = find('KSampler', 'KSamplerAdvanced', 'SamplerCustom').filter(([id]) => reachable.has(id));
  if (!samplers.length || !reachable.has(latent) || linked(save.inputs.video) !== video)
    fail(400, '请把视频采样和解码输出接到 CreateVideo、SaveVideo');
  let conditioning;
  if (ltx) {
    const [id, node] = one('LTXVConditioning');
    const port = (input, from, index) => linked(input) === from && input[1] === index;
    if (!port(node.inputs.positive, latent, 0) || !samplers.some(([, sampler]) =>
      port(sampler.inputs.positive, id, 0) && port(sampler.inputs.latent_image, latent, 2)))
      fail(400, '请将 LTXVImgToVideo 的正向条件经 LTXVConditioning 传给采样器，并连接潜变量');
    conditioning = node.inputs;
  }
  const positive = new Set([encoder, ...samplers.map(([, n]) => n)].map(n => linked(n.inputs.positive)));
  const texts = find('CLIPTextEncode').filter(([id, n]) => reachable.has(id) && positive.has(id) && typeof n.inputs.text === 'string');
  const { width, height } = encoder.inputs, { fps } = create.inputs;
  if (texts.length !== 1 || !Number.isFinite(fps) || fps < 1 || fps > 60 ||
      ![width, height].every(v => Number.isSafeInteger(v) && v >= 128 && v <= 4096))
    fail(400, '请检查正向文本节点、画面尺寸和 CreateVideo 帧率');
  return { graph, image: load.inputs, text: texts[0][1].inputs, encoder, conditioning, create: create.inputs, save: save.inputs, output };
}

// No proxy, custom host, credentials or redirects. ComfyUI is local only.
function localRequest(path, { signal, body, type }) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port: 8188, agent: false, path: '/api' + path, signal, method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': type, 'Content-Length': body.length } : {}
    }, resolve);
    req.on('error', reject);
    req.end(body);
  });
}

function validateInput(body, maxSeconds = 15) {
  const { imageData, ratio, prompt, duration } = body;
  if (!dimensions.has(ratio) || !Number.isFinite(duration) || duration < 0.5 || duration > maxSeconds ||
      typeof prompt !== 'string' || !prompt.trim() || prompt.length > 8000)
    fail(400, '请填写提示词并选择有效画幅和 0.5 至 ' + maxSeconds + ' 秒的时长');
  const input = typeof imageData === 'string' && decodeImageData(imageData);
  const shape = input && parseImageHeaderSize(input.bytes);
  if (!input || !['image/png', 'image/jpeg'].includes(input.mime) || sniffImageMime(input.bytes) !== input.mime ||
      input.bytes.length > MAX_IMAGE_BYTES || !shape?.width || !shape.height || shape.width * shape.height > 50_000_000)
    fail(400, '首帧需要 32 MB、5000 万像素以内的 PNG 或 JPEG');
  return input;
}

async function runWorkflow(body, flow, root, call, signal, pollMs) {
  const input = validateInput(body);
  const { ratio, duration, prompt } = body;
  const { image, encoder, conditioning, text, create, save, graph, output } = flow;
  const [w, h] = dimensions.get(ratio);
  const step = encoder.class_type === 'WanImageToVideo' ? 16 : 32;
  const scale = Math.floor(Math.sqrt(encoder.inputs.width * encoder.inputs.height / (w * h)) / step) * step;
  if (!scale) fail(400, '工作流分辨率不足，请增大图生视频节点尺寸');
  const stride = conditioning ? 8 : 4;
  const frames = stride * Math.max(1, Math.round((duration * create.fps - 1) / stride)) + 1;
  Object.assign(encoder.inputs, { width: w * scale, height: h * scale, batch_size: 1, length: frames });
  if (flow.staged) {
    if (frames > 81) fail(400, '本机低内存模式每镜最长 5 秒，请拆成多镜');
    delete encoder.inputs.batch_size;
  }
  create.fps = frames / duration;
  if (conditioning) conditioning.frame_rate = create.fps;
  text.text = prompt.trim();
  const prefix = 'DSH-' + randomUUID();
  save.filename_prefix = prefix;
  const filename = prefix + (input.mime === 'image/png' ? '.png' : '.jpg');
  const boundary = 'dsh' + randomUUID();
  const multipart = Buffer.concat([
    Buffer.from('--' + boundary + '\r\nContent-Disposition: form-data; name="image"; filename="' + filename + '"\r\nContent-Type: ' + input.mime + '\r\n\r\n'),
    input.bytes, Buffer.from('\r\n--' + boundary + '--\r\n')
  ]);
  const uploaded = await readJson(await call('/upload/image', multipart, 'multipart/form-data; boundary=' + boundary));
  if (uploaded?.name !== filename || uploaded.subfolder || uploaded.type !== 'input') fail(502, 'ComfyUI 未接收首帧');
  image.image = filename;
  const task = await readJson(await call('/prompt', Buffer.from(JSON.stringify({ prompt: graph })), 'application/json'));
  const id = task?.prompt_id;
  if (typeof id !== 'string' || !/^[\w-]{1,96}$/.test(id) || task.error) fail(502, 'ComfyUI 未接受工作流，请核对模型和节点');
  for (;;) {
    await delay(pollMs, undefined, { signal });
    const history = await readJson(await call('/history/' + id), 4 * maxJson);
    if (!history || !Object.hasOwn(history, id)) continue;
    const job = history[id];
    if (job?.status?.status_str === 'error' || job?.status?.completed === false)
      fail(502, '本机视频生成失败，请在 ComfyUI 队列查看错误');
    const saved = job?.outputs?.[output];
    const video = saved?.videos?.[0] ?? saved?.images?.[0];
    const file = video?.filename;
    if (video?.type !== 'output' || video.subfolder || typeof file !== 'string' ||
      !file.startsWith(prefix + '_') || !/^DSH-[\da-f-]+_\d+_?\.(mp4|mov|webm)$/i.test(file))
      fail(502, '未找到本次生成的视频，请设置 SaveVideo 输出 MP4');
    const response = await call('/view?' + new URLSearchParams({ type: 'output', filename: file }));
    try { return await importVideo(root, response, file.split('.').at(-1).toLowerCase(), signal); }
    finally { response.destroy(); }
  }
}

// Both Agent invocations and UI requests share the same local ComfyUI queue.
let busy = false;
// Clients send only a saved profile ID and revision. Do not attach a
// credential to an endpoint, model or redirect supplied by the canvas.
export function createVideoModelRunner({ workflow = configPath, transport = localRequest, pollMs = 2000,
  settings = readVideoSettings, remote = generateRemoteVideo } = {}) {
  return async ({ probe = false, body, root, signal: external, onProgress }) => {
    external?.throwIfAborted();
    if (!probe && (!root || !isAbsolute(root) || !body)) fail(400, '请先选择项目');
    const timeout = AbortSignal.timeout(probe ? 12000 : 30 * 60 * 1000);
    const signal = external ? AbortSignal.any([external, timeout]) : timeout;
    if (!probe && body.modelId !== undefined && body.modelId !== 'local') {
      if (body.allowRemote !== true) fail(403, '本次 API 生成需确认发送首帧和提示词，可能产生费用');
      validateInput(body, 30);
      const profile = (await settings()).models.find(p => p.id === body.modelId);
      if (!profile) fail(404, '所选视频模型已删除，请重新选择');
      if (profile.version !== body.modelVersion) fail(409, '视频模型设置已变化，请核对后重新选择');
      if (!profile.resolutions.includes(body.resolution) || !profile.durations.includes(body.duration))
        fail(400, '当前视频模型不支持所选分辨率或时长，请在节点重新选择');
      try {
        signal.throwIfAborted();
        return await remote({ profile, body, root, signal, pollMs, onProgress });
      } catch (error) {
        external?.throwIfAborted();
        if (signal.aborted) fail(504, '等待视频 API 超时，请先在服务商后台核对任务，避免重复计费');
        if (Number.isInteger(error.status) && error.status >= 400 && error.status < 600) throw error;
        fail(502, '视频 API 请求中断，请先核对服务商任务记录，避免重复计费');
      }
    }
    if (!probe && (body.modelVersion || body.resolution || body.allowRemote)) fail(400, '缺少视频 API 模型，请重新选择');
    if (!probe && busy) fail(409, '本机正在生成视频，请等待完成');
    if (!probe) busy = true;
    const call = async (path, body, type) => {
      const response = await transport(path, { body, type, signal });
      if (response.statusCode !== 200) {
        response.destroy();
        fail(502, path === '/prompt' ? 'ComfyUI 拒绝了工作流，请核对模型和节点' : '本机 ComfyUI 请求失败');
      }
      return response;
    };
    try {
      const flow = await loadWorkflow(workflow());
      if (probe) {
        const stats = await readJson(await call('/system_stats'));
        if (!stats?.system || !Array.isArray(stats.devices)) return { ok: true, available: false };
        if (flow.staged) {
          const nodes = await readJson(await call('/object_info/DSHLTXStaged'));
          if (!nodes?.DSHLTXStaged) return { ok: true, available: false, reason: 'missing-stage' };
          const state = await readJson(await call('/prompt'));
          return { ok: true, available: true, label: 'LTX-Video 2B', shortLabel: 'LTX', maxSeconds: 5,
            busy: busy || state?.exec_info?.queue_remaining > 0 };
        }
        return flow.conditioning
          ? { ok: true, available: true, label: 'ComfyUI · LTX-Video', shortLabel: 'LTX' }
          : { ok: true, available: true, label: 'ComfyUI · Wan' };
      }
      return await runWorkflow(body, flow, root, call, signal, pollMs);
    } catch (error) {
      external?.throwIfAborted();
      if (probe) return { ok: true, available: false, ...(signal.aborted ? { reason: 'timeout' } : {}) };
      if (signal.aborted) fail(504, '本机生成等待超时，请检查 ComfyUI 队列');
      if (error.code === 'ENOENT') fail(404, '未找到工作流文件或画布项目');
      if (error instanceof ModelError || Number.isInteger(error.status)) throw error;
      fail(502, '请检查本机 ComfyUI 是否在 8188 端口运行，以及项目是否可写');
    } finally {
      if (!probe) busy = false;
    }
  };
}

export function videoModelHandler(host, options) {
  const run = createVideoModelRunner(options);
  return async (req, res, { sameOriginRequest }) => {
    const send = (status, result) => respond(res, status, {
      'content-type': 'application/json', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin'
    }, JSON.stringify(result));
    const site = req.headers?.['sec-fetch-site'];
    if (!sameOriginRequest() || (site && site !== 'same-origin'))
      return send(403, { ok: false, error: '仅允许当前工作台使用视频模型' });
    const probe = req.method === 'GET';
    if (!probe && req.method !== 'POST') return send(405, { ok: false, error: '视频操作无效' });
    if (!probe && !/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || ''))
      return send(415, { ok: false, error: '视频生成需要 JSON 请求' });
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once?.('close', cancel);
    try {
      if (probe) return send(200, await run({ probe, signal: controller.signal }));
      const body = await readJson(req, maxOrder);
      if (typeof body?.project !== 'string' || typeof body.cwd !== 'string' || !body.project.trim() || !body.cwd.trim())
        fail(400, '请先选择项目');
      const project = expandHome(body.project), cwd = expandHome(body.cwd);
      const active = host.chatContexts?.get(body.sessionId);
      const root = await videoMediaRoot(project, active?.project === project && active.cwd === cwd ? undefined : cwd);
      return send(200, await run({ body, root, signal: controller.signal }));
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.code === 'ENOENT') return send(404, { ok: false, error: '未找到工作流文件或画布项目' });
      if (error instanceof ModelError || Number.isInteger(error.status))
        return send(error.status, { ok: false, error: error.message });
      return send(502, { ok: false, error: '请检查本机 ComfyUI 是否在 8188 端口运行，以及项目是否可写' });
    } finally {
      res.off?.('close', cancel);
    }
  };
}
