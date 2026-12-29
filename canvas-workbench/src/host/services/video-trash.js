import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, link, lstat, mkdir, readdir, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { videoRemovalInfo, videoVersionIndex } from '../../shared/utils/video-versions.js';
import { isVideoMediaId, isStoryboardFile } from './video-media.js';

const binName = '.dsh-video-trash';
const validKey = id => typeof id === 'string' && isVideoMediaId(id + '.mp4');
function fail(message, status = 409) { throw Object.assign(new Error(message), {status}); }
async function folder(root, name, create = false) {
  const path = join(root, name);
  if (create) {
    try { await mkdir(path, {mode: 0o700}); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  if (!(await lstat(path)).isDirectory() || await realpath(path) !== path)
    fail('视频目录不可用，请检查符号链接', 403);
  return path;
}
async function regular(path) {
  try {
    if (!(await lstat(path)).isFile()) fail('视频或字幕不是普通文件', 403);
    return true;
  } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}
function mediaDir(file) {
  if (isVideoMediaId(file)) return '.dsh-video-media';
  if (isStoryboardFile(file)) return 'outputs';
  fail('视频文件名无效', 400);
}
const sidecar = file => file.replace(/\.mp4$/, '.srt');
async function readEntry(bin, id, readRegular) {
  if (!validKey(id)) fail('回收记录编号无效', 400);
  const dir = await folder(bin, id);
  const data = JSON.parse(await readRegular(join(dir, 'item.json'), 512 * 1024));
  mediaDir(data.file);
  if (data.trashId !== id || typeof data.label !== 'string' || !Number.isSafeInteger(data.date) ||
      !await regular(join(dir, data.file))) fail('回收记录异常或已还原');
  return {dir, data};
}
export async function listVideoTrash(root, readRegular) {
  let bin;
  try { bin = await folder(root, binName); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const entries = [];
  for (const id of await readdir(bin)) {
    if (!validKey(id)) continue;
    try {
      const {data: {trashId, date, label, file, subtitles}} = await readEntry(bin, id, readRegular);
      entries.push({trashId, date, label, file, subtitles: !!subtitles});
    } catch { /* A damaged or partially restored entry cannot hide the others. */ }
  }
  return entries.sort((a,b) => b.date - a.date);
}

// Exclusive creation also protects a newer export that appeared after the
// confirmation. Never overwrite another file, including on external volumes.
async function moveFile(from, to) {
  if (!await regular(from)) fail('未找到要移动的文件，请检查项目目录', 404);
  try {
    try { await link(from, to); }
    catch (e) {
      if (!['EPERM','ENOSYS','ENOTSUP','EXDEV','EOPNOTSUPP'].includes(e.code)) throw e;
      await copyFile(from, to, constants.COPYFILE_EXCL);
    }
  } catch (e) {
    if (e.code === 'EEXIST') fail('原位置有同名文件，已保留两份视频，请先检查项目目录');
    throw e;
  }
  try { await unlink(from); }
  catch (e) { await unlink(to); throw e; }
}

function plan(data, dir, destination, restoring, board) {
  const {file, subtitles, trashId} = data;
  const names = [file];
  if (subtitles && isStoryboardFile(file)) names.push(sidecar(file));
  const [from, to] = restoring ? [dir, destination] : [destination, dir];
  const moved = [];
  let created = false;
  const cleanup = async () => {
    await unlink(join(dir, 'item.json')).catch(() => {});
    await rmdir(dir).catch(() => {});
  };
  return {board, trashId, restoredId: restoring ? data.node.id : undefined, detached: !!data.detached,
    main: data.main ? {file: restoring ? file : ''} : undefined,
    async apply() {
      if (!restoring) {
        await mkdir(dir, {mode: 0o700});
        created = true;
        await writeFile(join(dir, 'item.json'), JSON.stringify(data), {flag:'wx', mode:0o600});
      }
      for (const name of names) {
        await moveFile(join(from,name), join(to,name));
        moved.push(name);
      }
    },
    async rollback() {
      for (const name of moved.reverse()) await moveFile(join(to,name), join(from,name));
      if (created) await cleanup();
    },
    async finish() { if (restoring) await cleanup(); }
  };
}

export async function prepareVideoTrash(root, board, mainOutput, request, readRegular) {
  const {action, targetId, expectedFile, trashId} = request;
  const {graph, shots} = board;
  if (!graph) fail('请先保存视频节点');
  const versions = videoVersionIndex(graph, shots, mainOutput);
  if (action === 'video_trash') {
    const index = graph.nodes.findIndex(n => n.id === targetId);
    const node = graph.nodes[index];
    if (!node || !['video','output'].includes(node.type)) fail('视频节点已变动，请重新选择');
    const {file, main, keep, links, uses} = videoRemovalInfo(graph, node, mainOutput, versions);
    if (!file || file !== expectedFile || node.mediaId && node.output || main && node.output && node.output !== file)
      fail('视频已更换，请重新确认');
    if (uses.length || !main && file === mainOutput) fail('此视频仍被其他节点或剪辑引用，请先处理引用');
    const dest = await folder(root, mediaDir(file));
    if (!await regular(join(dest,file))) fail('未找到视频，可选择仅从画布移除', 404);
    const subtitles = node.sourceKey === 'montage' && isStoryboardFile(file) && await regular(join(dest,sidecar(file)));
    const take = versions.items.get(node.id);
    const data = {node:{...node}, links, positions:links.map(e=>graph.edges.indexOf(e)), index, main, keep, file, subtitles, date:Date.now(), trashId:randomUUID(),
      label:take?.name || node.label || (main ? '分镜导出' : '视频素材')};
    if (take?.kind === 'shot') data.node.takeNumber = take.number;
    if (main) { data.shots = shots; data.ratio = board.ratio; }
    const next = structuredClone(board);
    if (keep) {
      const blank = next.graph.nodes[index];
      for (const k of ['mediaId','output','label','time','takeNumber']) delete blank[k];
      if (blank.type === 'video') delete blank.duration;
    } else {
      next.graph.nodes.splice(index, 1);
      next.graph.edges = graph.edges.filter(e => !links.includes(e));
    }
    return plan(data, join(await folder(root, binName, true), data.trashId), dest, false, next);
  }
  if (!validKey(trashId)) fail('回收记录编号无效', 400);
  const {data,dir} = await readEntry(await folder(root, binName), trashId, readRegular);
  const {node, file, links, index} = data;
  if (!['video','output'].includes(node?.type) || !Array.isArray(links) ||
      links.some(e => e.from !== node.id && e.to !== node.id) ||
      !data.main && (node.mediaId || node.output) !== file) fail('回收记录无效');
  if (data.main && (!isStoryboardFile(file) || !file.startsWith('storyboard-'))) fail('分镜导出记录无效');
  const next = structuredClone(board);
  const {nodes,edges} = next.graph;
  const existing = nodes.find(n => n.id === node.id);
  const changedMain = data.main && (mainOutput || data.ratio !== board.ratio ||
    JSON.stringify(data.shots) !== JSON.stringify(shots) || existing && !edges.some(e =>
      e.to === node.id && nodes.some(n => n.id === e.from && n.type === 'storyboard')));
  if (changedMain || existing && (existing.mediaId || existing.output || existing.type !== node.type || !data.keep)) {
    // A user can reuse an empty import/generation slot before restoring. Never
    // replace that newer clip or bind an old render to a new storyboard.
    const recovered = {id:'recovered-'+randomUUID(), type:'video', x:node.x, y:node.y,
      label:data.label+' · 已还原', [isVideoMediaId(file) ? 'mediaId' : 'output']:file};
    while (nodes.some(n => Math.abs(n.x-recovered.x)<320 && Math.abs(n.y-recovered.y)<400)) recovered.y += 420;
    nodes.push(recovered);
    return plan({...data, node:recovered, main:false, detached:true}, dir, await folder(root, mediaDir(file), true), true, next);
  }
  if (existing) {
    Object.assign(existing, node, {x:existing.x, y:existing.y});
  } else {
    nodes.splice(index, 0, node);
    for (const [i,e] of links.entries()) {
      if (nodes.some(n=>n.id===e.from) && nodes.some(n=>n.id===e.to)) edges.splice(data.positions[i],0,e);
    }
  }
  const restored = videoVersionIndex(next.graph,shots,mainOutput).items.get(node.id);
  const peers = restored && versions.groups.get(restored.family);
  if (peers?.some(t => t.number === (node.takeNumber || Number(data.label.match(/ · V(\d+)$/)?.[1])))) {
    const number = peers.at(-1).number + 1;
    if (restored.kind === 'shot') node.takeNumber = number;
    else node.label = (node.label || data.label).replace(/ · V\d+$/, '') + ' · V' + number;
  }
  return plan(data, dir, await folder(root, mediaDir(file), true), true, next);
}
