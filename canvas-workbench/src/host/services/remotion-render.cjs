// Run the fixed, local composition in a clean Node process, outside Electron.
// Only validated data is passed to React, never project scripts or user JSX.
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { join } = require('node:path');
const work = process.cwd();
const { modules, browser, inputProps, cacheRoot } = JSON.parse(readFileSync('request.json','utf8'));
const runtime = createRequire(join(modules,'remotion','package.json'));
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { renderMedia, selectComposition, makeCancelSignal } = runtime('@remotion/renderer');
const { cancelSignal, cancel } = makeCancelSignal();
let stopped = false;
process.once('SIGTERM', () => { stopped = true; cancel(); });
async function render() {
  const entryPoint = join(work,'composition.jsx');
  const id = createHash('sha256').update(readFileSync(entryPoint)).update(readFileSync(__filename))
    .update(runtime('remotion/package.json').version).digest('hex').slice(0,16);
  const cached = join(cacheRoot,'remotion-template-'+id);
  const serveUrl = join(work,'dist');
  // The reusable bundle contains no project footage or text.
  if (!(await fs.stat(join(cached,'index.html')).catch(()=>null))?.isFile()) {
    const staging = await fs.mkdtemp(join(cacheRoot,'.remotion-stage-'));
    try {
      const { bundle } = runtime('@remotion/bundler');
      await bundle({ entryPoint, publicDir:null, outDir:staging, enableCaching:false, rootDir:work,
        webpackOverride: config => ({ ...config, resolve: { ...config.resolve, modules:[modules] } })
      });
      await fs.rename(staging,cached).catch(err=>{ if (!['EEXIST','ENOTEMPTY'].includes(err.code)) throw err; });
    } finally { await fs.rm(staging,{recursive:true,force:true}).catch(()=>{}); }
  }
  await fs.cp(cached,serveUrl,{recursive:true});
  await fs.mkdir(join(serveUrl,'public'),{recursive:true});
  const files = inputProps.clips?.length ? inputProps.clips.map((_,i) => 'clip-'+i+'.mp4') : ['input.mp4'];
  for (const file of files) await fs.rename(join(work,'source',file),join(serveUrl,'public',file));
  if (stopped) throw new Error('Cancelled');
  const options = { serveUrl, inputProps, browserExecutable:browser, logLevel:'error',
    onBrowserDownload: () => { throw new Error('Local headless browser required'); } };
  const composition = await selectComposition({ ...options, id:'CanvasPost' });
  let last = -1;
  await renderMedia({ ...options, composition, cancelSignal, codec:'h264', pixelFormat:'yuv420p',
    crf:17, concurrency:2, offthreadVideoThreads:2, offthreadVideoCacheSizeInBytes:256*1024*1024,
    outputLocation:join(work,'final.mp4'), onProgress: ({progress}) => {
      const percent = Math.floor(progress*100);
      if (percent > last) { process.stdout.write('FRAME ' + percent + '\n'); last = percent; }
    } });
}
render().catch(error => { console.error(error.message); process.exitCode = 1; });
