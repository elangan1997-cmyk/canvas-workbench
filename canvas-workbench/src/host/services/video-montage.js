// Rendering and timing stay on the host. An authorized speech endpoint
// receives only the text for one cue and its synthesis parameters.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { nextVideoNumber } from '../../shared/utils/video-versions.js';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { findFFmpeg, videoStoryboard } from './video-storyboard.js';
import { inputFile, inspect, renderLocal } from './video-post.js';

import { legacyVoice, resolveSpeech, speechChoice } from './voice-choice.js';
import { synthesizeVoice } from './voice-provider.js';

const run = promisify(execFile);
const fps = 24, rate = 48000, bytesPerFrame = rate * 2 / fps;
const transitions = {dissolve:'叠化',fade:'淡黑',wipe:'柔边划入',cut:'硬切'};
const options = ['title','style','transition','transition_seconds','voice','subtitles','original_audio','narration','speech'];
const check = (ok,message) => { if (!ok) throw new Error(message); };
const seconds = f => Math.round(f*1000/fps)/1000;

export function montageSpec(data, count) {
  check((count >= 2 && count <= 12) || (count===1 && data?.narration?.length===1),'请按顺序选择 2 至 12 段视频');
  check(data && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).every(k => options.includes(k)),
    '请只提供剪辑、转场和旁白选项');
  const { title='', style='cinema', transition='dissolve', transition_seconds=.42, narration=[],
    voice=!!narration?.length, subtitles=!!narration?.length, original_audio=voice ? 'duck' : 'keep' } = data;
  const valid = text => typeof text === 'string' && text.length <= 60 && !/[\x00-\x1f\x7f]|\[\[|\]\]/.test(text);
  check(valid(title) && ['cinema','clean','pop'].includes(style),'请核对片名及字幕样式');
  check((transition === 'auto' || Object.hasOwn(transitions,transition)) && Number.isFinite(transition_seconds) &&
    transition_seconds >= .1 && transition_seconds <= 1.5, '转场时长须为 0.1 到 1.5 秒');
  check(typeof voice === 'boolean' && typeof subtitles === 'boolean' && ['duck','mute','keep'].includes(original_audio),
    '请检查配音、字幕和原声设置');
  check(Array.isArray(narration) && ((!voice && !subtitles && !narration.length) ||
    (narration.length === count && narration.every(t => valid(t) && t.trim() && (!voice || !/[<>]|\[\[|\]\]/.test(t.normalize('NFKC')))))),
    '请按选中顺序为每镜提供一句非空旁白，每句不超过 60 字，短镜头请用短句');
  return { title:title.trim(),style,transition:transition === 'auto' ? 'dissolve' : transition,
    transition_seconds,voice,subtitles,original_audio,narration:narration.map(t=>t.trim()),
    ...(data.speech!==undefined || (voice && process.platform!=='win32') ? {speech:speechChoice(data.speech===undefined ? legacyVoice : data.speech)} : {}) };
}

// Reserve overlap only once. Spoken words and their captions stay outside
// the transition. Stretch the picture, never cut off a word or speed up TTS.
export function planMontage(meta,spec,speech=[]) {
  const lengths = meta.map(m=>Math.floor(m.duration*fps));
  check(lengths.every(n=>n>=6 && n<=300*fps),'请使用 0.25 到 300 秒的视频');
  const overlap = lengths.map((n,i) => !i || spec.transition === 'cut' ? 0 :
    Math.min(Math.round(spec.transition_seconds*fps),Math.floor(Math.min(n,lengths[i-1])/3)));
  const clips = [], cues = [];
  let frames = 0;
  for (let i=0;i<meta.length;i++) {
    const from = frames-overlap[i], tail = overlap[i+1] || 0;
    const text = spec.narration[i];
    const words = spec.voice ? Math.ceil(speech[i].length/bytesPerFrame) : 0;
    const size = Math.max(lengths[i], words ? words+overlap[i]+tail+10 : 0);
    const speed = lengths[i]/size;
    check(speed >= .35,'第 '+(i+1)+' 镜配音过长，请缩短这一句旁白再试');
    clips.push({ from,frames:size,trimFrames:0,speed,overlap:overlap[i],transition:spec.transition });
    frames = from + size;
    if (text) {
      const start = from+overlap[i]+(words ? 4 : 0);
      const end = words ? start+words+2 : frames-tail;
      cues.push({start:seconds(start),end:seconds(end),text});
    }
  }
  check(frames <= 300*fps,'合片时长超过 5 分钟，请分组剪辑');
  return { clips,frames,cues,fps };
}

async function mixAudio({binary,work,meta,speech,plan,spec,signal}) {
  const video=join(work,'final.mp4'), output=join(work,'mix.mp4');
  const args=['-nostdin','-v','error','-i',video], filters=[], tracks=[];
  if (spec.voice) {
    const bed=Buffer.alloc(plan.frames*bytesPerFrame);
    speech.forEach((data,i) => data.copy(bed,(plan.clips[i].from+plan.clips[i].overlap+4)*bytesPerFrame));
    const pcm=join(work,'speech.pcm');
    await writeFile(pcm,bed);
    args.push('-f','s16le','-ar',String(rate),'-ac','1','-i',pcm);
    tracks.push('[1:a:0]');
  }
  if (spec.original_audio !== 'mute') for (const [i,clip] of plan.clips.entries()) {
    if (!meta[i].audio) continue;
    const duration=clip.frames/fps;
    const fadeIn=clip.overlap/fps || .02, fadeOut=plan.clips[i+1]?.overlap/fps || .02;
    const tempo=clip.speed<.5 ? 'atempo=0.5,atempo='+clip.speed*2 : 'atempo='+clip.speed;
    const gain=spec.voice && spec.original_audio==='duck' ? .18 : 1;
    const track='[original'+i+']';
    args.push('-protocol_whitelist','file','-format_whitelist','mov,matroska,webm','-i',meta[i].path);
    filters.push('['+(tracks.length+1)+':a:0]aresample=48000,'+tempo+',atrim=duration='+duration+
      ',asetpts=PTS-STARTPTS,afade=t=in:d='+fadeIn+',afade=t=out:st='+(duration-fadeOut)+':d='+fadeOut+
      ',volume='+gain+',adelay='+Math.round(clip.from*1000/fps)+':all=1'+track);
    tracks.push(track);
  }
  if (!tracks.length) return video;
  filters.push(tracks.join('')+'amix=inputs='+tracks.length+':duration=longest:normalize=0,alimiter=limit=0.95:latency=1,apad,atrim=duration='+plan.frames/fps+'[audio]');
  await run(binary,[...args,'-filter_complex',filters.join(';'),'-map','0:v:0','-map','[audio]',
    '-c:v','copy','-c:a','aac','-b:a','160k','-movflags','+faststart',output],{signal,timeout:120000,windowsHide:true});
  return output;
}

export function montageSrt(cues) {
  const stamp = t=>new Date(Math.round(t*1000)).toISOString().slice(11,23).replace('.',',');
  return cues.map(({start,end,text},i)=>[String(i+1),stamp(start)+' --> '+stamp(end),text,''].join('\n')).join('\n');
}

// Project and SRT timestamps are rounded to milliseconds. Restore their
// original frame boundaries before Remotion compares each cue to a frame.
export function montageCaptions(cues) {
  const onFrame = time => Math.round(time * fps) / fps;
  return cues.map(({start,end,text})=>({type:'caption',start:onFrame(start),end:onFrame(end),text}));
}

// Reopen only the saved edit recipe, never a file path or renderer props
// supplied in the node text. All sources must still be connected.
export function currentMontage(saved,id) {
  const graph=saved.board.graph;
  const node=graph?.nodes.find(n=>n.id===id);
  check(node?.type==='video' && node.sourceKey==='montage' && node.output,'请选中已完成的剪辑节点，或选择两段以上的源视频');
  let data;
  try { data=JSON.parse(node.content); } catch { throw new Error('剪辑记录已损坏，请重新选择原片'); }
  const ids=data?.ids;
  const edges=graph.edges.filter(e=>e.to===id);
  check(Array.isArray(ids) && ids.length===edges.length && new Set(ids).size===ids.length &&
    ids.every((v,i)=>edges.some(e=>e.from===v) && graph.nodes.some(n=>n.id===v &&
      ['output','video'].includes(n.type) && (!data.media || data.media[i]===(n.mediaId || n.output || basename(saved.output || ''))))),
    '原片或连线已变化，请重新选择要剪辑的源视频');
  const spec=montageSpec(Object.fromEntries(options.filter(k=>Object.hasOwn(data,k)).map(k=>[k,data[k]])),ids.length);
  return {ids,spec};
}

export function reviseMontage(saved,id,changes) {
  check(changes && typeof changes==='object' && !Array.isArray(changes) && Object.keys(changes).length,
    '请指定要修改的旁白、转场或样式');
  const {ids,spec}=currentMontage(saved,id);
  return {ids,montage:montageSpec({...spec,...changes},ids.length)};
}

export async function montageVideo({root,saved,ids,montage,allowRemote,signal,checkScope,progress,render=renderLocal}) {
  const {board,revision}=saved;
  check(Array.isArray(ids) && new Set(ids).size===ids.length && board.graph,'请在画布按顺序选择不同的视频');
  const spec=montageSpec(montage,ids.length);
  const {nodes,edges}=board.graph;
  check(nodes.length<200 && edges.length+ids.length<=400,'请为成片和连线留出空间');
  const sources=ids.map(id=>nodes.find(n=>n.id===id));
  check(sources.every(Boolean),'视频选区已改变，请重新选择');
  const siblings=nodes.filter(n=>n.sourceKey==='montage' && ids.every(id=>edges.some(e=>e.from===id && e.to===n.id))
    && edges.filter(e=>e.to===n.id).length===ids.length);
  const nodeId='montage-'+randomUUID(),label='剪辑 · '+(spec.title || ids.length+' 镜成片')+
    (siblings.length ? ' · V' + nextVideoNumber(siblings) : '');
  const x=Math.max(...sources.map(n=>n.x))+356;
  let y=Math.round(sources.reduce((sum,n)=>sum+n.y,0)/ids.length);
  while (nodes.some(n=>Math.abs(n.x-x)<350 && n.y<y+350 && n.y+ (n.type==='video'?350:450)>y)) y+=360;
  check(Math.abs(x)<=1e6 && Math.abs(y)<=1e6,'画布边缘空间不足，请将选中的节点移向中心');
  const preview={type:'video',id:nodeId,x,y,label,narration:spec.narration,transition:transitions[spec.transition]};
  const stage=(step,message,percent)=>{
    signal.throwIfAborted(); checkScope();
    progress(message,{step,total:5,percent,nodeIds:ids,preview});
  };
  stage(1,'核对 '+ids.length+' 段视频和镜头顺序',2);
  const synth=spec.voice && await resolveSpeech(spec.speech,allowRemote);
  if (synth) {
    spec.speech ??= {id:synth.profile.id,version:synth.profile.version,voice:synth.voice,speed:synth.speed};
    preview.speech=spec.speech;
  }
  const work=await mkdtemp(join(tmpdir(),'dsh-montage-'));
  try {
    const binary=await findFFmpeg();
    await mkdir(join(work,'source'));
    const meta=[], speech=[];
    let total=0;
    for (const [i,node] of sources.entries()) {
      const path=await inputFile(root,saved,node);
      const media=await inspect(path,signal);
      total+=media.duration;
      check(total<=420 && media.duration>=.25 && media.duration<=300,'素材时长过长或不足 0.25 秒，请先裁切或分组');
      await copyFile(path,join(work,'source','clip-'+i+'.mp4'),constants.COPYFILE_EXCL);
      meta.push({...media,path});
    }
    stage(2,'编排镜头 · '+transitions[spec.transition],10);
    if (spec.voice) for (const [i,text] of spec.narration.entries()) {
      stage(2,'配音 '+(i+1)+'/'+ids.length+' · '+synth.voice+' · '+synth.speed+'×',10+Math.round(15*i/ids.length));
      try {
        const choice=spec.speech.id==='local' ? synth : await resolveSpeech(spec.speech,allowRemote);
        checkScope(); signal.throwIfAborted();
        speech.push(await synthesizeVoice({...choice,text,index:i,work,binary,signal}));
      } catch (error) {
        signal.throwIfAborted();
        throw new Error('第 '+(i+1)+' 镜配音失败。'+error.message);
      }
    }
    const plan=planMontage(meta,spec,speech);
    preview.duration=seconds(plan.frames);
    const hasOriginal=meta.some(m=>m.audio);
    const media=sources.map(n=>n.mediaId || n.output || basename(saved.output || ''));
    const content=JSON.stringify({ids,...spec,...plan,hasOriginal,media});
    check(content.length<=8000,'剪辑信息过长，请减少镜头或精简旁白');
    const {clips,frames,cues}=plan;
    const scale=Math.min(1280/Math.max(meta[0].width,meta[0].height),2.5);
    const even=n=>Math.max(2,Math.round(n*scale/2)*2);
    const width=even(meta[0].width), height=even(meta[0].height);
    const inputProps={width,height,frames,fps,clips,mute:true,title:spec.title,style:spec.style,
      overlays:spec.subtitles ? montageCaptions(cues) : []};
    stage(3,(spec.subtitles?'同步字幕与画面':'排列画面')+' · '+seconds(frames)+' 秒',25);
    const rendering='Remotion 合成 '+ids.length+' 镜 · '+transitions[spec.transition]+(spec.subtitles?' · 字幕':'')+(spec.voice?' · 配音':'');
    stage(4,rendering,28);
    await render({work,inputProps,signal,progress:msg=>{
      const pct=Number(msg.match(/(\d+)%/)?.[1]||0);
      progress(rendering,{step:4,total:5,percent:28+Math.round(pct*.64),nodeIds:ids,preview});
    }});
    stage(5,'混合音轨并校验成片',94);
    // Mix the exact same snapshots the renderer saw, even if an external editor changed the project files.
    if (render===renderLocal) meta.forEach((m,i)=>{m.path=join(work,'dist','public','clip-'+i+'.mp4');});
    const final=await mixAudio({binary,work,meta,speech,plan,spec,signal});
    const result=await inspect(final,signal);
    check(result.width===width && result.height===height && Math.abs(result.duration-frames/fps)<.09 &&
      (result.audio || (!spec.voice && (spec.original_audio==='mute' || !meta.some(m=>m.audio)))),'音视频校验未通过，原片已保留');
    const dir=join(root,'outputs'), file='branch-'+revision+'-'+Date.now()+'-'+randomUUID()+'.mp4';
    const output=join(dir,file), srt=spec.subtitles ? output.slice(0,-4)+'.srt' : undefined;
    await mkdir(dir,{recursive:true});
    check((await lstat(dir)).isDirectory() && await realpath(dir)===dir,'输出目录不能是链接');
    stage(5,'成片连回 '+ids.length+' 个源视频',98);
    await copyFile(final,output,constants.COPYFILE_EXCL);
    nodes.push({id:nodeId,type:'video',sourceKey:'montage',label,content,output:file,x,y,duration:result.duration});
    for (const id of ids) edges.push({id:'montage-link-'+randomUUID(),from:id,to:nodeId});
    try {
      if (srt) await writeFile(srt,montageSrt(cues),{flag:'wx'});
      checkScope();
      const next=await videoStoryboard({project:root,action:'save',revision,board,signal});
      return {project:root,nodeId,sourceNodeIds:ids,label,revision:next.revision,output,srt,provider:'Remotion',
        transition:spec.transition,voice:spec.voice?spec.speech.voice:false,speech:spec.voice?spec.speech:undefined,subtitles:spec.subtitles,cues,...result};
    } catch (e) {
      throw new Error('成片已保留，未能同步画布，请重新读取。'+e.message+' · '+output);
    }
  } finally { await rm(work,{recursive:true,force:true}).catch(()=>{}); }
}
