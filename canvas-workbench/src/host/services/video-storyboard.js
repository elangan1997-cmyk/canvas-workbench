import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { nextVideoNumber, videoVersionIndex } from '../../shared/utils/video-versions.js';
import { constants } from 'node:fs';
import { access, lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, posix, relative, resolve, sep, win32 } from 'node:path';
import { dshHome } from './image-engine-settings.js';
import { promisify } from 'node:util';
import { decodeImageData } from '../../shared/utils/data-url.js';
import { parseImageHeaderSize } from '../../shared/utils/image-metadata.js';
import { MAX_IMAGE_BYTES, MAX_SOURCE_BYTES, sniffImageMime } from '../../shared/utils/image-types.js';
import { isVideoMediaId, isStoryboardFile } from './video-media.js';
import { listVideoTrash, prepareVideoTrash } from './video-trash.js';
import { videoResolutions } from './video-capabilities.js';

const execute = promisify(execFile);
const sizes = new Map([['16:9', [1280, 720]], ['9:16', [720, 1280]], ['1:1', [960, 960]]]);
const motions = new Set(['still', 'push', 'pull', 'left', 'right']);
const nodeTypes = new Set(['image', 'video', 'prompt', 'storyboard', 'output', 'edit', 'shot']);
const fps = 24;
const maxPixels = 50000000;
const boardFile = '.dsh-storyboard.json';
const maxBoardBytes = 512 * 1024;
const rendering = new Set();
const sceneIndexes = new Map();

function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }

function validId(value) {
  return typeof value === 'string' && value.trim() && value.length <= 128 && !/[\x00-\x1f/\\]/.test(value);
}

// References to deleted canvas elements must remain editable. Only graph edges
// are required to resolve immediately. Playback checks the saved shot sources.
function normalizeGraph(graph) {
  if (!Array.isArray(graph?.nodes) || !Array.isArray(graph.edges) ||
      graph.nodes.length > 200 || graph.edges.length > 400) fail('连线画布最多支持 200 个节点和 400 条连线');
  const adjacency = new Map();
  const nodes = graph.nodes.map((node, index) => {
    const { id, type, x, y } = node || {};
    const title = '第 ' + (index + 1) + ' 个节点';
    if (!validId(id) || adjacency.has(id) || !nodeTypes.has(type)) fail(title + '的类型或编号无效');
    if (![x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) fail(title + '的位置无效');
    adjacency.set(id, new Set());
    const result = { id, type, x, y };
    for (const key of ['elementId', 'elementIds', 'drafts', 'shotId', 'mediaId', 'output', 'label', 'content', 'sourceKey',
      'count', 'takeNumber', 'time', 'duration', 'motion', 'ratio', 'modelId', 'modelVersion', 'resolution']) {
      const value = node[key];
      if (value === undefined) continue;
      let valid;
      switch (key) {
        case 'elementId':
        case 'shotId': valid = validId(value); break;
        case 'elementIds': valid = type === 'image' && Array.isArray(value) && value.length <= 30 &&
          value.every(validId) && new Set(value).size === value.length &&
          (!value.length || node.elementId === undefined || value.includes(node.elementId)); break;
        case 'drafts': valid = type === 'storyboard' && Array.isArray(value) && value.length <= 30 &&
          value.every(prompt => typeof prompt === 'string' && prompt.length <= 2000); break;
        case 'mediaId': valid = isVideoMediaId(value); break;
        case 'output': valid = isStoryboardFile(value); break;
        case 'label': valid = typeof value === 'string' && value.length <= 256; break;
        case 'content': valid = typeof value === 'string' && value.length <= 8000; break;
        case 'sourceKey': valid = typeof value === 'string' && value.length <= 1000 && !/[\x00-\x1f/\\]/.test(value); break;
        case 'takeNumber': valid = type === 'output' && Number.isSafeInteger(value) && value > 0 && value < 1000000; break;
        case 'count': valid = Number.isInteger(value) && value >= 1 && value <= 30; break;
        case 'time':
        case 'duration': valid = Number.isFinite(value) && value >= 0 && value <= 86400; break;
        case 'motion': valid = motions.has(value); break;
        case 'ratio': valid = sizes.has(value); break;
        case 'modelId':
        case 'modelVersion': valid = type === 'output' && typeof value === 'string' &&
          ((key === 'modelId' && value === 'local') || /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)); break;
        case 'resolution': valid = type === 'output' && videoResolutions.includes(value); break;
      }
      if (!valid) fail(title + '的 ' + key + ' 无效');
      result[key] = Array.isArray(value) ? [...value] : value;
    }
    if ((result.modelVersion || result.resolution) && (!result.modelId || result.modelId === 'local'))
      fail(title + '的 API 参数缺少视频模型');
    return result;
  });
  const edgeIds = new Set();
  const edges = graph.edges.map(edge => {
    const { id, from, to } = edge || {};
    if (!validId(id) || edgeIds.has(id) || !adjacency.has(from) || !adjacency.has(to)) fail('连线编号重复或连接的节点不存在');
    if (adjacency.get(from).has(to)) fail('同一对节点之间不能重复连线');
    edgeIds.add(id);
    adjacency.get(from).add(to);
    return { id, from, to };
  });
  const active = new Set(), complete = new Set();
  function visit(id) {
    if (active.has(id)) fail('不能将节点连接回上游，请检查循环连线');
    if (complete.has(id)) return;
    active.add(id);
    for (const next of adjacency.get(id)) visit(next);
    active.delete(id);
    complete.add(id);
  }
  for (const id of adjacency.keys()) visit(id);
  return { nodes, edges };
}

function normalizeBoard(board) {
  if (!sizes.has(board?.ratio)) fail('画幅请选择 16:9、9:16 或 1:1');
  if (!Array.isArray(board.shots) || board.shots.length > 30) fail('一次最多编排 30 个分镜');
  const ids = new Set();
  const shots = board.shots.map((shot, i) => {
    const { id, elementId, duration, motion, prompt = '' } = shot || {};
    const label = '第 ' + (i + 1) + ' 镜';
    if (!validId(id) || ids.has(id) || !validId(elementId)) fail(label + '编号重复或缺少有效画布图片 ID');
    if (!Number.isFinite(duration) || duration < 0.5 || duration > 15) fail(label + '时长须在 0.5 至 15 秒之间');
    if (!motions.has(motion)) fail(label + '运镜方式无效');
    if (typeof prompt !== 'string' || prompt.length > 2000) fail(label + '描述最多 2000 个字符');
    ids.add(id);
    // Keep annotations as data only. No caller-provided paths or filter expressions.
    return { id, elementId, duration, motion, prompt };
  });
  const result = { ratio: board.ratio, shots };
  if (board.graph !== undefined) result.graph = normalizeGraph(board.graph);
  return result;
}

function localPath(path) {
  return typeof path === 'string' && !!path.trim() && !/^[\\/]{2}|[\x00-\x1f]|(?:^|[\\/])\.\.(?:[\\/]|$)/.test(path);
}

function inside(root, path) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

async function projectRoot(project, cwd) {
  if (!localPath(project) || !isAbsolute(project) || dirname(resolve(project)) === resolve(project)) fail('请先选择本地画布项目');
  if (!(await lstat(resolve(project))).isDirectory()) fail('画布项目不能是快捷方式或符号链接');
  const root = await realpath(project);
  if (cwd !== undefined && (!localPath(cwd) || !isAbsolute(cwd) || !inside(await realpath(cwd), root))) {
    fail('请在当前工作目录中选择画布项目', 403);
  }
  return root;
}

async function readRegular(path, limit) {
  const info = await lstat(path);
  if (!info.isFile()) fail('不能读取目录、符号链接或特殊文件');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const current = await file.stat();
    if (!current.isFile() || !current.size || current.size > limit) fail('文件为空或超过 ' + limit / 1048576 + ' MB');
    return await file.readFile();
  } finally { await file.close(); }
}

async function readBoard(root) {
  try {
    const value = JSON.parse(await readRegular(join(root, boardFile), maxBoardBytes));
    if (value?.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision <= 0) fail('版本无效');
    const prior = value.renderRevision;
    if (prior !== undefined && (!Number.isSafeInteger(prior) || prior <= 0 || prior >= value.revision)) fail('导出版本无效');
    return { board: normalizeBoard(value.board), revision: value.revision, renderRevision: prior };
  } catch (error) {
    if (error.code === 'ENOENT') return { board: { ratio: '16:9', shots: [] }, revision: 0 };
    fail('分镜存档损坏或不可读取，已保留原文件');
  }
}

// A render can finish after a later save. Bind the export to its revision without
// writing to the user's newer storyboard. Folder renames keep the association valid.
async function lastVideo(root, revision) {
  if (!revision) return;
  const dir = join(root, 'outputs');
  const prefix = 'storyboard-' + revision + '-';
  try {
    if (!(await lstat(dir)).isDirectory()) return;
    const videos = (await readdir(dir)).filter(name => name.startsWith(prefix) && isStoryboardFile(name));
    for (const name of videos.sort().reverse()) {
      const path = join(dir, name);
      const info = await lstat(path);
      if (info.isFile() && info.size > 0) return path;
    }
  } catch { /* An unavailable export must not block opening a storyboard. */ }
}

async function readScene(root, withFiles) {
  // Reopening or editing a prompt must not repeatedly parse every embedded preview.
  // Only cache IDs. Always reopen and validate the actual image data for a render.
  const path = join(root, 'canvas.json');
  let scene, stamp;
  try {
    const info = await lstat(path, { bigint: true });
    if (!info.isFile()) fail('请选择有效的 canvas.json 画布文件');
    stamp = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/');
    const cached = sceneIndexes.get(root);
    if (!withFiles && cached?.stamp === stamp) return cached.ids;
    scene = JSON.parse(await readRegular(path, MAX_SOURCE_BYTES));
  } catch (error) {
    if (error.status) throw error;
    fail('无法读取画布，请先保存项目并确认 canvas.json 完整');
  }
  if (!Array.isArray(scene?.elements)) fail('画布数据损坏，请先恢复画布');
  const images = new Map();
  for (const e of scene.elements) {
    if (e?.type !== 'image' || e.isDeleted || !validId(e.id)) continue;
    if (images.has(e.id)) fail('画布中有重复的图片 ID，请重新保存画布');
    images.set(e.id, withFiles ? { file: scene.files?.[e.fileId], source: e.customData?.dshSourcePath } : undefined);
  }
  if (images.size <= 10000) {
    if (sceneIndexes.size >= 8) sceneIndexes.delete(sceneIndexes.keys().next().value);
    sceneIndexes.set(root, { stamp, ids: new Set(images.keys()) });
  }
  return images;
}

export async function videoMediaRoot(project, cwd) {
  const root = await projectRoot(project, cwd);
  await readScene(root, false);
  return root;
}

function requireImages(images, shots) {
  for (const [i, shot] of shots.entries()) {
    if (!images.has(shot.elementId)) fail('第 ' + (i + 1) + ' 镜的原图已删除或尚未保存，请重新选择图片');
  }
}

async function saveBoard(root, board, revision, signal, recycle) {
  // Independent of canvas.json. An exclusive lock also covers simultaneous desktop/agent writers.
  const path = join(root, boardFile);
  const temp = path + '.' + randomUUID() + '.tmp';
  const lock = path + '.lock';
  try { await writeFile(lock, '', { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code === 'EEXIST') fail('另一个窗口正在保存分镜，请重新加载后再试', 409);
    throw error;
  }
  try {
    const current = await readBoard(root);
    if (current.revision !== revision) fail('分镜已更新，请重新加载后再保存', 409);
    let transaction;
    const checkIdle = () => {
      if (rendering.has(root) || recycle?.blocked?.()) fail('项目已切换或视频正在处理，请稍后重试', 409);
    };
    if (recycle) {
      checkIdle();
      const main = await lastVideo(root, current.revision) || await lastVideo(root, current.renderRevision);
      transaction = await prepareVideoTrash(root, current.board, basename(main || ''), recycle, readRegular);
      board = normalizeBoard(transaction.board);
    }
    // Older clients and the original Agent tool only send ratio and shots.
    // Merge under the revision lock so a concurrent graph edit cannot be lost.
    if (!board.graph && current.board.graph) board.graph = current.board.graph;
    // Existing branches are labelled with model names. Preserve their take
    // numbers across layout changes and deletions without rewriting on load.
    if (board.graph && board.graph !== current.board.graph) {
      const prior = videoVersionIndex(current.board.graph,current.board.shots).items;
      const {groups} = videoVersionIndex(board.graph,board.shots);
      for (const group of groups.values()) {
        if (group[0].kind !== 'shot') continue;
        let max = 0;
        for (const item of group) {
          const old = prior.get(item.node.id);
          if (old?.family === item.family) {
            max = Math.max(max,old.number);
            if (group.length > 1 || old.total > 1 || old.number > 1) item.node.takeNumber = old.number;
          }
        }
        if (group.length > 1 && !transaction) for (const item of group) {
          if (prior.get(item.node.id)?.family !== item.family) item.node.takeNumber = ++max;
        }
      }
    }
    const next = { board, revision: Math.max(Date.now(), current.revision + 1) };
    let renderRevision;
    if (transaction?.main) {
      const file = transaction.main.file;
      if (file) {
        renderRevision = Number(file.split('-')[1]);
        if (!renderRevision || renderRevision >= next.revision) fail('导出版本无效');
        next.output = join(root, 'outputs', file);
      }
    } else if (board.graph && current.revision && board.ratio === current.board.ratio &&
        JSON.stringify(board.shots) === JSON.stringify(current.board.shots)) {
      // Layout-only edits keep the exported movie available across restarts.
      // Store a revision number, never a caller-supplied absolute file path.
      const latest = await lastVideo(root, current.revision);
      renderRevision = latest ? current.revision : current.renderRevision || current.revision;
      const output = latest || (current.renderRevision && await lastVideo(root, current.renderRevision));
      if (output) next.output = output;
    }
    const content = JSON.stringify({ version: 1, board, revision: next.revision, renderRevision });
    if (Buffer.byteLength(content) > maxBoardBytes) fail('分镜内容过大，请缩短描述');
    await writeFile(temp, content, { flag: 'wx', mode: 0o600, signal });
    signal?.throwIfAborted();
    try {
      if (transaction) {
        checkIdle();
        await transaction.apply();
        signal?.throwIfAborted();
        checkIdle();
      }
      await rename(temp, path);
    } catch (error) {
      await transaction?.rollback();
      throw error;
    }
    if (transaction) {
      await transaction.finish();
      next.trashId = transaction.trashId;
      next.restoredId = transaction.restoredId;
      if (transaction.detached) next.detached = true;
    }
    return next;
  } finally {
    await rm(temp, { force: true }).catch(() => {});
    await rm(lock, { force: true });
  }
}

// File operations are deliberately absent from the Agent storyboard actions.
export async function videoRecycle(request) {
  const {project, cwd, action, revision, signal} = request;
  signal?.throwIfAborted();
  const root = await videoMediaRoot(project, cwd);
  if (action === 'video_bin') return {ok:true, entries:await listVideoTrash(root, readRegular)};
  if (!['video_trash','video_restore'].includes(action) || !Number.isSafeInteger(revision) || revision <= 0)
    fail('请先保存视频画布');
  try { return {ok:true, ...await saveBoard(root, null, revision, signal, request)}; }
  catch (error) {
    if (error.code === 'ENOENT') fail('未找到项目视频或回收记录，请刷新后重试', 404);
    throw error;
  }
}

export async function projectVideoImages(root, ids) {
  const images = await readScene(root, true);
  const urls = [];
  let length = 0;
  for (const id of ids) {
    if (!images.has(id)) fail('分镜图片已移除，请重新连接');
    const { bytes, codec } = await frameBytes(root, images.get(id));
    length += bytes.length;
    if (length > MAX_IMAGE_BYTES) fail('参考图合计不能超过 32 MB');
    urls.push('data:image/' + (codec === 'png' ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64'));
  }
  return urls;
}

async function frameBytes(root, image) {
  const { file, source } = image;
  let bytes;
  // The canvas keeps PSD previews as embedded PNG/JPEG even when raster files are stored by path.
  if (file?.dataURL) {
    if (typeof file.dataURL !== 'string' || file.dataURL.length > 4 * Math.ceil(MAX_IMAGE_BYTES / 3) + 128 ||
        !/^data:image\/(?:png|jpe?g);base64,/i.test(file.dataURL)) fail('请使用 32 MB 以内的 PNG 或 JPEG 预览');
    bytes = decodeImageData(file.dataURL)?.bytes;
  } else {
    const path = file?.dshPath || source;
    if (!localPath(path) || !/\.(?:png|jpe?g)$/i.test(path)) fail('请使用项目内的 PNG、JPEG，或带缩略图的 PSD');
    const target = resolve(root, path);
    if (!inside(root, await realpath(target))) fail('图片在项目外，请先将图片导入当前项目', 403);
    bytes = await readRegular(target, MAX_IMAGE_BYTES);
  }
  const mime = sniffImageMime(bytes);
  if (!['image/png', 'image/jpeg'].includes(mime) || bytes.length > MAX_IMAGE_BYTES) fail('图片数据损坏或格式不支持');
  const size = parseImageHeaderSize(bytes);
  if (!size?.width || !size.height || size.width * size.height > maxPixels ||
      Math.max(size.width, size.height) > 16384) fail('图片尺寸无效或超过 5000 万像素、单边 16384 像素');
  return { bytes, codec: mime === 'image/png' ? 'png' : 'mjpeg' };
}

// Use subpixel sampling instead of integer zoompan crop positions. Fit the image once,
// leaving room for the largest zoom and the entire pan, including landscape/portrait mixes.
function filters([width, height], motion, frames) {
  const pan = motion === 'left' || motion === 'right';
  const zoom = motion === 'still' ? 1 : 1.1;
  const w = Math.floor(width * (pan ? 10 / 11 : 1) / zoom);
  const h = Math.floor(height / zoom);
  const base = 'color=c=0x111318:s=' + width + 'x' + height + ':r=' + fps + ',format=yuv444p[bg];' +
    '[0:v]scale=' + w + ':' + h + ':force_original_aspect_ratio=decrease:flags=lanczos:out_range=tv:out_color_matrix=bt601,setsar=1,format=yuva444p[img];' +
    '[bg][img]overlay=(W-w)/2:(H-h)/2:format=yuv444,format=yuv420p';
  if (motion === 'still') return base;
  // FFmpeg perspective's "on" counts from one. All expressions below are internal constants.
  const t = '((on-1)/' + (frames - 1) + ')';
  const z = pan ? '1.1' : motion === 'push' ? '(1+0.1*' + t + ')' : '(1.1-0.1*' + t + ')';
  const shift = !pan ? '' : (motion === 'left' ? '+' : '-') + '(' + t + '-0.5)/12.1';
  const x0 = 'W*(0.5-0.5/' + z + shift + ')', x1 = 'W*(0.5+0.5/' + z + shift + ')';
  const y0 = 'H*(0.5-0.5/' + z + ')', y1 = 'H*(0.5+0.5/' + z + ')';
  return base + ',perspective=eval=frame:interpolation=cubic:x0=' + x0 + ':x1=' + x1 + ':x2=' + x0 + ':x3=' + x1 +
    ':y0=' + y0 + ':y1=' + y0 + ':y2=' + y1 + ':y3=' + y1;
}

export function videoToolPaths(tool, platform, search, home, preferred) {
  const windows = platform === 'win32';
  const path = windows ? win32 : posix;
  const dirs = (search || '').split(path.delimiter);
  if (preferred) dirs.unshift(preferred);
  if (platform === 'darwin') dirs.push('/opt/homebrew/bin', '/usr/local/bin');
  if (windows && home) dirs.push(path.join(home,'canvas-workbench','bin'));
  const files = new Set();
  for (let dir of dirs) {
    if (windows) dir = dir.trim().replace(/^"(.*)"$/, '$1');
    if (windows ? !/^[a-z]:[\\/]/i.test(dir) : !path.isAbsolute(dir) || dir.startsWith('//')) continue;
    files.add(path.join(dir, tool + (windows ? '.exe' : '')));
  }
  return [...files];
}

async function findVideoTool(tool, preferred) {
  for (const candidate of videoToolPaths(tool, process.platform, process.env.PATH, dshHome(), preferred)) {
    try { await access(candidate, constants.X_OK); return candidate; } catch {}
  }
  if (tool === 'ffprobe') fail('找不到 FFprobe，请安装完整的 FFmpeg 并检查 PATH', 503);
  fail('找不到本机 FFmpeg，请安装带 libx264 编码器的 FFmpeg 后重启工作台', 503);
}
export const findFFmpeg = () => findVideoTool('ffmpeg');
export const findFFprobe = async () => findVideoTool('ffprobe', dirname(await findFFmpeg()));

async function encode(binary, cwd, signal, args) {
  try {
    await execute(binary, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-xerror',
      '-protocol_whitelist', 'file', ...args], { cwd, signal, timeout: 120000, killSignal: 'SIGKILL', windowsHide: true });
  } catch (error) {
    signal?.throwIfAborted();
    if (error.killed) fail('本机视频渲染超时，请缩短镜头后重试', 504);
    if (/libx264|Unknown encoder/.test(error.stderr)) fail('本机 FFmpeg 不支持 libx264 编码，请安装完整版本', 503);
    fail('FFmpeg 导出失败，请检查图片能否正常打开以及磁盘剩余空间');
  }
}

// Assemble only real, project-owned generated MP4s. No image animation or
// missing-shot substitution. Copy into a private directory before decoding.
export async function joinVideoShots({ project, revision, signal, ids, checkScope }) {
  const root = await videoMediaRoot(project);
  const saved = await videoStoryboard({ project, action: 'load', signal });
  if (saved.revision !== revision) fail('分镜版本已变动，请用 video_load 核对', 409);
  const { board } = saved, graph = board.graph;
  if (!graph || !Array.isArray(ids) || ids.length < 2 || ids.length > 30 || new Set(ids).size !== ids.length)
    fail('按播放顺序指定 2 至 30 个不同的视频输出节点');
  const parts = ids.map(id => graph.nodes.find(n => n.type === 'output' && n.id === id));
  if (parts.some(n => !isVideoMediaId(n?.mediaId) || !n.mediaId.endsWith('.mp4') || (n.ratio || board.ratio) !== board.ratio))
    fail('每个镜头都需要同一画幅的模型 MP4，请先完成图生视频');
  const signature = parts.map(n => n.mediaId).join(',');
  const last = graph.nodes.find(n => n.type === 'video' && n.content === signature && isStoryboardFile(n.output));
  if (last && (await lstat(join(root, 'outputs', last.output)).catch(() => null))?.isFile())
    return { revision, project, output: join(root, 'outputs', last.output), nodeId: last.id, reused: true };
  if (graph.nodes.length >= 200) fail('画布已满，请留一个成片节点的位置');
  const dir = join(root, '.dsh-video-media'), outputDir = join(root, 'outputs');
  await mkdir(outputDir, { recursive: true });
  for (const folder of [dir, outputDir]) if (!(await lstat(folder)).isDirectory() || !inside(root, await realpath(folder)))
    fail('仅可使用当前项目的视频文件夹', 403);
  const binary = await findFFmpeg();
  const work = await mkdtemp(join(outputDir, '.dsh-join-'));
  try {
    const files = [];
    // Keep full HD clips at their requested resolution when joining them.
    const [w, h] = sizes.get(board.ratio).map(x => parts.some(n => n.resolution === '1080p') ? x * 1.5 : x);
    for (const [i, n] of parts.entries()) {
      checkScope();
      const source = join(dir, n.mediaId);
      if ((await lstat(source)).nlink !== 1) fail('文件链接不能用于合片');
      const bytes = await readRegular(source, 256 * 1024 * 1024);
      await writeFile(join(work, 'source.mp4'), bytes, { flag: 'wx', mode: 0o600, signal });
      const name = 'clip-' + i + '.mp4';
      await encode(binary, work, signal, ['-f', 'mov', '-max_pixels', '16000000', '-i', 'source.mp4', '-an', '-t', '15',
        '-vf', 'fps=24,scale=' + w + ':' + h + ':flags=lanczos:force_original_aspect_ratio=decrease,pad=' + w + ':' + h + ':(ow-iw)/2:(oh-ih)/2,setsar=1',
        '-c:v', 'libx264', '-threads', '4', '-crf', '16', '-pix_fmt', 'yuv420p', '-video_track_timescale', '24000', name]);
      await rm(join(work, 'source.mp4'));
      files.push('file ' + name);
    }
    await writeFile(join(work, 'clips.txt'), files.join('\n') + '\n', { flag: 'wx' });
    await encode(binary, work, signal, ['-f', 'concat', '-safe', '1', '-i', 'clips.txt', '-an', '-c:v', 'copy',
      '-movflags', '+faststart', 'result.mp4']);
    checkScope();
    const file = 'branch-' + revision + '-' + Date.now() + '-' + randomUUID() + '.mp4';
    const output = join(outputDir, file);
    await rename(join(work, 'result.mp4'), output);
    const nodeId = 'film-' + randomUUID();
    const films = graph.nodes.filter(n => n.type === 'video' && n.output && n.id.startsWith('film-'));
    const x = Math.min(1000000, Math.max(...graph.nodes.filter(n => !films.includes(n)).map(n => n.x)) + 350);
    let y = Math.round(parts.reduce((sum, n) => sum + n.y, 0) / parts.length);
    for (const film of films.sort((a, b) => a.y - b.y))
      if (Math.abs(x - film.x) < 310 && Math.abs(y - film.y) < 336) y = film.y + 336;
    graph.nodes.push({ id: nodeId, type: 'video', label: '成片 · ' + parts.length + ' 镜' + (films.length ? ' · V' + nextVideoNumber(films) : ''),
      content: signature, output: file, x, y: Math.min(1000000, y) });
    const next = await videoStoryboard({ project, action: 'save', revision, board, signal });
    return { project, revision: next.revision, output, nodeId };
  } finally { await rm(work, { recursive: true, force: true }).catch(() => {}); }
}

async function render(root, { board, revision }, images, signal, branch = false) {
  if (!board.shots.length) fail('请先添加分镜再导出视频');
  if (rendering.has(root) || rendering.size >= 2) fail('视频正在导出，请等待完成后再试', 409);
  rendering.add(root);
  let work;
  try {
    const binary = await findFFmpeg();
    const outputDir = join(root, 'outputs');
    try { await mkdir(outputDir); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (!(await lstat(outputDir)).isDirectory() || !inside(root, await realpath(outputDir))) fail('输出目录不能是符号链接', 403);
    work = await mkdtemp(join(outputDir, '.dsh-video-'));
    const parts = [];
    let seconds = 0, emitted = 0;
    for (const [index, shot] of board.shots.entries()) {
      signal?.throwIfAborted();
      // Round cumulative timestamps so a long sequence is accurate to half a frame.
      seconds += shot.duration;
      const frames = Math.round(fps * seconds) - emitted;
      emitted += frames;
      const part = 'clip-' + index + '.mp4';
      try {
        const { bytes, codec } = await frameBytes(root, images.get(shot.elementId));
        await writeFile(join(work, 'frame'), bytes, { flag: 'wx', mode: 0o600, signal });
        await encode(binary, work, signal, ['-f', 'image2', '-pattern_type', 'none', '-framerate', String(fps),
          '-max_pixels', String(maxPixels), '-c:v', codec, '-i', 'frame',
          '-filter_complex_threads', '2', '-filter_complex', filters(sizes.get(board.ratio), shot.motion, frames),
          '-an', '-frames:v', String(frames), '-r', String(fps), '-c:v', 'libx264', '-preset', 'veryfast',
          '-threads', '4', '-crf', '17', '-bf', '0', '-pix_fmt', 'yuv420p', '-color_range', 'tv',
          '-colorspace', 'smpte170m', '-video_track_timescale', '24000', part]);
        await rm(join(work, 'frame'));
      } catch (error) {
        signal?.throwIfAborted();
        fail('第 ' + (index + 1) + ' 镜：' + (error.status ? error.message : '无法读取原图或写入输出目录'), error.status);
      }
      parts.push('file ' + part);
    }
    // The manifest only references generated ASCII basenames, never user input.
    await writeFile(join(work, 'clips.txt'), parts.join('\n') + '\n', { flag: 'wx' });
    await encode(binary, work, signal, ['-f', 'concat', '-safe', '1', '-i', 'clips.txt', '-an', '-c:v', 'copy',
      '-movflags', '+faststart', 'result.mp4']);
    signal?.throwIfAborted();
    const output = join(outputDir, (branch ? 'branch-' : 'storyboard-') + revision + '-' + Date.now() + '-' + randomUUID() + '.mp4');
    await rename(join(work, 'result.mp4'), output);
    return output;
  } finally {
    if (work) await rm(work, { recursive: true, force: true }).catch(() => {});
    rendering.delete(root);
  }
}

/** The HTTP route scopes the workspace. Agent callers pass their bound session's project. */
export async function videoStoryboard({ project, cwd, action, board, revision, signal, targetId }) {
  try {
    signal?.throwIfAborted();
    if (!['load', 'save', 'render', 'branch'].includes(action)) fail('分镜操作无效');
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) fail('分镜版本号无效');
    const root = await projectRoot(project, cwd);
    const images = await readScene(root, action === 'render' || action === 'branch');
    if (action === 'save') {
      const next = normalizeBoard(board);
      requireImages(images, next.shots);
      return { ok: true, ...await saveBoard(root, next, revision ?? 0, signal) };
    }
    const { renderRevision, ...current } = await readBoard(root);
    if (action === 'load') {
      const output = await lastVideo(root, current.revision) || await lastVideo(root, renderRevision);
      return { ok: true, ...current, ...(output ? { output } : {}) };
    }
    if ((revision !== undefined && revision !== current.revision) ||
        (board !== undefined && JSON.stringify(normalizeBoard(board)) !== JSON.stringify(current.board))) {
      fail('分镜已更新，请先确认保存并重新加载', 409);
    }
    // A direct image → video branch reads its own connected sources. It must
    // never replace the main storyboard's shots or become its latest export.
    if (action === 'branch') {
      if (revision !== current.revision || !revision) fail('分支已变动，请保存后再生成', 409);
      const graph = current.board.graph;
      const node = graph?.nodes.find(n => n.id === targetId && n.type === 'output');
      if (!node) fail('请选择有效的视频输出节点');
      const inputs = graph.edges.filter(e => e.to === node.id).map(e => graph.nodes.find(n => n.id === e.from));
      const refs = inputs.filter(n => n.type === 'image');
      if (!refs.length || refs.some(n => !n.elementId) || inputs.some(n => n.type === 'storyboard')) fail('请单独连接参考图片');
      const branch = normalizeBoard({ ratio: node.ratio || current.board.ratio, shots: refs.map(n => ({
        id: n.id, elementId: n.elementId, duration: node.duration ?? 3, motion: node.motion || 'push'
      })) });
      requireImages(images, branch.shots);
      const output = await render(root, { board: branch, revision }, images, signal, true);
      return { ok: true, revision, output };
    }
    requireImages(images, current.board.shots);
    const output = await render(root, current, images, signal);
    return { ok: true, ...current, output };
  } catch (error) {
    if (signal?.aborted || error.status) throw error;
    fail('无法访问画布项目，请确认项目路径、读写权限和磁盘剩余空间');
  }
}
