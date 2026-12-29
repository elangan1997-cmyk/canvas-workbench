// Opt-in recovery for reviewed DSH chat plans. The model supplies decisions,
// DSH pixel tools measure the artwork. No LLM or generation route is opened.
import { readFile, writeFile, mkdir, mkdtemp, rm, access } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
const here = dirname(fileURLToPath(import.meta.url))
const digest = data => createHash('sha256').update(data).digest('hex')
export function validatePlan(p) {
  const validBox = b => Array.isArray(b) && b.length===4 && b.every(Number.isFinite)
    && b[2]>0 && b[3]>0 && b[0]+b[2]>0 && b[1]+b[3]>0 && b[0]<p.width && b[1]<p.height
  if (![p.width,p.height].every(v=>Number.isSafeInteger(v)&&v>0&&v<=20000) || p.width*p.height>50000000
    || !Array.isArray(p.texts) || !Array.isArray(p.photos) || !p.texts.length || p.texts.length>250 || p.photos.length>40)
    throw Error('无效的画布尺寸或图层数量')
  for(const e of p.texts) if(typeof e.text!=='string'||!e.text.trim()||e.text.length>1024||!validBox(e.box)||
    ![0,90,-90,270].includes(e.rotation??0)) throw Error('无效文字或角度，请复核 '+JSON.stringify(e).slice(0,120))
  for(const e of p.photos) if(!validBox(e.box)||!['rect','ellipse','polygon'].includes(e.shape)||
    (e.shape==='polygon'&&(!Array.isArray(e.points)||e.points.length<3||e.points.length>2000||
    e.points.some(a=>!Array.isArray(a)||a.length!==2||a.some(n=>!Number.isFinite(n)||Math.abs(n)>40000)))))
    throw Error('无效图像范围，请复核 '+JSON.stringify(e).slice(0,120))
  return p
}
export async function runReviewedPlan(source, plan, target, python) {
  const src=resolve(source), dest=resolve(target), input=await readFile(plan)
  const p=validatePlan(JSON.parse(input))
  const {buildLayeredPsd}=await import('../src/host/services/layered-image-export.js')
  const runtime=join(homedir(),'.dsh','canvas-workbench','ocr-runtime')
  const bin=python || (process.platform==='win32'?join(runtime,'Scripts','python.exe'):join(runtime,'bin','python3'))
  await access(bin)
  const stage=await mkdtemp(join(tmpdir(),'dsh-reviewed-'))
  try {
    await writeFile(join(stage,'plan.json'),input)
    await promisify(execFile)(bin,['-B',join(here,'reviewed_layers.py'),src,stage],{timeout:240000,maxBuffer:5000000})
    const manifest=JSON.parse(await readFile(join(stage,'layers.json'),'utf8'))
    const flat=await buildLayeredPsd(manifest)
    const {readPsd,writePsdBuffer}=await import('ag-psd')
    const doc=readPsd(flat,{useImageData:true,skipThumbnail:true})
    const rows=group=>doc.children.filter((_,i)=>manifest.layers[i].group===group)
    const original=rows('original'), native=rows('native'), base=rows(null)
    if(native.length!==p.texts.length || original.length!==native.length)throw Error('文字图层组不完整')
    const typeData=manifest.layers.filter(l=>l.group==='native')
    native.forEach((l,i)=>{
      const scale=typeData[i].element.scaleY || 1
      l.text.transform[2]*=scale
      l.text.transform[3]*=scale
    })
    doc.children=[...base,{name:'原版字形  ·  先关闭上方文字组',hidden:true,opened:false,children:original},
                  {name:'可编辑英文  ·  替代字体',hidden:false,opened:true,children:native}]
    const psd=writePsdBuffer(doc,{invalidateTextLayers:false,noBackground:true})
    const saved=readPsd(psd,{useImageData:true,skipThumbnail:true})
    const [ink,live]=saved.children.slice(-2)
    if(!ink.hidden||live.hidden||ink.children.length!==original.length||live.children.length!==native.length
      ||live.children.some((l,i)=>l.text?.text!==p.texts[i].text.trim()||l.text.transform.some((v,k)=>Math.abs(v-native[i].text.transform[k])>0.001)))throw Error('PSD 文字分组读回失败')
    const flatLayers=[...saved.children.slice(0,-2),...ink.children,...live.children]
    for(const [i,l] of flatLayers.entries()){
      const ref=manifest.layers[i]
      if(l.left!==ref.left || l.top!==ref.top || !l.imageData || !Buffer.from(l.imageData.data).equals(await readFile(ref.raw)))
        throw Error('PSD 分层读回位置或像素不符 '+ref.name)
    }
    const report={sourceHash:digest(await readFile(src)),planHash:digest(input),psdHash:digest(psd),
      vision:p.vision??null,sourceMode:'reviewed-chat-plan',imageRequests:0,
      ...manifest.report,readbackVerified:true,plates:manifest.layers.map(({raw,...rest})=>rest)}
    await mkdir(dirname(dest),{recursive:true})
    await mkdir(dest)
    for(const f of ['composite.png','clean.png','base.png','ink.png','panels.png'])
      await writeFile(join(dest,f),await readFile(join(stage,f)))
    await writeFile(join(dest,'layers.psd'),psd)
    await writeFile(join(dest,'report.json'),JSON.stringify(report,null,2))
    return {destination:dest,layerCount:manifest.layers.length,textCount:p.texts.length,hash:report.psdHash,qa:report.qa}
  } finally {await rm(stage,{recursive:true,force:true})}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv.length!==5)throw Error('node scripts/reviewed-layers.mjs source.jpg plan.json NEW_DIRECTORY')
  console.log(JSON.stringify(await runReviewedPlan(...process.argv.slice(2))))
}
