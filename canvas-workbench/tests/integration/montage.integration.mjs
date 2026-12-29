import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { montageVideo } from '../../src/host/services/video-montage.js';
import { findFFmpeg, videoStoryboard } from '../../src/host/services/video-storyboard.js';

const enabled = process.platform === 'darwin' && !!process.env.DSH_REMOTION_TEST_HOME;

test('Remotion 按选区顺序叠化两段有声视频，保留原片，保存连线、中文配音与字幕', { skip: !enabled }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'canvas-montage-check-')));
  const before = process.env.DSH_HOME;
  t.after(async () => {
    if (before === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = before;
    await rm(root, { recursive:true, force:true });
  });
  process.env.DSH_HOME = process.env.DSH_REMOTION_TEST_HOME;
  const binary = await findFFmpeg();
  const ffmpeg = (...args) => execFileSync(binary, ['-nostdin','-loglevel','error', ...args], { timeout:30000 });
  const media = join(root, '.dsh-video-media');
  await mkdir(media);
  await writeFile(join(root, 'canvas.json'), '{"elements":[]}');
  const nodes = [], originals = new Map();
  for (const [i, id] of ['blue','red'].entries()) {
    const mediaId = randomUUID() + '.mp4', path = join(media, mediaId);
    ffmpeg('-f','lavfi','-i','color=c='+id+':size=640x360:rate=24',
      '-f','lavfi','-i','sine=frequency='+(160+i*60)+':sample_rate=48000',
      '-t','2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',path);
    originals.set(path, await readFile(path));
    nodes.push({ id, type:'video', mediaId, x:0, y:i*360 });
  }
  const signal = AbortSignal.timeout(5*60*1000);
  const saved = await videoStoryboard({ project:root, action:'save', revision:0, signal,
    board:{ ratio:'16:9', shots:[], graph:{ nodes, edges:[] } } });
  const prior = structuredClone(saved.board.graph.nodes);
  const ids = ['red','blue'], narration = ['揉泥成形','青釉入窑'], steps = [];
  const result = await montageVideo({ root, saved, ids:[...ids], signal,
    montage:{ title:'一盏青瓷', transition:'dissolve', narration:[...narration],
      voice:true, subtitles:true, original_audio:'duck' },
    checkScope:() => signal.throwIfAborted(),
    progress:(message, detail) => steps.push({ message, detail }) });
  assert.ok(steps.length > 2 && steps.every(step => typeof step.message === 'string' && step.message.trim()));
  assert.ok(result.revision > saved.revision);
  assert.equal(dirname(result.output), join(root, 'outputs'));
  assert.equal(dirname(result.srt), join(root, 'outputs'));
  assert.match(result.srt, /\.srt$/i);
  const loaded = await videoStoryboard({ project:root, action:'load', signal });
  assert.equal(loaded.revision, result.revision);
  const graph = loaded.board.graph;
  assert.equal(graph.nodes.length, prior.length + 1);
  assert.deepEqual(graph.nodes.filter(node => node.id !== result.nodeId), prior);
  assert.equal(graph.nodes.find(node => node.id === result.nodeId)?.output, basename(result.output));
  assert.deepEqual(graph.edges.filter(edge => edge.to === result.nodeId).map(edge => edge.from).sort(), [...ids].sort());
  for (const [path, bytes] of originals) assert.deepEqual(await readFile(path), bytes);

  const { streams } = JSON.parse(execFileSync(join(dirname(binary), 'ffprobe'), [
    '-v','error','-show_entries','stream=codec_type,width,height,duration','-of','json',result.output
  ], { timeout:15000, encoding:'utf8' }));
  const video = streams.find(stream => stream.codec_type === 'video');
  const audio = streams.find(stream => stream.codec_type === 'audio');
  assert.ok(video && audio && result.audio);
  const duration = Number(video.duration);
  assert.ok(video.width > video.height && duration > 3 && duration <= 4.1);
  assert.ok(Math.abs(Number(audio.duration) - duration) < .15);
  assert.ok(Math.abs(result.duration - duration) < .1);

  // The two inputs contain only low pure tones. Check for an actual voice
  // contribution above those frequencies rather than just an AAC stream.
  const speech = ffmpeg('-i',result.output,'-vn','-af','highpass=f=1500,highpass=f=1500',
    '-ac','1','-ar','16000','-f','s16le','pipe:1');
  let voiced = 0;
  for (let i = 0; i < speech.length; i += 2) if (Math.abs(speech.readInt16LE(i)) > 100) voiced++;
  assert.ok(voiced > 100, '成片中缺少可辨识的配音信号');

  // The graph lists blue first. Rendered frames must follow the reverse
  // selection order, including an overlap frame during the dissolve.
  const rgb = ffmpeg('-i',result.output,'-an','-vf','fps=24,crop=32:32:32:32,scale=1:1',
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1');
  const frames = Array.from({ length:rgb.length/3 }, (_, i) => [rgb[i*3],rgb[i*3+2]]);
  assert.ok(frames[12][0] > 160 && frames.at(-12)[1] > 160);
  assert.ok(frames.some(([red, blue]) => red > 30 && blue > 30), '叠化过程中应有红蓝混合画面');

  const srt = (await readFile(result.srt, 'utf8')).trim().replace(/\r\n/g, '\n');
  const cues = srt.split(/\n\n+/);
  assert.equal(cues.length, narration.length);
  const timestamp = value => {
    assert.match(value, /^\d\d:\d\d:\d\d,\d{3}$/);
    const [h,m,s,ms] = value.split(/[:,]/).map(Number);
    return h*3600 + m*60 + s + ms/1000;
  };
  let previous = -1;
  for (const [index, cue] of cues.entries()) {
    const [number, timing, text] = cue.split('\n');
    assert.equal(Number(number), index+1);
    assert.equal(text, narration[index]);
    const [start, end] = timing.split(' --> ').map(timestamp);
    assert.ok(start > previous && end > start && end <= duration+.1);
    previous = start;
  }
});
