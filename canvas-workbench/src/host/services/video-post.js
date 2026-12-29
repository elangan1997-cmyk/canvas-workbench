// Non-destructive Remotion editing. The Agent supplies timed text and trim
// points, never a script, a media path or shell arguments.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { nextVideoNumber } from '../../shared/utils/video-versions.js';
import { constants } from 'node:fs';
import { access, copyFile, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { dshHome } from './image-engine-settings.js';
import { isStoryboardFile, isVideoMediaId } from './video-media.js';
import { findFFprobe, videoStoryboard } from './video-storyboard.js';

const execute = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const allowed = ['title','subtitle','style','overlays','trim_start','trim_end','mute'];
function check(value, message) { if (!value) throw new Error(message); }
function object(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key)), '请只使用 Remotion 支持的文字、样式和时间参数');
}
function line(value, limit) {
  check(typeof value === 'string' && value.length <= limit && !/[\x00-\x08\x0b-\x1f]/.test(value), '文字格式无效或过长');
  return value.trim();
}
export function validatePost(post, duration) {
  object(post, allowed);
  const { style='cinema', mute=false, trim_start=0, trim_end=duration, overlays=[] } = post;
  const title = line(post.title ?? '', 60), subtitle = line(post.subtitle ?? '', 100);
  check(['cinema','clean','pop'].includes(style) && typeof mute === 'boolean', '请检查后期样式与静音开关');
  check([trim_start,trim_end].every(Number.isFinite) && trim_start >= 0 && trim_end <= duration + .001 &&
    trim_end - trim_start >= .1 && trim_end - trim_start <= 300, '请核对原片时间，单次可处理 0.1 至 300 秒的片段');
  check(Array.isArray(overlays) && overlays.length <= 60, '单次最多添加 60 条文字');
  check(title || subtitle || mute || trim_start || trim_end < duration || overlays.length, '请指定后期内容');
  const cues = overlays.map((cue,i) => {
    object(cue,['type','text','start','end','lane','color']);
    const { type,start,end,color,lane=i%5 } = cue;
    const text = line(cue.text, 120);
    check(text && ['danmaku','caption','label'].includes(type), '请检查第 ' + (i+1) + ' 条文字及类型');
    check([start,end].every(Number.isFinite) && start >= 0 && end > start && end <= trim_end - trim_start + .001,
      '第 ' + (i+1) + ' 条文字超出裁切后时长，请用相对秒数');
    check(Number.isInteger(lane) && lane >= 0 && lane <= 4 && (color === undefined ||
      (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))), '请检查文字颜色和弹幕轨道');
    return { type,text,start,end,lane,...(color ? {color} : {}) };
  });
  const params = { title,subtitle,style,mute,trim_start,trim_end,overlays:cues };
  check(JSON.stringify(params).length <= 8000, '后期参数超过节点文字容量，请减少条数');
  return params;
}

export async function inputFile(root, saved, node) {
  check(node && ['output','video'].includes(node.type),'请选择一个视频节点');
  const output = node.output || (node.type === 'output' && node.sourceKey !== 'branch' && saved.output ? basename(saved.output) : '');
  check(node.mediaId ? isVideoMediaId(node.mediaId) : isStoryboardFile(output), '所选节点还没有可用视频');
  const folder = join(root, node.mediaId ? '.dsh-video-media' : 'outputs');
  const path = join(folder, node.mediaId || output);
  check((await lstat(folder)).isDirectory() && await realpath(folder) === folder,'视频目录不能是链接');
  const info = await lstat(path);
  check(info.isFile() && info.nlink === 1 && info.size > 0 && info.size <= 256*1024*1024,'请选择项目内 256 MB 以内的普通视频文件');
  return path;
}

export async function inspect(path, signal) {
  const binary = await findFFprobe();
  const { stdout } = await execute(binary,['-v','error','-protocol_whitelist','file','-format_whitelist','mov,matroska,webm',
    '-show_entries','format=duration:stream=codec_type,width,height,avg_frame_rate,duration:stream_side_data=rotation','-of','json',path],
    {signal, timeout:15000,windowsHide:true});
  const {streams,format} = JSON.parse(stdout);
  const stream = streams.find(item => item.codec_type === 'video');
  let {width,height} = stream || {};
  const duration = Number(stream?.duration || format.duration);
  check(width > 0 && height > 0 && width*height <= 16777216 && Number.isFinite(duration) && duration > 0, '无法识别原片时长或大小');
  if (stream.side_data_list?.some(v => Math.abs(v.rotation)%180 === 90)) [width,height] = [height,width];
  const [n,d] = String(stream.avg_frame_rate).split('/').map(Number);
  return {width,height,duration,fps:Math.max(1,Math.min(60,Math.round(n/d) || 24)),audio:streams.some(s => s.codec_type === 'audio')};
}

// A revision re-renders the clean source with the updated settings. Never
// composite replacement text on top of pixels from an earlier text pass.
function editSource(saved, node) {
  if (node.sourceKey !== 'post' || node.type !== 'video') return { source:node };
  const {nodes,edges} = saved.board.graph;
  const incoming = edges.filter(e => e.to === node.id);
  const source = incoming.length === 1 && nodes.find(n => n.id === incoming[0].from);
  check(source && ['video','output'].includes(source.type) && source.sourceKey !== 'post',
    '后期节点缺少唯一原片，请选择未加字的源视频');
  let prior;
  try { prior = JSON.parse(node.content); } catch { throw new Error('原后期参数已丢失，请选原片重新编辑'); }
  object(prior,allowed);
  return { source,prior };
}
export async function selectedVideoInfo(project, saved, nodeId, signal) {
  const node = saved.board.graph?.nodes.find(v => v.id === nodeId);
  if (!node) return null;
  const info = {nodeId, label:node.label || '视频'};
  try {
    const {source,prior} = editSource(saved,node);
    const meta = await inspect(await inputFile(await realpath(project),saved,source),signal);
    if (prior) {
      const currentPost = validatePost(prior,meta.duration);
      return { ...info,...meta,sourceNodeId:source.id,sourceDuration:meta.duration,
        duration:currentPost.trim_end-currentPost.trim_start,currentPost };
    }
    const graph = saved.board.graph;
    const parents = graph.edges.filter(e => e.to === nodeId).map(e => graph.nodes.find(n => n.id === e.from));
    const direction = parents.find(n => n?.type === 'prompt' || n?.type === 'text')?.content;
    const shotId = parents.find(n => n?.shotId)?.shotId;
    const shot = shotId && saved.board.shots.find(s => s.id === shotId)?.prompt;
    return { ...info,...meta, shot:shot?.slice(0,400), direction:direction?.slice(0,400) };
  }
  catch { return { ...info, unavailable:true }; }
}

export async function renderLocal({work,inputProps,signal,progress}) {
  const base = join(dshHome(),'canvas-workbench');
  const config = join(base,'remotion-runtime.json');
  let runtime;
  try {
    check((await lstat(config)).isFile(),'配置不能使用链接');
    runtime = JSON.parse((await readFile(config,'utf8')).replace(/^\uFEFF/,''));
    for (const f of [runtime.node,runtime.browser,runtime.modules]) check(typeof f === 'string' && isAbsolute(f) &&
      (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(f)),'缺少路径');
    await Promise.all([access(runtime.node,constants.X_OK),access(runtime.browser,constants.X_OK),
      ...['@remotion/renderer','@remotion/bundler','remotion','react','react-dom'].map(name=>access(join(runtime.modules,name,'package.json')))]);
  } catch { throw new Error('本机 Remotion 环境未就绪。请检查工作台 remotion-runtime.json、Node 和无界面浏览器'); }
  await copyFile(join(here,'remotion-composition.jsx'),join(work,'composition.jsx'));
  await writeFile(join(work,'request.json'),JSON.stringify({modules:runtime.modules,browser:runtime.browser,inputProps,cacheRoot:base}),{mode:0o600});
  const env = {};
  for (const name of ['HOME','PATH','USERPROFILE','TMPDIR','TEMP','TMP','SystemRoot','LANG','LOCALAPPDATA','APPDATA','WINDIR','COMSPEC','PATHEXT','ProgramFiles','ProgramFiles(x86)'])
    if (process.env[name]) env[name]=process.env[name];
  signal.throwIfAborted();
  const worker = spawn(runtime.node,[join(here,'remotion-render.cjs')],{cwd:work,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let force;
  const stop = () => { worker.kill('SIGTERM'); force = setTimeout(()=>worker.kill('SIGKILL'),6000); };
  const limit = AbortSignal.any([signal,AbortSignal.timeout(20*60*1000)]);
  limit.addEventListener('abort',stop,{once:true});
  let rest='';
  worker.stdout.on('data', chunk => {
    const lines=(rest+chunk).split('\n'); rest=lines.pop().slice(-100);
    for (const line of lines) if (/^FRAME \d{1,3}$/.test(line)) progress('Remotion 正在渲染 · ' + line.slice(6) + '%');
  });
  worker.stderr.resume();
  try {
    const code = await new Promise((resolve,reject)=>{worker.once('error',reject);worker.once('close',resolve);});
    signal.throwIfAborted();
    check(!limit.aborted,'Remotion 渲染超时，原片已保留');
    check(code === 0,'Remotion 渲染失败，请核对本机组件及视频编码，原片已保留');
  } finally { clearTimeout(force); limit.removeEventListener('abort',stop); }
}

export async function postVideo({root,saved,node,post,signal,checkScope,progress,render=renderLocal}) {
  const {board,revision} = saved;
  const {nodes,edges} = board.graph;
  check(nodes.length < 200 && edges.length < 400,'请为后期节点和连线留出空间');
  object(post,allowed);
  check(Object.keys(post).length > 0,'请提供后期修改内容');
  const {source,prior} = editSource(saved,node);
  const path = await inputFile(root,saved,source);
  const work = await mkdtemp(join(tmpdir(),'dsh-remotion-'));
  try {
    await mkdir(join(work,'source'));
    const input = join(work,'source','input.mp4');
    await copyFile(path,input,constants.COPYFILE_EXCL);
    const {width,height,fps,duration} = await inspect(input,signal);
    const spec = validatePost({ ...prior, ...post },duration);
    const sourceEdges = edges.filter(e=>e.from === source.id);
    const siblings = nodes.filter(n=>n.sourceKey==='post' && sourceEdges.some(e=>e.to===n.id));
    const content = JSON.stringify(spec);
    const {trim_start,trim_end,...text} = spec;
    const trimFrames = Math.round(trim_start*fps), frames = Math.max(1,Math.round(trim_end*fps)-trimFrames);
    // Keep the source aspect ratio. H.264 requires even dimensions.
    const inputProps = { ...text, width:width+width%2,height:height+height%2,fps,frames,trimFrames };
    checkScope();
    progress('Remotion 正在准备画面与文字');
    await render({work,inputProps,signal,progress});
    checkScope();
    const outputDir=join(root,'outputs'), file='branch-'+revision+'-'+Date.now()+'-'+randomUUID()+'.mp4';
    const output=join(outputDir,file), final=join(work,'final.mp4');
    const result=await inspect(final,signal);
    check(result.width===inputProps.width && result.height===inputProps.height && Math.abs(result.duration-frames/fps)<.1,'后期成片校验未通过');
    await mkdir(outputDir,{recursive:true});
    check((await lstat(outputDir)).isDirectory() && await realpath(outputDir) === outputDir,'输出目录不能是链接');
    checkScope();
    await copyFile(final,output,constants.COPYFILE_EXCL);
    const nodeId = 'post-'+randomUUID(), x=source.x+356;
    let y=source.y;
    while (nodes.some(v => Math.abs(v.x-x)<350 && v.y < y+330 && v.y+(v.type==='video' ? 330 : 420)>y)) y+=360;
    const label = 'Remotion · '+(spec.title || '后期成片') + (siblings.length ? ' · V' + nextVideoNumber(siblings) : '');
    nodes.push({id:nodeId,type:'video',sourceKey:'post',label,content,output:file,x,y,duration:result.duration});
    edges.push({id:'post-link-'+randomUUID(),from:source.id,to:nodeId});
    try {
      checkScope();
      const next=await videoStoryboard({project:root,action:'save',revision,board,signal});
      return {project:root,nodeId,sourceNodeId:source.id,label,revision:next.revision,output,provider:'Remotion',...result};
    } catch (err) {
      throw new Error('已保留后期成片，画布版本或会话变动，未覆盖新内容。请重新读取画布，文件为 '+output);
    }
  } finally { await rm(work,{recursive:true,force:true}).catch(()=>{}); }
}
