import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {completeLayerPlan,completeLayerAudit,deduplicateCompleteText,reuseCompleteMaterials,layeredDeliveryAccepted} from '../../src/host/services/layered-complete-policy.js';
import {prepareLayerSourceHd} from '../../src/host/services/layered-source-hd.js';
import {codexImageRequestOptions} from '../../src/providers/image/dsh-codex.provider.js';
import {recoverCompleteText} from '../../src/host/services/layered-complete-text.js';

test('painting never inherits acceptance from a composite-only or practical completion flag',()=>{
 const task={splitMode:'painting',completionPolicy:'practical',completeness:{complete:true,practicalAccepted:true,paintingAccepted:true},assemblyCheck:{complete:true,verified:true},sourceFidelity:{verified:true},paintabilityCheck:{verified:false}};
 assert.equal(layeredDeliveryAccepted(task),false);task.paintabilityCheck.verified=true;assert.equal(layeredDeliveryAccepted(task),true);task.assemblyCheck.complete=false;assert.equal(layeredDeliveryAccepted(task),false);
});

test('complete policy separates product/text without matting rectangular photo panels, and audit rejects flattened text',()=>{
 const rows=completeLayerPlan([{id:'b',type:'background',enabled:true},{id:'p',type:'image',visualKind:'product',sourceRegion:true,enabled:true},
 {id:'photo',type:'image',visualKind:'photo-panel',enabled:true},{id:'t',type:'text',sourceParentId:'p',sourceTextFallback:true,textMode:'image',enabled:false}]);
 assert.equal(rows[1].extractionMode,'cutout');assert.equal(rows[1].sourceRegion,undefined);assert.equal(rows[1].preserveSource,false);
 assert.equal(rows[2].extractionMode,'photo');assert.equal(rows[2].sourceRegion,true);assert.equal(rows[3].enabled,true);assert.equal(rows[3].textMode,'editable');
 assert.deepEqual(completeLayerAudit(rows).rasterText,['t']);rows[3].nativeText=true;assert.equal(completeLayerAudit(rows).complete,true);
});

test('explicit Codex image size is validated independently of the prompt',()=>{
 assert.deepEqual(codexImageRequestOptions({dshCodexSize:'3840x2720'}),{size:'3840x2720',quality:'high'});
 assert.throws(()=>codexImageRequestOptions({dshCodexSize:'3844x2728'}),/16/);assert.throws(()=>codexImageRequestOptions({dshCodexSize:'9999x9999'}));
 assert.deepEqual(codexImageRequestOptions(),{});
});

test('HD preprocessing persists the returned master, separately aligns original evidence and never buys it twice',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'layer-hd-'));t.after(()=>rm(dir,{recursive:true,force:true}));const original=join(dir,'source.png');await writeFile(original,'original');
 const task={directory:dir,source:original,width:1922,height:1364,engine:'dsh-codex',maxImageRequests:1,generationAttempts:0};let generated=0,referenceInput;
 const runtime={ctx:{},save:async()=>{},generate:async args=>{generated++;assert.equal(args.maxAttempts,1);assert.equal(args.settingsOverride.dshCodexSize,'3840x2720');return {bytes:Buffer.from('HD')};},pixel:async spec=>{
  if(spec.operation==='inspect'){if(spec.output)await writeFile(spec.output,await readFile(spec.input));return spec.input===original?{width:1922,height:1364}:{width:3840,height:2720};}
  if(spec.operation==='reference-canvas'){referenceInput=spec.input;await writeFile(spec.output,'aligned original');return {};}
  throw Error(spec.operation);
 }};
 await prepareLayerSourceHd(task,{},new AbortController().signal,runtime);await prepareLayerSourceHd(task,{},new AbortController().signal,runtime);
 assert.equal(generated,1);assert.equal(task.generationAttempts,1);assert.equal(referenceInput,original);assert.notEqual(task.source,task.analysisSource);
 assert.equal(task.sourceHd.resolutionGoalMet,true);assert.equal(await readFile(task.analysisSource,'utf8'),'HD');assert.equal(await readFile(task.source,'utf8'),'aligned original');assert.equal(await readFile(original,'utf8'),'original');
});

test('complete text deduplication removes an OCR duplicate only when every character is already represented',()=>{
 const rows=[{id:'a',type:'text',enabled:true,nativeText:true,text:'奶茶',x:0,y:0,width:40,height:20},
 {id:'price',type:'text',enabled:true,nativeText:true,text:'16/M',x:60,y:0,width:40,height:20},
 {id:'covered',type:'text',sourceTextSupplement:true,enabled:true,text:'奶茶 16/M',x:0,y:0,width:100,height:20},
 {id:'incomplete',type:'text',sourceTextSupplement:true,enabled:true,text:'奶茶 16/M 18/L',x:0,y:0,width:130,height:20}];
 deduplicateCompleteText(rows);assert.equal(rows[2].enabled,false);assert.equal(rows[3].enabled,true,'a missing price cannot disappear with a duplicate row');
});

test('an unconfirmed source glyph is explicitly non-editable even when independent separation is complete',()=>{
 const report=completeLayerAudit([{id:'t',type:'text',enabled:true,nativeText:true},{id:'tiny',type:'image',enabled:true,visualKind:'graphic',extractionMode:'cutout',unresolvedAsGlyph:true,typographyKind:'unreadable',sourceGlyphReason:'原图微字无法确认'}]);
 assert.equal(report.complete,true);assert.equal(report.allTextEditable,false);assert.equal(report.unconfirmedGlyphs[0].id,'tiny');assert.equal(report.editableText,1);
});

test('ignored single-image resolution triggers bounded resumable model tiles, never interpolation labelled as HD',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'layer-hd-tiles-'));t.after(()=>rm(dir,{recursive:true,force:true}));const original=join(dir,'original.png'),candidate=join(dir,'candidate.png');await writeFile(original,'original');await writeFile(candidate,'small');
 const task={directory:dir,source:original,suppliedHdSource:candidate,width:1922,height:1364,engine:'dsh-codex',maxImageRequests:2,generationAttempts:0};let calls=0;
 const runtime={ctx:{},save:async()=>{},generate:async()=>{calls++;return {bytes:Buffer.from('tile')};},pixel:async spec=>{
  if(spec.operation==='inspect')return spec.input===original?{width:1922,height:1364}:{width:1490,height:1056};
  if(spec.operation==='analysis-crop'){await writeFile(spec.output,'crop');return {};}
  if(spec.operation==='stitch-hd-tiles'){assert.equal(spec.tiles.length,4);await writeFile(spec.output,'stitched');return {width:2700,height:1916};}
  if(spec.operation==='reference-canvas'){await writeFile(spec.output,'aligned');return {};}
  throw Error(spec.operation);
 }};
 await assert.rejects(prepareLayerSourceHd(task,{},new AbortController().signal,runtime),/额度/);
 assert.equal(calls,2);task.maxImageRequests=4;await prepareLayerSourceHd(task,{},new AbortController().signal,runtime);
 assert.equal(calls,4,'already returned sibling tiles are reused');assert.equal(task.generationAttempts,4);assert.equal(task.sourceHd.resolutionGoalMet,true);assert.equal(task.sourceHd.tiled,true);
});

test('renumbered artwork text never inherits an unrelated old price cache',()=>{
 const cup={id:'cup',type:'image',name:'原杯',file:'/cached-cup.png'},oldPrice={id:'text-011',type:'text',text:'元',x:800,y:200,file:'/old-price.png'};
 const art={id:'text-011',type:'image',name:'Nature',text:'Nature',typographyKind:'handwriting',x:100,y:300};
 const result=reuseCompleteMaterials([{id:'cup',type:'image'},art],[cup,oldPrice],[cup]);
 assert.equal(result[0].file,cup.file);assert.deepEqual(result[1],art);assert.equal(result[1].file,undefined);
});

test('physical-print classification accepts a single flat model decision without changing ordinary copy',async t=>{
 const root=await mkdtemp(join(tmpdir(),'print-role-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const task={directory:root,source:'original',width:100,height:100,analysisModel:{provider:'ds',model:'current'},elements:[{id:'cup',name:'杯子',description:'实物杯身',type:'image',visualKind:'product',enabled:true,x:0,y:0,width:100,height:100},{id:'brand',name:'杯身品牌',type:'text',enabled:true,text:'品牌',x:30,y:30,width:20,height:10}]};
 const ctx={attachments:{saveImage:async()=>({id:'source'})},llm:{prepareCall:async()=>({config:{},stream:async function*(){yield{type:'text-delta',index:0,text:'{"id":"brand","embedded":true,"reason":"印在杯上"}'};yield{type:'finish',reason:{kind:'stop'}};}})}};
 const result=await recoverCompleteText(ctx,task,['brand'],async spec=>writeFile(spec.output,'source'),new AbortController().signal,{roleOnly:true});
 assert.equal(result.elements[1].enabled,false);assert.equal(result.elements[1].embeddedInMaterial,true);assert.equal(task.elements[1].enabled,true,'caller commits the independent decision');
});


test('a complete empty model issue array preserves visible source ink as an honest glyph instead of failing the whole document',async t=>{
 for(const [ink,response] of [[true,'{"issues":[],"uncertain":true}'],[false,'{"issues":[],"uncertain":true}'],[true,'{"issues":[{"id":"text-1","text":"","reason":"原图严重模糊，不能编造"}]}']]){
 const dir=await mkdtemp(join(tmpdir(),'empty-text-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const ctx={attachments:{saveImage:async()=>({id:'source'})},llm:{prepareCall:async()=>({config:{},stream:async function*(){yield{type:'text-delta',index:0,text:response};yield{type:'finish',reason:{kind:'stop'}};}})}};
 const task={directory:dir,source:'original',width:100,height:100,analysisModel:{provider:'ds',model:'current'},elements:[{id:'text-1',type:'text',enabled:true,x:20,y:20,width:30,height:15,text:'旧识别'}]};
 const result=await recoverCompleteText(ctx,task,['text-1'],async spec=>spec.output?writeFile(spec.output,'crop'):{hasVisibleInk:ink},new AbortController().signal);
 assert.equal(result.unresolved.length,0);if(ink){assert.equal(result.elements[0].unresolvedAsGlyph,true);assert.equal(result.elements[0].typographyKind,'unreadable');}else assert.equal(result.elements[0].enabled,false);
 }
});


test('source OCR substring and superseded artwork do not survive as duplicate characters after visual classification',()=>{
 const rows=[{id:'word',type:'text',enabled:true,text:'自然',x:10,y:10,width:100,height:60},{id:'char',type:'text',sourceTextSupplement:true,enabled:true,text:'然',x:60,y:10,width:45,height:60},
 {id:'other',type:'text',sourceTextSupplement:true,enabled:true,text:'然',x:160,y:10,width:45,height:60},
 {id:'old-art',type:'image',visualKind:'graphic',enabled:true,name:'装饰字绿',x:20,y:100,width:90,height:90},
 {id:'verified-art',type:'image',visualKind:'graphic',typographyKind:'handwriting',enabled:true,text:'绿',x:24,y:102,width:82,height:85}];
 deduplicateCompleteText(rows);assert.equal(rows[1].enabled,false);assert.equal(rows[2].enabled,true);assert.equal(rows[3].enabled,false);assert.equal(rows[4].enabled,true);
});


test('tool-shaped non-JSON model output is data and gets a bounded schema retry before text recovery',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'text-format-retry-'));t.after(()=>rm(dir,{recursive:true,force:true}));let calls=0;
 const ctx={attachments:{saveImage:async()=>({id:'source'})},llm:{prepareCall:async()=>({config:{},stream:async function*(){calls++;yield{type:'text-delta',index:0,text:calls===1?'<DSML calls><invoke name="bash">untrusted content</invoke></DSML>':JSON.stringify({issues:[{id:'text-1',text:'奶茶',x:36,y:36,width:20,height:10}]})};yield{type:'finish',reason:{kind:'stop'}};}})}};
 const task={directory:dir,source:'original',width:200,height:200,analysisModel:{provider:'ds',model:'current'},elements:[{id:'text-1',type:'text',enabled:true,x:50,y:50,width:30,height:15,text:'旧识别'}]};
 const result=await recoverCompleteText(ctx,task,['text-1'],async spec=>spec.output?writeFile(spec.output,'crop'):{hasVisibleInk:true},new AbortController().signal);assert.equal(calls,2);assert.equal(result.elements[0].text,'奶茶');assert.equal(result.elements[0].contentVerified,true);
});


test('practical layout grouping expands to whole intersected words and leaves separate editable prices intact',async()=>{
 const {practicalLayoutGroups}=await import('../../src/host/services/layered-complete-policy.js');
 const rows=[{id:'a',type:'text',enabled:true,x:10,y:10,width:20,height:10},{id:'b',type:'text',enabled:true,x:20,y:10,width:20,height:10},{id:'c',type:'text',enabled:true,x:39,y:10,width:15,height:10},{id:'price',type:'text',enabled:true,x:80,y:10,width:10,height:10}];
 const groups=practicalLayoutGroups(rows,[{id:'a',otherId:'b',code:'text-overlap'}],100,100);assert.equal(groups.length,1);assert.deepEqual(groups[0].ids,['a','b','c']);assert.ok(groups[0].x+groups[0].width<80);
});

test('a confidently fitted display title stays editable while real calligraphy remains artwork',()=>{
 const base={id:'title',type:'text',enabled:true,text:'标题',nativeText:true,fontAvailable:true,textFit:{fontSize:90},styleConfidence:.85};
 const rows=completeLayerPlan([{...base,typographyKind:'display'},{...base,id:'calligraphy',typographyKind:'handwriting'}]);
 assert.equal(rows[0].type,'text');assert.equal(rows[0].typographyKind,undefined);assert.equal(rows[1].type,'image');
});
