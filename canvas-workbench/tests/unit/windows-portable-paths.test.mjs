import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { normalizeLocalPath, isWindowsDeviceName } from '../../src/shared/utils/paths.js';
import { safeImageName } from '../../src/shared/utils/data-url.js';

const intro = await readFile(new URL('../../src/client/app/01-FirstSteps.js', import.meta.url), 'utf8');
const ui = (windows) => vm.runInNewContext(intro + '\n({designNameProblem,suggestedDesignName})', {IS_WINDOWS_UI:windows});

test('Windows 保留名含扩展名、混合大小写与上标，项目建议与宿主一致', () => {
  const win = ui(true);
  for (const name of ['NUL','CoN','prn.txt','COM1','com9.jpg','COM¹','lpt³.psd','LPT9','AUX.tar.gz','AUX .png']) {
    assert.equal(isWindowsDeviceName(name),true,name);
    assert.match(win.designNameProblem(name),/Windows 保留名称/);
    const suggested=win.suggestedDesignName({name:name+'.psd'},[{name:'我的设计'}]);
    assert.equal(win.designNameProblem(suggested),'');
    assert.equal(suggested,'我的设计 2');
  }
  for (const name of ['COM10','auxiliary','海报 [A]','AUX 项目','冬季 CON','LPT123','电脑📐']) {
    assert.equal(isWindowsDeviceName(name),false,name);
    assert.equal(win.designNameProblem(name),'');
  }
  assert.equal(ui(false).designNameProblem('NUL'),'');
});
test('导入资源使用安全文件名，合法名称保持原样', () => {
  assert.equal(safeImageName('NUL.psd','psd'),process.platform==='win32'?'_NUL.psd':'NUL.psd');
  assert.equal(safeImageName('设计 [图] # 2.psd','psd'),'设计 [图] # 2.psd');
});
test('本机 file URL 的中文、空格、百分号、# 与盘符往返，远程地址保持未解析', () => {
  const file=join(tmpdir(),'设计 [图]','海报 # 100% + 1.psd');
  const uri=pathToFileURL(file).href;
  assert.equal(normalizeLocalPath(uri),file);
  assert.equal(normalizeLocalPath(uri.replace('file:///','file://localhost/')),file);
  for(const remote of ['file://server/share/item','file:///a%2fb','https://example.invalid/a'])assert.equal(normalizeLocalPath(remote),remote);
});

test('Windows 便携 Python 使用上游真实归档，macOS 保持自己的构建', async () => {
  const {pythonAsset}=await import('../../src/host/services/local-toolchain.js');
  assert.equal(pythonAsset('win32','x64'),'cpython-3.11.10+20241016-x86_64-pc-windows-msvc-install_only.tar.gz');
  assert.match(pythonAsset('darwin','arm64'),/-aarch64-apple-darwin-install_only\.tar\.gz$/);
});
test('Windows 首次安装优先选择带 Pillow 的环境，保持基础解释器可用', {skip:process.platform!=='win32'}, async t=>{
  const { mkdtemp, mkdir, rm, writeFile }=await import('node:fs/promises');
  const { dirname }=await import('node:path');
  const { resolvePython, resolvePythonWithDeps }=await import('../../lib/platform.js');
  const original=process.env.DSH_HOME;
  const dir=await mkdtemp(join(tmpdir(),'设计 [测试] '));
  process.env.DSH_HOME=dir;
  t.after(async()=>{if(original===undefined)delete process.env.DSH_HOME;else process.env.DSH_HOME=original;await rm(dir,{force:true,recursive:true})});
  const file=async (...parts)=>{const p=join(dir,'canvas-workbench',...parts);await mkdir(dirname(p),{recursive:true});await writeFile(p,'');return p};
  const plain=await file('python-runtime','python.exe');
  const prepared=await file('psd-runtime','Scripts','python.exe');
  await file('psd-runtime','Lib','site-packages','PIL','Image.py');
  assert.equal((await resolvePython({})).executable,plain);
  assert.equal((await resolvePythonWithDeps({})).executable,prepared);
  await file('python-runtime','Lib','site-packages','PIL','Image.py');
  assert.equal((await resolvePythonWithDeps({})).executable,plain);
});
