// 图像引擎门面（v1.8 Phase 3）：保持 lib/image-engine.js 的函数签名与行为不变，
// 内部改为经 Provider Registry 分派。新增视频/其它 Provider 时只动 registry，不改这里。
import { setTimeout as delay } from 'node:timers/promises';
import { dshCodexProvider } from './image/dsh-codex.provider.js';
import { openAICompatibleProvider, testImageApiConnection } from './image/openai-compatible.provider.js';
import { createProviderRegistry } from './registry.js';
import { imageEngineSettingsPath, normalizeImageCount, normalizeImageEngine, readImageEngineSettings } from '../host/services/image-engine-settings.js';
import { cropToRatio } from '../host/services/image-crop.js';
import {imageMediaType} from '../shared/utils/image-bytes.js';

const imageProviders = createProviderRegistry();
imageProviders.register(dshCodexProvider);
imageProviders.register(openAICompatibleProvider);

export { imageProviders };

/** In auto mode, honor one unambiguous ratio or pixel size in the request.
 * Conflicting dimensions deliberately remain auto rather than guessing. */
export function imageSizeFromPrompt(prompt) {
  const text = String(prompt || '').replace(/[：]/g, ':').replace(/[×✕]/g, 'x');
  const sizes = [];
  for (const match of text.matchAll(/(?<![\d.])(\d{2,5})\s*[xX*]\s*(\d{2,5})(?![\d.])/g)) {
    const w = Number(match[1]), h = Number(match[2]);
    if (w >= 64 && h >= 64 && w <= 10000 && h <= 10000) sizes.push([w, h]);
  }
  for (const match of text.matchAll(/(?<![\d.])(\d{1,2})\s*:\s*(\d{1,2})(?![\d.])/g)) {
    const w = Number(match[1]), h = Number(match[2]);
    const context = text.slice(Math.max(0, match.index - 16), match.index + match[0].length + 16);
    const common = new Set(['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '9:21', '21:9', '1:2', '2:1']);
    if (w > 0 && h > 0 && w <= 32 && h <= 32 && (common.has(`${w}:${h}`) || /比例|画幅|宽高比|aspect\s*ratio/i.test(context))) sizes.push([w, h]);
  }
  if (!sizes.length) return '';
  const [w, h] = sizes[0];
  if (sizes.some(([a, b]) => Math.abs(a / b - w / h) / (w / h) > 0.005)) return '';
  return w < 64 && h < 64 ? `${w * 100}x${h * 100}` : `${w}x${h}`;
}

/** The agent may omit a user's ratio when rewriting an image prompt. */
export function imageSizeFromUserMessages(messages) {
  const users = (Array.isArray(messages) ? messages : []).filter(m => m && m.role === 'user').slice(-10);
  for (let i = users.length - 1; i >= 0; i--) {
    const content = users[i].content;
    const value = typeof content === 'string' ? content : Array.isArray(content)
      ? content.filter(part => part && (part.type === 'text' || part.type === 'input_text')).map(part => part.text || '').join('\n') : '';
    const size = imageSizeFromPrompt(value);
    if (size) return size;
    // A new request for automatic proportions must not revive an older ratio.
    if (/自动比例|比例自动|不限制比例/.test(value)) return '';
  }
  return '';
}

/** Turn the composer selection into explicit model-facing composition guidance. */
export function ratioHintFor(imageSize) {
  const value = String(imageSize || '');
  const match = /^(\d+)x(\d+)$/.exec(value);
  if (!match) return '';
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!w || !h) return '';
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const divisor = gcd(w, h) || 1;
  // Keep the label identical to the composer chip. In particular, 2560×1080
  // is marketed and selected as 21:9 even though its exact reduction is 64:27.
  const labels = {
    '1024x1024': '1:1', '1536x1024': '3:2', '1024x1536': '2:3',
    '1280x960': '4:3', '960x1280': '3:4', '1920x1080': '16:9',
    '1080x1920': '9:16', '2560x1080': '21:9', '1080x2560': '9:21',
    '2048x1024': '2:1', '1024x2048': '1:2', '1280x1024': '5:4', '1024x1280': '4:5'
  };
  const ratio = labels[value] || ((w / divisor) + ':' + (h / divisor));
  const orient = w === h ? '正方形' : (w > h ? '横版' : '竖版');
  return '【画布已选输出比例，必须遵守】请以' + orient + ' ' + ratio + '（' + w + '×' + h + '）构图；这不是建议值。主体、文字和关键细节必须放在该画幅安全区内，禁止改成其他比例。';
}

export async function generateImage({ ctx, image, mask, prompt, engine, signal, background, maxAttempts, settingsOverride }) {
  const settings = settingsOverride || await readImageEngineSettings();
  const selected = normalizeImageEngine(engine || settings.engine);
  const sources=Array.isArray(image)&&image.every(b=>Buffer.isBuffer(b)||b instanceof Uint8Array)?image:[image];
  const inputs=sources.map(b=>Buffer.from(b||[]));
  if(!inputs.length||inputs.some(b=>!b.length)||inputs.some(b=>!imageMediaType(b).startsWith('image/'))){const error=new Error(!inputs.length||inputs.some(b=>!b.length)?'图片输入为空':'图片输入格式无效');error.imageRequestNotSent=true;throw error;}
  const provider = imageProviders.require(selected);
  // api Provider 现在返回 Buffer[](生成数量可能 >1);画布编辑路径恒取第一张。
  const buffers = await provider.generate({ ctx, images: inputs, mask, prompt, settings, signal,
    ...(background ? { background } : {}), ...(maxAttempts ? { maxAttempts } : {}) });
  return { engine: selected, bytes: Array.isArray(buffers) ? buffers[0] : buffers };
}

// The placeholder and the image request must agree even when the composer is in auto mode.
export function requestedChatImageSize(settings, prompt, userMessages = []) {
  return settings.imageSize && settings.imageSize !== 'auto'
    ? settings.imageSize : imageSizeFromPrompt(String(prompt || '').trim()) || imageSizeFromUserMessages(userMessages);
}

/** Generate or edit an image for the chat imagegen tool using the same route selected by the canvas. */
export async function generateChatImage({ ctx, images = [], prompt, engine, signal, userMessages = [], settingsOverride, onImage }) {
  const settings = settingsOverride || await readImageEngineSettings();
  const selected = normalizeImageEngine(engine || settings.engine);
  const inputs = images.map((item) => Buffer.from(item || [])).filter((item) => item.length);
  if (!String(prompt || '').trim()) throw new Error('图片生成提示词不能为空');
  const provider = imageProviders.require(selected);
  const trimmed = String(prompt).trim();
  const requestedSize = requestedChatImageSize(settings, trimmed, userMessages);
  const effectiveSettings = { ...settings, imageCount: 1, ...(requestedSize ? { imageSize: requestedSize } : {}) };
  const ratioHint = requestedSize ? ratioHintFor(requestedSize) : '';
  const effectivePrompt = ratioHint ? trimmed + '\n\n' + ratioHint : trimmed;
  // 数量统一在这里串行逐张:API 的 n 参数与并行请求实测都会被网关忽略/限流
  // (429 / n>1 只回一张),串行+间隔最稳,且占位数与产出张数严格一致。
  const count = normalizeImageCount(settings.imageCount);
  const outputs = [];
  // 每次请求只要一张，兼容网关意外返回多张的情况，不超出本轮总数。
  while (outputs.length < count) {
    signal?.throwIfAborted?.();
    if (outputs.length) await delay(1200, undefined, { signal });
    const produced = await provider.generate({ ctx, images: inputs, prompt: effectivePrompt, settings: effectiveSettings, signal, sizeOnEdit: true });
    const imagesOut = Array.isArray(produced) ? produced : [produced];
    if (!imagesOut.length) throw new Error('图像引擎未返回图片');
    for (const buffer of imagesOut) {
      if (!buffer?.length) throw new Error('图像引擎返回了空图片');
      const bytes = requestedSize ? await cropToRatio(ctx, buffer, requestedSize) : buffer;
      outputs.push(bytes);
      if (onImage) await onImage(bytes, outputs.length, count);
      if (outputs.length === count) break;
    }
  }
  return { engine: selected, bytes: outputs[0], images: outputs };
}

export async function imageEngineHealth(ctx) {
  const settings = await readImageEngineSettings();
  const api = await imageProviders.get('api').health();
  const dshCodex = await imageProviders.get('dsh-codex').health(ctx);
  return {
    engine: settings.engine,
    api,
    dshCodex,
    settingsPath: imageEngineSettingsPath(),
  };
}

export { testImageApiConnection, normalizeImageEngine, readImageEngineSettings };
export { imageEngineSettingsPath } from '../host/services/image-engine-settings.js';
export { writeImageEngineSettings, writeLegacyApiAuth, readLegacyApiAuth } from '../host/services/image-engine-settings.js';
