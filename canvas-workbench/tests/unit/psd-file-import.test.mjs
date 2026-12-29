import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { register } from '../../src/host/routes/asset.routes.js';

const data = Buffer.concat([Buffer.from('8BPS'),Buffer.alloc(22),Buffer.from([0xff,0,0xfd])]);
async function send(bytes, name = '分层海报 01.psd', length = bytes.length, json = false, desktop = false) {
  let handler, status, saved;
  register({ add(spec, fn) { if (spec.path === '/dsh-canvas/import-file') handler = fn; } }, {
    projectDirectory: (cwd, project) => project,
    writeManagedSource: async (project, filename, payload, kind) => {
      saved = {project, filename, payload, kind};
      return {path:filename};
    }
  });
  const meta = {project:'/project',name, size: desktop ? length : undefined};
  const req = Readable.from(json
    ? [Buffer.from(JSON.stringify({...meta,dataURL:'data:image/vnd.adobe.photoshop;base64,'+bytes.toString('base64')}))]
    : [bytes.subarray(0,3),bytes.subarray(3)]);
  if (!json) req.headers = {'content-type':'application/octet-stream','x-canvas-psd':encodeURIComponent(JSON.stringify(meta)),'content-length':String(length)};
  if (desktop) delete req.headers['content-length'];
  await handler(req, {writeHead(code) {status=code;},end(){}}, {CORS:{}});
  return {status,saved};
}

test('binary and legacy PSD imports preserve non-UTF8 bytes and Unicode names', async () => {
  for (const [json, desktop] of [[true,false],[false,true],[false,false]]) {
    const {status,saved} = await send(data,undefined,undefined,json,desktop);
    assert.equal(status,200);
    assert.deepEqual(saved,{project:'/project',filename:'分层海报 01.psd',payload:data,kind:'psd'});
  }
});

test('a malformed, truncated or oversized binary upload cannot write an asset', async () => {
  for (const args of [[data,'x.ai'],[Buffer.alloc(32)],[data,'a.psd',26],[data,'a.psd',32],[data,'a.psd',128*1024*1024+1]]) {
    const {status,saved} = await send(...args);
    assert.ok(status>=400);
    assert.equal(saved,undefined);
  }
});
