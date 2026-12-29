import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { generateChatImage, requestedChatImageSize } from '../src/providers/image-engine.js';
import { readImageEngineSettings, normalizeImageCount, IMAGE_COUNT_VALUES } from '../src/host/services/image-engine-settings.js';
import { beginChatGeneration, endChatGeneration, noteChatGenerationCompleted } from '../src/host/services/chat-generation.js';

/** 会话 v4 的生产者归属标识(dsh-codex 同款 Object.freeze 模式)。 */
const CANVAS_MESSAGE_SOURCE = Object.freeze({ kind: 'plugin:canvas-workbench' });

const TOOL_NAME = 'imagegen';
const MAX_REFERENCE_IMAGES = 5;


function safeBaseName(value) {
  const clean = String(value || '聊天生成图片').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').trim().slice(0, 80);
  return (clean || '聊天生成图片').replace(/\.png$/i, '');
}

function generatedName(now = new Date()) {
  return `聊天生成-${now.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[:]/g, '-')}.png`;
}

async function saveOutput(directory, requested, bytes) {
  const wanted = safeBaseName(requested || generatedName()) + '.png';
  const suffix = extname(wanted) || '.png';
  const base = wanted.slice(0, -suffix.length);
  for (let index = 1; index <= 1000; index += 1) {
    const target = join(directory, index === 1 ? wanted : `${base}-${index}${suffix}`);
    // 同时完成的批次可能同名，独占创建成功才拥有该文件。
    try { await writeFile(target, bytes, { flag: 'wx' }); return target; }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  throw new Error('无法为聊天生成图片分配文件名');
}

async function resolveCanvasProjectDirectory(value) {
  const candidate = String(value || '').replace(/[\\/]+$/, '');
  if (!candidate) throw new Error('当前聊天没有画布项目');
  // 新版上下文直接保存画布项目根目录；少数旧会话保存的是聊天工作目录，
  // 真正项目位于其“画布项目/”子目录。以 canvas.json 为准，避免把聊天
  // 生成图片错误地写到 assets 所在项目的上一层。
  for (const directory of [candidate, join(candidate, '画布项目')]) {
    try {
      const info = await stat(join(directory, 'canvas.json'));
      if (info.isFile()) return directory;
    } catch {}
  }
  return candidate;
}

function collectImageRefs(content, output) {
  for (const block of Array.isArray(content) ? content : []) {
    if (block && block.type === 'image' && block.attachment) output.push(block.attachment);
    else if (block && block.type === 'tool-result') collectImageRefs(block.content, output);
  }
}

async function recentImages(ctx, exec, count) {
  const session = exec.agent && exec.agent.session;
  if (!session || typeof session.deriveMessages !== 'function') throw new Error('当前聊天无法读取历史图片');
  const refs = [];
  for (const message of session.deriveMessages()) collectImageRefs(message.content, refs);
  const selected = refs.slice(-count);
  if (selected.length !== count) throw new Error(`最近聊天中只有 ${selected.length} 张可用图片`);
  return Promise.all(selected.map(async (ref) => Buffer.from((await ctx.attachments.readImage(ref, exec.signal)).data)));
}

async function workspaceImages(ctx, exec, paths) {
  const cwd = exec.agent && exec.agent.session && exec.agent.session.header && exec.agent.session.header.cwd;
  const output = [];
  for (const raw of paths) {
    const target = await ctx.fs.resolve(String(raw), { ...(cwd ? { cwd } : {}), signal: exec.signal });
    const info = await ctx.fs.stat(target, exec.signal);
    if (!info || info.type !== 'file') throw new Error(`参考图片不存在：${raw}`);
    const maxBytes = Number(ctx.attachments?.imageLimits?.maxImageBytes) || 32 * 1024 * 1024;
    output.push(Buffer.from(await ctx.fs.readBytes(target, exec.signal, maxBytes)));
  }
  return output;
}

// —— 会话标题归档：文件夹名 = 会话标题，UI 改名后文件夹同步改名 ——

// 标题在 session/title 事件里；从活跃 session 对象倒序取最新一条。
function sessionTitleOf(session) {
  try {
    const events = session && session.events;
    if (!Array.isArray(events)) return '';
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index];
      if (event && event.type === 'session/title' && event.data && typeof event.data.title === 'string' && event.data.title.trim()) return event.data.title.trim();
    }
  } catch (err) {}
  return '';
}

function sanitizeFolderName(title) {
  const clean = String(title || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/g, '').slice(0, 60);
  return clean || '未命名会话';
}

const foldersIndexPath = () => join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'canvas-workbench', 'archive-folders.json');
async function readFolderIndex() {
  try {
    const parsed = JSON.parse(await readFile(foldersIndexPath(), 'utf8'));
    return parsed && typeof parsed === 'object' && parsed.folders && typeof parsed.folders === 'object' ? parsed.folders : {};
  } catch (err) { return {}; }
}
async function writeFolderIndex(folders) {
  const path = foldersIndexPath();
  const value = JSON.stringify({ version: 1, updatedAt: Date.now(), folders });
  await mkdir(dirname(path), { recursive: true });
  const temporary = path + '.hosttmp';
  try {
    await writeFile(temporary, value, 'utf8');
    await rename(temporary, path);
  } catch (err) {
    await writeFile(path, value, 'utf8').catch(() => {});
  }
}

const pathKey = (value) => String(value || '').replace(/\\/g, '/').replace(/\/+$/, '');
const markerPathOf = (folder) => join(folder, '.dsh-canvas-session.json');
const exists = async (path) => { try { await stat(path); return true; } catch (err) { return false; } };
async function markerSessionIdOf(folder) {
  try {
    const parsed = JSON.parse(await readFile(markerPathOf(folder), 'utf8'));
    return parsed && typeof parsed.sessionId === 'string' ? parsed.sessionId : '';
  } catch (err) { return ''; }
}

// 返回该会话的归档文件夹（不存在则创建；标题变化则把旧文件夹改名）。
// 归属靠文件夹内 .dsh-canvas-session.json 标记 + 插件数据目录的索引双重记录，
// 索引丢失时仍能靠标记识别同标题文件夹的归属，避免两个同名会话互相覆盖。
async function sessionArchiveFolder(sessionId, session, current) {
  const title = sessionTitleOf(session) || '未命名会话';
  const wantedName = sanitizeFolderName(title);
  const root = current.project || current.cwd
    ? join(await archiveBaseFor(current), 'DSH聊天生成图片')
    : await archiveBaseFor(current);
  const folders = await readFolderIndex();
  const entry = folders[sessionId];
  let folder = entry && entry.folder && String(entry.folder).replace(/\\/g, '/').indexOf('/') >= 0 ? entry.folder : '';
  // 标题没变、文件夹仍在 → 直接复用。
  if (folder && entry.title === title && pathKey(dirname(folder)) === pathKey(root) && await exists(folder)) return folder;
  // 解析目标名：同标题文件夹若归属其他会话，追加短会话号区分。
  let target = join(root, wantedName);
  if (await exists(target) && folder && pathKey(target) !== pathKey(folder)) {
    const owner = await markerSessionIdOf(target);
    if (owner && owner !== sessionId) target = join(root, wantedName + '-' + sessionId.slice(0, 4));
  }
  // 旧文件夹改名跟随新标题（仅同一 root 内移动，跨项目/目录绑定变化不搬旧文件）。
  if (folder && await exists(folder) && pathKey(folder) !== pathKey(target) && pathKey(dirname(folder)) === pathKey(root)) {
    if (await exists(target)) target = join(root, wantedName + '-' + sessionId.slice(0, 4) + '-' + Date.now().toString(36).slice(-4));
    await rename(folder, target).catch(() => { target = folder; });
  } else if (!await exists(target)) {
    await mkdir(target, { recursive: true });
  }
  await writeFile(markerPathOf(target), JSON.stringify({ sessionId, title, updatedAt: Date.now() }), 'utf8').catch(() => {});
  folders[sessionId] = { title, folder: target };
  await writeFolderIndex(folders);
  return target;
}

async function archiveBaseFor(current) {
  if (current.project) return resolveCanvasProjectDirectory(current.project);
  if (current.cwd) return current.cwd;
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'canvas-workbench', '未归档生成图');
}

function parseArgs(raw = {}) {
  const prompt = String(raw.prompt || '').trim();
  if (!prompt) throw new Error('imagegen prompt 不能为空');
  const paths = Array.isArray(raw.referenced_image_paths) ? raw.referenced_image_paths.map(String).filter(Boolean) : [];
  const count = raw.num_last_images_to_include == null ? 0 : Number(raw.num_last_images_to_include);
  if (paths.length > MAX_REFERENCE_IMAGES) throw new Error(`最多支持 ${MAX_REFERENCE_IMAGES} 张参考图片`);
  if (count && (!Number.isInteger(count) || count < 1 || count > MAX_REFERENCE_IMAGES)) throw new Error(`最近图片数量必须为 1-${MAX_REFERENCE_IMAGES}`);
  if (paths.length && count) throw new Error('referenced_image_paths 与 num_last_images_to_include 不能同时使用');
  if (raw.image_count !== undefined && !IMAGE_COUNT_VALUES.has(raw.image_count)) throw new Error('单次出图数量必须为 1、2、4、5 或 8');
  return { prompt, paths, count, imageCount: raw.image_count, outputPath: raw.output_path ? String(raw.output_path) : '' };
}

function contentOf(value) {
  const fileLine = value.file?.path
    ? `\n<output_path operation="${value.file.operation || 'create'}">${value.file.path}</output_path>`
    : value.writeError ? `\n<write_error>${value.writeError}</write_error>` : '';
  const noticeLine = value.notice ? `\n<notice>${value.notice}</notice>` : '';
  return [
    { type: 'text', text: `<canvas_image_output producer="imagegen">final</canvas_image_output>\n<image>image/png, ${value.image.width}x${value.image.height} px, ${value.image.bytes} bytes</image>${fileLine}${noticeLine}` },
    { type: 'image', attachment: value.image },
  ];
}

function routedTool(ctx, original, getChatContext) {
  return defineTool({
    name: TOOL_NAME,
    description: '聊天内生图/改图的唯一推荐入口：使用当前画布「图像引擎设置」生成或编辑图片，自动落盘归档。输入框比例优先；自动比例时必须在 prompt 保留用户明确要求的比例或尺寸。不要改用外部生图脚本。开启自动加入时，图片完成后逐张上画布。数量只按用户明确要求覆盖，不要把已由本工具批量执行的请求再次循环。',
    parameters: {
      prompt: { type: 'string', required: true, description: '完整的图片生成或编辑要求，保留用户明确要求的画幅比例或像素尺寸；不要自行更改。' },
      image_count: { type: 'integer', enum: [...IMAGE_COUNT_VALUES], description: '可选，本次输出张数。仅在用户明确要求数量时传入，未指定时省略并沿用输入框设置。相同提示要 5 张只调用一次并传 5。用户明确要 5 个不同提示各 1 张时，分 5 次调用且每次传 1，避免生成 5×5 张。参考图数量与输出数量无关。' },
      referenced_image_paths: { type: 'array', items: { type: 'string' }, description: '最多五张本地参考图片路径。' },
      num_last_images_to_include: { type: 'integer', description: '使用最近 1-5 张聊天图片。' },
      output_path: { type: 'string', description: '可选文件名；设计模式下始终归档到当前画布项目目录。' },
    },
    // 不复用 original.output：DSH 暴露的是已经编译成 JSON Schema 的对象，
    // 再传给 defineTool 会被当作 value-schema DSL 解析并在 2.0.x 启动时报错。
    // 这里保持与 dsh-codex imagegen 相同的值结构即可兼容委托结果。
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          prompt: { type: 'string', required: true },
          image: {
            type: 'object', required: true, additionalProperties: false,
            properties: {
              attachmentId: { type: 'string', required: true },
              mediaType: { type: 'string', enum: ['image/png'], required: true },
              bytes: { type: 'integer', required: true },
              width: { type: 'integer', required: true },
              height: { type: 'integer', required: true },
              name: { type: 'string' },
            },
          },
          file: {
            type: 'object', additionalProperties: false,
            properties: {
              path: { type: 'string', required: true },
              operation: { type: 'string', enum: ['create', 'update'], required: true },
            },
          },
          writeError: { type: 'string' },
          notice: { type: 'string' },
          // 多图时 execute 会写入 imageCount 供 presentResult 显示「已生成 N 张图片」，
          // 必须在 schema 里声明，否则 additionalProperties:false 会触发非致命校验告警。
          imageCount: { type: 'integer' },
          partial: { type: 'boolean' },
        },
      },
      render: (_args, value) => contentOf(value),
    },
    isConcurrencySafe: () => true,
    async execute(rawArgs, exec) {
      const sessionId = String(exec.agent && exec.agent.session && exec.agent.session.id || '');
      const current = { ...getChatContext(sessionId) };
      if (!current.designMode) {
        if (!original || typeof original.execute !== 'function') throw new Error('DSH 原生 imagegen 工具尚未就绪');
        if (rawArgs?.image_count === undefined) return original.execute(rawArgs, exec);
        const { image_count, ...nativeArgs } = rawArgs;
        return original.execute(nativeArgs, exec);
      }
      const args = parseArgs(rawArgs);
      const images = args.paths.length ? await workspaceImages(ctx, exec, args.paths) : args.count ? await recentImages(ctx, exec, args.count) : [];
      // 全批使用同一份引擎、比例和数量快照，单次覆盖不会写回用户设置。
      const settings = await readImageEngineSettings();
      const requestedCount = args.imageCount ?? normalizeImageCount(settings.imageCount);
      const userMessages = typeof exec.agent?.session?.deriveMessages === 'function' ? exec.agent.session.deriveMessages() : [];
      const imageSize = requestedChatImageSize(settings, args.prompt, userMessages);
      const batchId = beginChatGeneration({ sessionId, project: current.project, imageSize }, requestedCount);
      let value = null, count = 0, archiveDirectory = '', writeFailures = 0;
      const onImage = async (bytes, index) => {
        let path = '', writeError = '';
        try {
          if (!archiveDirectory) {
            const sessionFolder = await sessionArchiveFolder(sessionId, exec.agent?.session, current);
            const now = new Date();
            const day = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
            const blockStart = Math.floor(now.getHours() / 5) * 5;
            const block = String(blockStart).padStart(2, '0') + '-' + String(Math.min(blockStart + 5, 24)).padStart(2, '0');
            archiveDirectory = join(sessionFolder, day, block);
          }
          await mkdir(archiveDirectory, { recursive: true });
          path = await saveOutput(archiveDirectory, args.outputPath ? basename(args.outputPath) : generatedName(), bytes);
        } catch (err) {
          writeError = String(err?.message || err);
          writeFailures++;
        }
        // 文件已可读才通知画布。附件服务若失败，已写盘的图片仍能被轮询到。
        noteChatGenerationCompleted(path, batchId);
        const name = path ? basename(path) : 'generated.png';
        const ref = await ctx.attachments.saveImage({ data: bytes, mediaType: 'image/png', name });
        const item = {
          prompt: args.prompt,
          image: { attachmentId: ref.attachmentId, mediaType: 'image/png', bytes: ref.bytes, width: ref.width, height: ref.height, name },
        };
        if (path) {
          item.file = { path, operation: 'create' };
          if (!current.project) item.notice = current.cwd ? '尚未绑定画布项目，已保存到工作目录的 DSH聊天生成图片 文件夹。' : '未设置工作目录，已保存到插件的未归档生成图文件夹。';
        } else item.writeError = writeError;
        value = item;
        count = index;
        // DSH v4 需要 producer-owned source，顶层调用也要逐张写入会话。
        if (typeof exec.deferContext === 'function') {
          await exec.deferContext(createUserMessage({ content: contentOf(item), source: CANVAS_MESSAGE_SOURCE }));
        }
      };
      try {
        await generateChatImage({ ctx, images, prompt: args.prompt, userMessages, signal: exec.signal,
          settingsOverride: { ...settings, imageCount: requestedCount }, onImage });
      } catch (error) {
        // 首张请求失败维持原错误语义。用户主动取消不能伪装成工具成功。
        if (!value || exec.signal?.aborted) throw error;
        value.partial = true;
        value.notice = '本批处理未全部完成，已保留 ' + count + '/' + requestedCount + ' 张。请先核对已有结果，勿整批重复请求。';
      } finally {
        endChatGeneration(batchId);
      }
      if (requestedCount > 1) value.imageCount = count;
      if (writeFailures && requestedCount > 1) value.notice = [value.notice, writeFailures + ' 张归档失败，请从聊天附件保存。'].filter(Boolean).join(' ');
      return value;
    },
    presentCall: () => ({ card: 'generic', title: '使用画布引擎生成图片', kind: 'execute' }),
    presentResult: (_args, result) => ({
      card: 'generic',
      title: result.partial ? '本批未全部完成，已保留 ' + (result.imageCount || 1) + ' 张图片'
        : result.imageCount > 1 ? '已生成 ' + result.imageCount + ' 张图片' + (result.notice?.includes('归档失败') ? '，部分归档失败' : '')
        : result.file && !result.notice ? '图片已生成并归档到画布项目'
        : result.file ? '图片已生成（归档到聊天工作目录）'
        : result.writeError ? '图片已生成，但归档失败'
        : '图片已生成',
      content: result.content,
    }),
  });
}

/** Shadow the global imagegen tool per agent, keeping the base tool available when design mode is off. */
export function installChatImageRouter(ctx, getChatContext) {
  const installed = new Map();
  let syncing = false;
  const remove = (agent) => {
    const current = installed.get(agent);
    if (!current) return;
    installed.delete(agent);
    current.dispose();
  };
  const syncAgent = (agent) => {
    const original = ctx.tools.get(TOOL_NAME);
    const current = installed.get(agent);
    if (current && current.original === original) return;
    if (current) remove(agent);
    if (ctx.tools.get(TOOL_NAME, agent) !== original) return;
    const dispose = agent.ctx.tools.register(routedTool(ctx, original, getChatContext));
    installed.set(agent, { original, dispose });
  };
  const syncAll = () => {
    if (syncing) return;
    syncing = true;
    try {
      for (const agent of ctx.agents.list()) syncAgent(agent);
      for (const agent of [...installed.keys()]) if (ctx.agents.get(agent.id) !== agent) remove(agent);
    } finally { syncing = false; }
  };
  ctx.on('agent/created', async ({ agent }) => { syncAgent(agent); });
  ctx.on('agent/disposed', async ({ agent }) => { installed.delete(agent); });
  ctx.on('tools/change', async () => { syncAll(); });
  // UI 里改会话名后，下一条消息到达时同步归档文件夹改名（生成时也会同步）。
  ctx.on('agent/inbox/inserted', async ({ agent }) => {
    try {
      const session = agent && agent.session;
      const sid = session && session.id;
      if (!sid) return;
      const current = getChatContext(String(sid));
      if (!current || (!current.project && !current.cwd)) return;
      await sessionArchiveFolder(String(sid), session, current);
    } catch (err) {}
  });
  syncAll();
  ctx.effect(() => () => { for (const agent of [...installed.keys()]) remove(agent); }, 'canvas-workbench: chat image routing');
}
