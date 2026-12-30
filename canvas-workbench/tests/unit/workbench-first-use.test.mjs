import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../src/client/app/01-FirstSteps.js',import.meta.url),'utf8');
const {designFileSelection,suggestedDesignName,designNameProblem,sameDesignTarget}=vm.runInNewContext(
  source + '\n({designFileSelection,suggestedDesignName,designNameProblem,sameDesignTarget})');

test('导入前过滤隐藏文件、不支持格式和空文件，保留 File 引用和顺序',()=>{
  const files=['封面.PSD','._封面.psd','详情.avi','图.svg','空.jpg','标志.AI','画板.pdf','图像.webp']
    .map((name,i)=>Object.freeze({name,size:i===4?0:100}));
  const {accepted,ignored}=designFileSelection(files);
  assert.deepEqual([...accepted],[files[0],files[3],files[5],files[6],files[7]]);
  assert.equal(accepted[0],files[0]);
  assert.deepEqual([...ignored],[files[1],files[2],files[4]]);
});

test('根据文件名预填可用的项目名，重名时保留已有项目，特殊字符提示可修正',()=>{
  assert.equal(suggestedDesignName({name:'Poster.png'},[{name:'poster'},{name:'Poster 2'}]),'Poster 3');
  for (const name of ['.','..','一:.pdf','?.jpg','夏日海报'.repeat(22)+'.png','a'.repeat(69)+'🎈.png']) {
    const suggestion=suggestedDesignName({name},[]);
    assert.equal(designNameProblem(suggestion),'');
    assert.ok(suggestion.isWellFormed());
  }
  for(const name of ['a:b','<>','title?','   ','.a','a.','one/two','one\\two','长'.repeat(81)])
    assert.ok(designNameProblem(name));
  assert.equal(designNameProblem(' 中文 & English · 01 '),'');
});

test('文件选择器返回时需要同一聊天、工作区和项目',()=>{
  const target={cwd:'/test',sessionId:'a',project:''};
  assert.ok(sameDesignTarget(target,{...target}));
  for(const key of ['cwd','project','sessionId'])assert.equal(sameDesignTarget(target,{...target,[key]:'changed'}),false);
  assert.equal(sameDesignTarget(null,target),false);
});
