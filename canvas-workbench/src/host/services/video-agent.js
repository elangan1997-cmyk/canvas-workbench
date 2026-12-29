import { randomUUID } from 'node:crypto';
import { lstat, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseImageHeaderSize } from '../../shared/utils/image-metadata.js';
import { decodeImageData } from '../../shared/utils/data-url.js';
import { appendAutomationOutputs } from './automation-canvas.js';
import { generateVideoFrame } from './video-frame.js';
import { readVideoSettings, publicVideoSettings } from './video-settings.js';
import { createVideoModelRunner } from './video-model.js';
import { projectVideoImages, videoMediaRoot, videoStoryboard } from './video-storyboard.js';

// Agent sees capabilities and opaque IDs only. URLs and credentials are
// resolved in the host at dispatch time, never from the graph or tool input.
export async function videoChoices() {
  const { models, defaultModelId } = publicVideoSettings(await readVideoSettings());
  return { defaultModelId, models: models.map(({ baseUrl, hasKey, ...info }) => info) };
}
export function resolveVideoChoice(catalog, node, args = {}) {
  const id = args.model_id ?? node.modelId ?? catalog.defaultModelId;
  if (id === 'local') {
    if (args.resolution || args.model_version) throw new Error('本机工作流使用内置分辨率，请勿指定 API 参数');
    return { modelId: 'local', modelVersion: undefined, resolution: undefined };
  }
  const profile = catalog.models.find(p => p.id === id);
  if (!profile) throw new Error('视频模型已删除，请用 video_load 查看可选模型');
  const revision = args.model_id ? args.model_version : node.modelVersion;
  if ((node.modelId || args.model_id) && revision !== profile.version)
    throw new Error('模型版本已变动，请先 video_load 核对，再用 model_id 和 model_version 选择');
  const resolution = args.resolution ?? (node.modelId === id ? node.resolution : null) ?? profile.defaultResolution;
  if (!profile.resolutions.includes(resolution) || !profile.durations.includes(node.duration ?? profile.defaultDuration))
    throw new Error('该视频模型可选分辨率 ' + profile.resolutions.join(' / ') + '，可选时长 ' + profile.durations.join('、') + ' 秒，请先调整节点');
  return { modelId: id, modelVersion: profile.version, resolution, duration: node.duration ?? profile.defaultDuration };
}

// Give the agent a short form for producing a visible, editable storyboard.
// A prepared graph is inert. Existing work is never implicitly replaced.
export function prepareVideoGraph(board, brief, directions) {
  const shots = board?.shots;
  if (!shots?.length || shots.length > 30 || board.graph || !brief?.trim() || brief.length > 4000 ||
      directions?.length !== shots.length || directions.some(p => !p.trim() || p.length > 4000) ||
      shots.some(s => !s.prompt?.trim())) throw new Error('请提供创意 prompt、board.ratio、完整 shots 和每镜各一条 motion_prompts，勿传 graph');
  const nodes = [], edges = [];
  const add = (id, type, x, y, data = {}) => {
    nodes.push({ id, type, x, y, ...data });
    return id;
  };
  const link = (from, to) => edges.push({ id: 'link-' + edges.length, from, to });
  const refs = [...new Set(shots.map(s => s.elementId))];
  link(add('reference', 'image', 0, 0, { elementId: refs[0], elementIds: refs }), 'plan');
  link(add('brief', 'prompt', 0, 306, { content: brief }), 'plan');
  add('plan', 'storyboard', 300, 36, { content: brief, count: shots.length, label: 'Agent · ' + shots.length + ' 镜' });
  shots.forEach((s, index) => {
    const n = index + 1, y = index * 496;
    const shot = add('shot-' + n, 'shot', 675, y, { shotId: s.id });
    const ref = add('ref-' + n, 'image', 675, y + 195, { elementId: s.elementId, elementIds: [s.elementId] });
    const edit = add('edit-' + n, 'edit', 985, y + 85, { content: '生成一张独立电影首帧。保留参考主体的造型和材质，去掉海报文字、标志与边框。' });
    const image = add('frame-' + n, 'image', 1300, y, { elementIds: [], shotId: s.id });
    const motion = add('motion-' + n, 'prompt', 1300, y + 298, { content: directions[index] });
    const output = add('out-' + n, 'output', 1610, y + 58, { sourceKey: 'branch', duration: s.duration, ratio: board.ratio, motion: s.motion });
    link('plan', shot); link(shot, edit); link(ref, edit); link(edit, image); link(image, output); link(motion, output);
  });
  return { ...board, graph: { nodes, edges } };
}

// Keep the original take and any assembled films intact. A second reference
// to the same canvas element keeps wires local without duplicating the file.
function appendVideoVariant(board, node, frame, prompt) {
  const { nodes, edges } = board.graph;
  if (nodes.length > 197 || edges.length > 398) throw new Error('请为镜头分支留出 3 个节点和 2 条连线');
  const used = new Set([...nodes, ...edges].map(item => item.id));
  let i = 1;
  while (['variant-', 'variant-frame-', 'variant-motion-', 'variant-image-link-', 'variant-text-link-'].some(prefix => used.has(prefix + i))) i++;
  const id = 'variant-' + i, image = 'variant-frame-' + i, motion = 'variant-motion-' + i;
  const height = { image: 261, prompt: 155, video: 296, edit: 224, storyboard: 394, output: 335, shot: 176 };
  const y = Math.max(...nodes.map(n => n.y + (height[n.type] || 394))) + 42;
  const x = Math.max(-1000000, node.x - 310);
  if (y + 298 > 1000000) throw new Error('下方空间不足，请整理画布后重试');
  nodes.push(
    { id: image, type: 'image', x, y, elementId: frame.elementId, elementIds: [frame.elementId], shotId: frame.shotId },
    { id: motion, type: 'prompt', x, y: y + 298, content: prompt },
    { id, type: 'output', x: x + 310, y: y + 58, sourceKey: 'branch', label: '新镜头 · ' + i,
      modelId: node.modelId || 'local', modelVersion: node.modelVersion, resolution: node.resolution,
      ratio: node.ratio || board.ratio, duration: node.duration ?? 3, motion: node.motion }
  );
  edges.push({ id: 'variant-image-link-' + i, from: image, to: id }, { id: 'variant-text-link-' + i, from: motion, to: id });
  return id;
}

export async function executeVideoNode({ args, h, project, signal, checkScope, refresh, progress,
  frame = generateVideoFrame, model = createVideoModelRunner(), choices = videoChoices, postRender }) {
  checkScope();
  const root = await videoMediaRoot(project);
  const saved = await videoStoryboard({ project: root, action: 'load', signal });
  if (args.base_revision !== saved.revision) throw new Error('分镜版本已变化，先用 video_load 核对，不要重复生成');
  const { board } = saved, { graph, shots } = board;
  const find = id => graph?.nodes.find(n => n.id === id);
  if (args.action === 'video_montage') {
    const { montageVideo,reviseMontage } = await import('./video-montage.js');
    const target = find(args.node_id);
    const edit = target?.sourceKey==='montage' ? reviseMontage(saved,args.node_id,args.montage) :
      { ids:args.node_id ? [args.node_id] : args.node_ids,montage:args.montage };
    if (args.node_id && target?.sourceKey!=='montage' && (!target || edit.montage?.narration?.length!==1))
      throw new Error('单个素材需要一条旁白。修改已有剪辑请先选中对应的剪辑版本');
    return montageVideo({root,saved,...edit,signal,checkScope,progress,render:postRender,allowRemote:args.allow_remote});
  }
  const node = find(args.node_id);
  if (args.action === 'video_post') {
    if (!node) throw new Error('未找到需要后期的视频节点');
    const { postVideo } = await import('./video-post.js');
    return postVideo({ root,saved,node,post:args.post,signal,checkScope,progress,render:postRender });
  }
  const isFrame = args.action === 'video_frame';
  if (node?.type !== (isFrame ? 'edit' : 'output')) throw new Error('请指定当前连线中的' + (isFrame ? '生图 edit' : '视频 output') + '节点 node_id');
  const sources = graph.edges.filter(e => e.to === node.id).map(e => find(e.from));
  const references = sources.filter(n => n.type === 'image');
  if (args.action === 'video_variant') {
    if (!node.mediaId && !node.output) throw new Error('请指定已完成的原视频 output 节点');
    if (typeof args.prompt !== 'string' || !args.prompt.trim() || args.prompt.length > 4000)
      throw new Error('请提供 1 至 4000 字符的新运动提示词 prompt');
    const frame = references[0];
    if (references.length !== 1 || !frame.elementId || frame.elementIds?.length > 1 || sources.some(n => n.type === 'storyboard'))
      throw new Error('原镜头须连接一张已就绪的独立首帧');
    await projectVideoImages(root, [frame.elementId]);
    const nodeId = appendVideoVariant(board, node, frame, args.prompt.trim());
    checkScope();
    const next = await videoStoryboard({ project: root, action: 'save', revision: saved.revision, board, signal });
    return { project, revision: next.revision, nodeId };
  }
  const text = sources.filter(n => n.type === 'prompt' || n.type === 'shot').map(n =>
    n.type === 'shot' ? shots.find(s => s.id === n.shotId)?.prompt ?? n.content : n.content);
  if (isFrame) text.push(node.content);
  const prompt = text.filter(Boolean).join('\n').trim();
  if (!prompt || prompt.length > 8000) throw new Error('请连接有效提示词，合计最多 8000 字');
  if (references.some(n => !n.elementId) || sources.some(n => n.type === 'storyboard') ||
      (isFrame ? references.length > 5 : references.length !== 1))
    throw new Error('请检查上游首帧。生图最多连接 5 个参考节点，图生视频需要连接一个已就绪的图片节点与提示词');
  const ids = [...new Set(references.map(n => n.elementId))];
  const receipt = {};
  const images = await projectVideoImages(root, ids);
  checkScope();
  if (isFrame) {
    const targets = graph.edges.filter(e => e.from === node.id).map(e => find(e.to));
    const target = targets[0];
    if (targets.length !== 1 || target.type !== 'image' || target.elementId || target.elementIds?.length)
      throw new Error('请将生图节点连接到一个空的图片节点，已有结果不会重复生成');
    const assets = join(root, 'assets');
    await mkdir(assets, { recursive: true });
    if (!(await lstat(assets)).isDirectory()) throw new Error('请使用项目内的素材目录');
    progress('Agent 正在用 Codex 生成分镜首帧');
    const result = await frame(h.ctx, { project: root, cwd: root, images, prompt, ratio: board.ratio },
      AbortSignal.any([signal, AbortSignal.timeout(360000)]));
    const data = decodeImageData(result.dataURL);
    const image = await h.writeManagedImage(root, 'dsh-shot-' + randomUUID() + '.' + data.ext, result.dataURL);
    const scene = await appendAutomationOutputs(h, root, [{ ...image, ...parseImageHeaderSize(data.bytes), mime: data.mime, below: true }], 'shot-' + randomUUID());
    const elementId = scene.elements.find(e => !e.isDeleted && e.customData?.dshSourcePath === image.path)?.id;
    if (!elementId) throw new Error('图片已生成但未绑定，请检查项目素材，不要重新提交');
    Object.assign(target, { elementId, elementIds: [elementId] });
    const shot = shots.find(s => s.id === target.shotId);
    if (shot) shot.elementId = elementId;
    Object.assign(receipt, { elementId, targetId: target.id, provider: 'dsh-codex' });
    refresh();
  } else {
    if (node.mediaId || node.output) throw new Error('节点已有视频，请先查看结果或新建分支');
    const catalog = await choices();
    const choice = resolveVideoChoice(catalog, node, args);
    const api = catalog.models.find(m => m.id === choice.modelId);
    if (api && args.allow_remote !== true)
      throw new Error('所选模型为 API，需用户授权发送首帧和提示词并使用额度，确认后传 allow_remote=true');
    const info = api ? { available: true, label: api.name } : await model({ probe: true, signal });
    if (info.reason === 'timeout') throw new Error('本地视频服务响应较慢，请稍后检查队列。尚未提交视频，首帧已保留');
    if (info.reason === 'missing-stage') throw new Error('当前 ComfyUI 缺少 DSH 分阶段节点，请启动工作台的本地视频引擎');
    if (!info.available) throw new Error('本地视频模型未就绪，已保留首帧。请启动 ComfyUI 并核对工作流，再单独执行 video_model');
    progress('Agent 正在用 ' + info.label + ' 生成视频');
    checkScope();
    const { mediaId } = await model({ root, signal, onProgress: message => progress(info.label + ' · ' + message),
      body: { imageData: images[0], ratio: node.ratio || board.ratio, duration: node.duration ?? 3, prompt, ...choice, allowRemote: !!api } });
    Object.assign(node, choice);
    node.mediaId = mediaId;
    node.label = info.label;
    Object.assign(receipt, { mediaId, provider: info.label });
  }
  try {
    checkScope();
    const next = await videoStoryboard({ project: root, action: 'save', revision: saved.revision, board, signal });
    return { project, revision: next.revision, nodeId: node.id, ...receipt };
  } catch {
    throw new Error('生成结果已保存在原项目，但未覆盖变化后的分镜。请用 video_load 找回并手动关联，勿重复生成。结果 ID ' + (receipt.elementId || receipt.mediaId));
  }
}
