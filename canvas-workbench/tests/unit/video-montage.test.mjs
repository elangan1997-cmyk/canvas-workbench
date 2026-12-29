import assert from 'node:assert/strict';
import test from 'node:test';
import { montageCaptions, montageSpec, montageSrt, planMontage } from '../../src/host/services/video-montage.js';

const meta=[{duration:2},{duration:2}];
const narration=['釉光流动','倒影慢慢清晰'];
test('剪片限制输入、语音指令、转场与镜头数量',()=>{
  for (const data of [null, [], {file:'some.mp4'}, {transition:'other'}, {transition_seconds:0},
    {voice:true}, {narration:null}, {narration:['[[rate 300]]','瓷']}, {narration:['one']},
    {narration:['','two']}, {subtitles:2}, {original_audio:'music'}]) assert.throws(()=>montageSpec(data,2));
  for (const n of [1,13]) assert.throws(()=>montageSpec({},n));
  assert.equal(montageSpec({},2).voice,false);
  assert.equal(montageSpec({narration},2).original_audio,'duck');
});
test('旁白超出镜头时降速并避开转场，SRT 时间与音轨对齐',()=>{
  const spec=montageSpec({narration},2);
  const {frames,clips,cues}=planMontage(meta,spec,[Buffer.alloc(96000*3),Buffer.alloc(96000*2)]);
  assert.equal(clips[1].overlap,10);
  assert.equal(clips[0].from,0);
  assert.equal(clips[1].from+clips[1].frames,frames);
  assert.equal(clips[0].frames,clips[1].from+clips[1].overlap);
  assert.ok(cues[0].end<clips[1].from/24 && cues[1].start>clips[0].frames/24);
  assert.ok(cues[1].end<frames/24 && cues[1].end-cues[1].start>2);
  assert.ok(clips.every(c=>c.speed<1 && c.speed*c.frames<=48.001));
  assert.match(montageSrt(cues),/00:00:00,167 --> 00:00:03,250/);
  assert.throws(()=>planMontage(meta,spec,[Buffer.alloc(96000*7)]),/缩短/);
});
test('硬切、静音字幕与短镜头不会产生三重叠化',()=>{
  const cut=planMontage(meta,montageSpec({narration,voice:false,transition:'cut'},2));
  assert.equal(cut.frames,96);
  assert.equal(cut.cues[0].end,cut.cues[1].start);
  const short=planMontage(Array(3).fill({duration:.25}),montageSpec({transition:'wipe'},3));
  assert.equal(short.frames,14);
  assert.ok(short.clips[2].from>short.clips[0].frames);
  assert.throws(()=>planMontage([{duration:241},{duration:100}],montageSpec({},2)),/5 分钟/);
});
test('换声后每句烧录字幕和配音从同一帧开始，SRT 仍按毫秒保存',()=>{
  const spec=montageSpec({narration,transition_seconds:.5},2);
  const plan = samples => planMontage(meta,spec,samples.map(n=>Buffer.alloc(n*4000)));
  const prev=plan([53,52]), next=plan([58,61]);
  const captions=montageCaptions(next.cues);
  assert.equal(next.cues[0].start,.167);
  assert.notEqual(prev.cues[1].start,next.cues[1].start);
  for (const [i,clip] of next.clips.entries()) {
    const start=clip.from+clip.overlap+4;
    assert.equal(captions[i].start*next.fps,start);
    assert.equal(captions[i].end*next.fps,start+[58,61][i]+2);
    assert.equal(captions[i].text,narration[i]);
  }
});
test('重剪沿用原始镜头和转场，替换旁白后保留旧版，拒绝已换源或断线的记录',async()=>{
  const {currentMontage,reviseMontage}=await import('../../src/host/services/video-montage.js');
  const graph={nodes:[{id:'a',type:'output',mediaId:'first.mp4'},{id:'b',type:'video',output:'last.mp4'},
    {id:'c',type:'video',sourceKey:'montage',output:'cut.mp4',content:JSON.stringify({
      ids:['a','b'],media:['first.mp4','last.mp4'],title:'釉光',transition:'wipe',narration,frames:44
    })}],edges:[{from:'b',to:'c'},{from:'a',to:'c'}]};
  const saved={board:{graph}};
  const edit=reviseMontage(saved,'c',{narration:['保留蓝釉','只改此句']});
  assert.deepEqual(edit.ids,['a','b']);
  assert.equal(edit.montage.transition,'wipe');
  assert.equal(edit.montage.voice,true);
  assert.equal(edit.montage.frames,undefined);
  assert.deepEqual(currentMontage(saved,'c').spec.narration,narration);
  assert.throws(()=>reviseMontage(saved,'c',{media:['other.mp4']}));
  assert.throws(()=>reviseMontage(saved,'a',{title:'越界'}));
  graph.nodes[0].mediaId='other.mp4';
  assert.throws(()=>currentMontage(saved,'c'),/原片/);
  graph.nodes[0].mediaId='first.mp4';
  graph.edges.pop();
  assert.throws(()=>currentMontage(saved,'c'),/连线/);
});
