import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readdir, writeFile, readFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { postVideo, selectedVideoInfo } from '../../src/host/services/video-post.js';
import { videoStoryboard } from '../../src/host/services/video-storyboard.js';

// Opt in with a dedicated DSH_HOME containing the local runtime configuration.
test('Remotion 本地渲染保留音频、裁切时长、原片和连接关系', {skip:!process.env.DSH_REMOTION_TEST_HOME}, async t => {
  const before = process.env.DSH_HOME;
  process.env.DSH_HOME = process.env.DSH_REMOTION_TEST_HOME;
  const root = await realpath(await mkdtemp(join(tmpdir(),'canvas-remotion-check-')));
  t.after(async () => {
    if (before === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = before;
    await rm(root,{recursive:true,force:true});
  });
  const mediaId = randomUUID()+'.mp4', path = join(root,'.dsh-video-media',mediaId);
  await mkdir(join(root,'.dsh-video-media'));
  await writeFile(join(root,'canvas.json'),'{"elements":[]}');
  const gen = spawnSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=640x360:rate=24',
    '-f','lavfi','-i','sine=frequency=400:sample_rate=48000','-t','2','-c:v','libx264','-c:a','aac',path]);
  assert.equal(gen.status,0);
  const original = await readFile(path);
  const signal = new AbortController().signal;
  const saved = await videoStoryboard({project:root,action:'save',revision:0,signal,
    board:{ratio:'16:9',shots:[],graph:{nodes:[{id:'source',type:'video',x:0,y:0,mediaId}],edges:[]}}});
  const steps = [];
  const result = await postVideo({root,saved,node:saved.board.graph.nodes[0],signal,checkScope:()=>signal.throwIfAborted(),
    progress:m=>steps.push(m),post:{trim_start:.5,trim_end:1.5,title:'蓝釉',overlays:[
      {type:'danmaku',text:'光影流动',start:0,end:1},{type:'caption',text:'陶艺测试',start:.1,end:.8}]}});
  assert.equal(result.audio,true);
  assert.equal(result.duration,1);
  assert.equal(result.width,640);
  assert.ok(steps.length>2);
  assert.deepEqual(await readFile(path),original);
  assert.equal((await readdir(join(root,'outputs'))).length,1);
  const loaded = await videoStoryboard({project:root,action:'load',signal});
  const {board} = loaded;
  assert.equal(board.graph.nodes.length,2);
  assert.equal(board.graph.edges[0].to,result.nodeId);
  assert.equal(board.graph.edges[0].from,'source');
  const selected = await selectedVideoInfo(root,loaded,result.nodeId,signal);
  assert.equal(selected.duration,1);
  assert.equal(selected.currentPost.title,'蓝釉');
  const take = await postVideo({root,saved:loaded,node:board.graph.nodes[1],signal,checkScope:()=>signal.throwIfAborted(),
    progress:m=>steps.push(m),post:{overlays:[{type:'caption',text:'只显示新字幕',start:.1,end:.9}],mute:true}});
  assert.equal(take.audio,false);
  assert.equal(take.duration,1);
  const v2=await videoStoryboard({project:root,action:'load',signal});
  assert.equal(v2.board.graph.edges[1].from,'source');
  assert.equal(v2.board.graph.edges[1].to,take.nodeId);
  assert.equal(v2.board.graph.nodes.length,3);
  const params=JSON.parse(v2.board.graph.nodes[2].content);
  assert.equal(params.title,'蓝釉');
  assert.equal(params.overlays.length,1);
  assert.equal(params.overlays[0].text,'只显示新字幕');
  assert.deepEqual(await readFile(path),original);
});
