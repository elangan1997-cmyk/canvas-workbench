import { randomUUID } from 'node:crypto';
import { generateChatImage, readImageEngineSettings } from '../../providers/image-engine.js';
import { decodeImageData } from '../../shared/utils/data-url.js';
import { parseImageHeaderSize } from '../../shared/utils/image-metadata.js';
import { MAX_IMAGE_BYTES, sniffImageMime } from '../../shared/utils/image-types.js';
import { respond } from '../server/http.js';

// Codex accepts dimensions divisible by 16. Keep the selected aspect ratio
// exact even on clients that ignore the model's suggested output size.
const sizes = new Map([['16:9', '1536x864'], ['9:16', '864x1536'], ['1:1', '1024x1024']]);
const maxBody = 4 * Math.ceil(MAX_IMAGE_BYTES / 3) + 128 * 1024;

class FrameError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readFrameRequest(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maxBody) throw new FrameError(413, '参考图合计不能超过 32 MB');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new FrameError(400, '分镜生图请求无效'); }
}

function imageType(bytes) {
  if (!bytes?.length || bytes.length > MAX_IMAGE_BYTES) return null;
  const mime = sniffImageMime(bytes);
  if (mime !== 'image/png' && mime !== 'image/jpeg') return null;
  const size = parseImageHeaderSize(bytes);
  if (!size?.width || !size.height || size.width * size.height > 50_000_000 || Math.max(size.width, size.height) > 16384)
    return null;
  return mime;
}

// Never forward raw provider messages. They can include credentials, request
// details or local filesystem paths. An unknown result must not be retried.
function providerFailure(error) {
  const message = String(error?.message || '');
  if (/signed out|credential|HTTP 40[13]|登录/i.test(message))
    return new FrameError(401, 'Codex 登录已失效，请在 DSH 的 Codex 插件中重新登录');
  if (/HTTP 429|quota|usage limit|rate limit/i.test(message))
    return new FrameError(429, 'Codex 图片额度不足或请求过于频繁，请稍后再试');
  if (/dsh-codex/i.test(message))
    return new FrameError(503, 'Codex 图片插件不可用，请检查插件安装并重启 DSH');
  if (/moderation|safety|content.policy|blocked/i.test(message))
    return new FrameError(422, 'Codex 未接受此生成请求，请调整提示词或参考图');
  if (/HTTP 400|HTTP 422/.test(message))
    return new FrameError(422, 'Codex 未接受图片参数，请核对参考图和提示词');
  return new FrameError(502, 'Codex 没有返回可用图片，请检查网络和插件状态。未自动重试');
}

export async function generateVideoFrame(ctx, body, signal, { settings = readImageEngineSettings, generate = generateChatImage } = {}) {
  try {
    const { project, cwd, images, prompt, ratio } = body || {};
    if (typeof project !== 'string' || !project.trim() || typeof cwd !== 'string' || !cwd.trim())
      throw new FrameError(400, '请先打开画布项目');
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 8000 || !sizes.has(ratio))
      throw new FrameError(400, '请检查提示词和画幅，提示词限 1 至 8000 字');
    if (!Array.isArray(images) || images.length > 5)
      throw new FrameError(400, '最多连接 5 张参考图');
    const config = await settings();
    if (config.corrupted || config.engine !== 'dsh-codex')
      throw new FrameError(409, '分镜生图仅使用 Codex 额度，请在工作台的图像设置中选择 Codex');
    let total = 0;
    const inputs = images.map((url, i) => {
      const image = typeof url === 'string' && decodeImageData(url);
      if (!image || imageType(image.bytes) !== image.mime)
        throw new FrameError(400, '第 ' + (i + 1) + ' 张参考图无效，请重新连接 PNG 或 JPEG');
      total += image.bytes.length;
      if (total > MAX_IMAGE_BYTES) throw new FrameError(413, '参考图合计不能超过 32 MB');
      return image.bytes;
    });
    signal.throwIfAborted();
    const size = sizes.get(ratio);
    // No request-supplied provider, URL, model, batch count or file path.
    const { bytes } = await generate({
      ctx, signal, prompt: prompt.trim(), images: inputs, engine: 'dsh-codex',
      settingsOverride: { ...config, imageCount: 1, imageSize: size, dshCodexSize: size }
    });
    signal.throwIfAborted();
    const mime = imageType(bytes);
    if (!mime) throw new FrameError(502, 'Codex 返回的图片无效或超过 32 MB，未自动重试');
    const name = '分镜-' + randomUUID().slice(0, 8) + (mime === 'image/png' ? '.png' : '.jpg');
    return { ok: true, name, dataURL: 'data:' + mime + ';base64,' + bytes.toString('base64') };
  } catch (error) {
    if (signal.aborted) throw new FrameError(504, '等待 Codex 图片超时或已取消，请先核对结果，未自动重试');
    throw error instanceof FrameError ? error : providerFailure(error);
  }
}

export function videoFrameHandler(ctx, { settings = readImageEngineSettings, generate = generateChatImage } = {}) {
  return async (req, res, { sameOriginRequest }) => {
    const send = (code, result) => respond(res, code, {
      'content-type': 'application/json', 'cache-control': 'no-store'
    }, JSON.stringify(result));
    if (!sameOriginRequest() || req.headers?.['sec-fetch-site'] === 'cross-site')
      return send(403, { ok: false, error: '仅允许当前工作台发起分镜生图' });
    if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || ''))
      return send(415, { ok: false, error: '分镜生图需要 JSON 请求' });
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once?.('close', cancel);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(360000)]);
    try {
      const body = await readFrameRequest(req);
      return send(200, await generateVideoFrame(ctx, body, signal, { settings, generate }));
    } catch (error) {
      if (controller.signal.aborted) return;
      if (signal.aborted) return send(504, { ok: false, error: '等待 Codex 返回图片超时，未自动重试' });
      const failure = error instanceof FrameError ? error : providerFailure(error);
      return send(failure.status, { ok: false, error: failure.message });
    } finally {
      res.off?.('close', cancel);
    }
  };
}
