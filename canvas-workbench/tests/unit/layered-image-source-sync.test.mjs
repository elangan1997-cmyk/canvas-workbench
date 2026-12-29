import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const overlay = await readFile(new URL('../../src/client/app/02-CanvasOverlay.js', import.meta.url), 'utf8');
const layout = await readFile(new URL('../../src/client/app/01-layout.js', import.meta.url), 'utf8');
const helper = layout.slice(layout.indexOf('function canvasPathWithin('), layout.indexOf('\n    }', layout.indexOf('function canvasPathWithin(')) + 6);
const filters = overlay.slice(overlay.indexOf('const isScanExcluded ='), overlay.indexOf('const scanToken ='));

test('explicit layered exports survive a project scan that excludes outputs and use direct source checks on Mac and Windows', () => {
  for (const root of ['/project/中文画布', 'C:\\Projects\\中文画布']) {
    const paths = [root + '/assets/original.png', root + '/outputs/图片拆层/layers-test/design.ai', '/external/design.psd', root + '/DSH聊天生成图片/器象/01.png'];
    const context = vm.createContext({projectRoot:root,materializingImages:{current:new Set()},liveImages:paths.map(path => ({customData:{dshSourcePath:path}}))});
    const result = vm.runInContext(helper + '\n' + filters + '\n({scan:sourceElements.map(e=>e.customData.dshSourcePath),direct:externalSourceElements.map(e=>e.customData.dshSourcePath)})',context);
    assert.deepEqual(Array.from(result.scan),[paths[0]]);
    assert.deepEqual(Array.from(result.direct),paths.slice(1));
  }
});

test('ignore materializing images and stale archive deletions after assets rebind', async () => {
  const archive = '/p/DSH聊天生成图片/第二张.png';
  const target = '/p/assets/第二张.png';
  const image = {id:'poster',type:'image',fileId:'f',customData:{dshSourcePath:archive}};
  const ctx = vm.createContext({projectRoot:'/p',materializingImages:{current:new Set(['poster'])},liveImages:[image]});
  assert.equal(vm.runInContext(helper+'\n'+filters+'\nsourceElements.length+externalSourceElements.length',ctx),0);
  const src = await readFile(new URL('../../src/client/core/canvas/frame/00-srcdoc.js', import.meta.url),'utf8');
  const remove = src.slice(src.indexOf('function removeSourceElements('),src.indexOf('// Mac 式七色标记'));
  let changes = 0;
  const api = {
    getSceneElements:()=>[{...image,customData:{dshSourcePath:target}}],getAppState:()=>({}),
    updateScene:({elements})=>{changes++;assert.equal(elements[0].isDeleted,true)}
  };
  const run = vm.runInNewContext(remove+'\nremoveSourceElements',{api});
  run(['poster'],{poster:archive});
  assert.equal(changes,0);
  run(['poster'],{poster:target});
  assert.equal(changes,1);
});

test('file disappearance needs consecutive scans of one project, image and path', () => {
  const body = overlay.slice(overlay.indexOf('const lastMissing ='),overlay.indexOf('const sameSource ='));
  const scan = vm.runInNewContext('let previousMissing = new Map(); (scanToken,projectRoot)=>{'+body+'\nreturn confirmedMissing}');
  const image = {id:'a',fileId:'v1',customData:{dshSourcePath:'/assets/01.png'}};
  assert.equal(scan(0,'/p')(image),false);
  scan(0,'/p'); // file present
  assert.equal(scan(0,'/p')(image),false);
  assert.equal(scan(1,'/p')(image),false);
  assert.equal(scan(1,'/p')({...image,fileId:'v2'}),false);
  assert.equal(scan(1,'/p')(image),false);
  assert.equal(scan(1,'/p')(image),true);
  assert.equal(scan(1,'/p')({...image,customData:{dshSourcePath:'/other.png'}}),false);
});

test('a finished chat poster arriving after reload continues the same row, preserving manual drop positions',async()=>{
  const src = await readFile(new URL('../../src/client/core/canvas/frame/00-srcdoc.js',import.meta.url),'utf8');
  const feature = await readFile(new URL('../../src/client/features/chat-image-output/01-definition.js',import.meta.url),'utf8');
  const insert = src.slice(src.indexOf('function addImageDataURL('),src.indexOf('function automationBounds('));
  const anchor = src.slice(src.indexOf('function chatPlaceholderAnchor('),src.indexOf('function createChatPlaceholder('));
  const dispatch = feature.slice(feature.indexOf('function dispatchAddImage('),feature.indexOf('// ---- 会话级'))+
    feature.slice(feature.indexOf('function dispatchGeneratedToCanvas('),feature.indexOf('function revealImageInFinder('));
  let elements = [{type:'image',x:1310,y:0,width:160},{type:'image',x:2000,y:-100,isDeleted:true}];
  const api = {addFiles(){},getSceneElements:()=>elements,getAppState:()=>({scrollX:75,scrollY:700}),updateScene(v){elements=v.elements}};
  const seen = [];
  const context = vm.createContext({api,uniqueImageName:n=>n,post(){},setTimeout(){},
    autoAddDispatched:new Set(),CANVAS_ADD_TOKEN:'demo',displaySourceUrl:x=>x,attachmentFromPath:()=>false,
    CustomEvent:class {constructor(name,e){this.detail=e.detail}},window:{dispatchEvent:e=>seen.push(e.detail)}});
  const {send,add}=vm.runInContext(dispatch+'\n'+insert+'\n'+anchor+'\n({send:dispatchGeneratedToCanvas,add:addImageDataURL})',context);
  send('/p/05.png');send('/p/05.png');
  assert.equal(seen.length,1);
  const addPoster=(options)=>add('data:image/png;base64,YQ==',{w:1024,h:1536},{...seen[0],name:'05.png',...options});
  addPoster({});
  const last=elements.at(-1);
  assert.deepEqual([last.x,last.y,last.width,last.height],[1540,0,160,240]);
  assert.equal(last.customData.dshChatGenState,'complete');
  addPoster({atX:36,atY:126});
  assert.equal(elements.at(-1).x,36);
  addPoster({dropClientX:320,dropClientY:800});
  assert.deepEqual([elements.at(-1).x,elements.at(-1).y],[165,-20]);
});
