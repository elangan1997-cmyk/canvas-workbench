// Native acceptance for image-only layered exports; no model calls.
// node tests/integration/verify-layered-raster-psd.mjs task.json evidence-directory
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
if(process.platform!=='darwin')throw Error('Requires macOS Photoshop');
const [input,folder]=process.argv.slice(2);if(!input||!folder)throw Error('Expected task.json evidence-directory');
const task=JSON.parse(await readFile(input,'utf8')),file=[...(task.exports||[])].reverse().find(e=>e.kind==='psd');
if(!file)throw Error('No exported PSD');
const rows=file.layers || task.elements.filter(e=>e.enabled);if(rows.some(e=>e.nativeText))throw Error('Use the text acceptance driver for native text');
const work=resolve(folder);await mkdir(work,{recursive:true});const source=join(work,'acceptance-copy.psd');await copyFile(file.path,source);
const cfg=JSON.stringify({file:source,rows:rows.map(e=>({name:e.name,type:e.type,bounds:e.bounds})),width:task.width,height:task.height,work});
const jsx=`#target photoshop
(function(){var c=${cfg},d=null,f=new File(c.work+'/evidence.txt');f.encoding='UTF8';f.open('w');var prior=app.displayDialogs;app.displayDialogs=DialogModes.NO;function check(v,s){if(!v)throw Error(s);}function near(a,b){return Math.abs(a-b)<2;}try{
d=app.open(new File(c.file));check(d.width.as('px')===c.width&&d.height.as('px')===c.height,'artboard');check(d.layers.length===c.rows.length,'layer count');var maxOffset=0,moved=null;
for(var i=0;i<c.rows.length;i++){var r=c.rows[i],l=d.artLayers.getByName(r.name),b=l.bounds;var delta=Math.max(Math.abs(b[0].as('px')-r.bounds.x),Math.abs(b[1].as('px')-r.bounds.y));maxOffset=Math.max(maxOffset,delta);check(delta<2,'source position '+r.name);if(r.type==='image'&&!moved)moved=l;}
var png=new PNGSaveOptions();d.saveAs(new File(c.work+'/render.png'),png,true,Extension.LOWERCASE);
for(var i=0;i<c.rows.length;i++)if(c.rows[i].type==='background')d.artLayers.getByName(c.rows[i].name).visible=false;d.saveAs(new File(c.work+'/foreground.png'),png,true,Extension.LOWERCASE);for(var i=0;i<c.rows.length;i++)if(c.rows[i].type==='background')d.artLayers.getByName(c.rows[i].name).visible=true;
var checker=d.artLayers.add();checker.name='QA grey';checker.move(d,ElementPlacement.PLACEATEND);d.activeLayer=checker;var grey=new SolidColor();grey.rgb.red=150;grey.rgb.green=150;grey.rgb.blue=150;d.selection.selectAll();d.selection.fill(grey);d.selection.deselect();
for(var i=0;i<c.rows.length;i++){for(var j=0;j<c.rows.length;j++)d.artLayers.getByName(c.rows[j].name).visible=false;d.artLayers.getByName(c.rows[i].name).visible=true;d.saveAs(new File(c.work+'/layer-'+i+'.png'),png,true,Extension.LOWERCASE);}checker.remove();for(var j=0;j<c.rows.length;j++)d.artLayers.getByName(c.rows[j].name).visible=true;
check(!!moved,'movable artwork');for(var j=0;j<c.rows.length;j++)if(c.rows[j].type==='image'){var hidden=d.artLayers.getByName(c.rows[j].name);hidden.visible=false;d.saveAs(new File(c.work+'/without-layer-'+j+'.png'),png,true,Extension.LOWERCASE);hidden.visible=true;}var moveName=moved.name,left=moved.bounds[0].as('px');moved.translate(11,0);var save=new PhotoshopSaveOptions();save.layers=true;d.saveAs(new File(c.work+'/edited.psd'),save,true,Extension.LOWERCASE);d.close(SaveOptions.DONOTSAVECHANGES);d=app.open(new File(c.work+'/edited.psd'));check(near(d.artLayers.getByName(moveName).bounds[0].as('px'),left+11),'move persisted');
f.writeln('artboard='+c.width+'x'+c.height);f.writeln('layers='+c.rows.length);f.writeln('maxRasterOffset='+maxOffset);f.writeln('move-save-reopen=PASS');f.writeln('result=PASS');
}catch(e){f.writeln('result=FAIL '+e);throw e;}finally{if(d)d.close(SaveOptions.DONOTSAVECHANGES);f.close();app.displayDialogs=prior;}})();`;
const jsxPath=join(work,'verify.jsx');await writeFile(jsxPath,jsx);const apple=join(work,'verify.applescript');await writeFile(apple,'with timeout of 180 seconds\ntell application id "com.adobe.Photoshop"\ndo javascript file POSIX file '+JSON.stringify(jsxPath)+'\nend tell\nend timeout\n');
try{await promisify(execFile)('/usr/bin/osascript',[apple],{timeout:190000});}finally{console.log(await readFile(join(work,'evidence.txt'),'utf8').catch(()=>'No evidence'));}
