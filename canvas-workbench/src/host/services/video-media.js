import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, realpath, rename, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';

const limit = 256 * 1024 * 1024;
const types = new Map([['mp4', 'video/mp4'], ['mov', 'video/quicktime'], ['webm', 'video/webm']]);
const importsDir = '.dsh-video-media';
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
const mediaPattern = new RegExp('^' + uuid + '\\.(mp4|mov|webm)$');
const outputPattern = new RegExp('^(?:storyboard|branch)-[1-9]\\d{0,15}-\\d{13}-' + uuid + '\\.mp4$');
export const isVideoMediaId = name => typeof name === 'string' && mediaPattern.test(name);
export const isStoryboardFile = name => typeof name === 'string' && outputPattern.test(name);

function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }

async function mediaFolder(root, name, create = false) {
  const dir = join(root, name);
  if (create) {
    try { await mkdir(dir, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  if (!(await lstat(dir)).isDirectory() || relative(root, await realpath(dir)) !== name) {
    fail('视频目录不能是快捷方式或符号链接', 403);
  }
  return dir;
}

// Inspect the container locally. No file name, URL, codec or command comes
// from the client. ISO BMFF metadata can be located after a very large mdat.
async function hasVideoTrack(file, size, ext) {
  if (size < 32) return false;
  if (ext === 'webm') {
    const header = Buffer.alloc(Math.min(65536, size));
    await file.read(header, 0, header.length, 0);
    return header.readUInt32BE(0) === 0x1a45dfa3 &&
      header.subarray(0, 512).includes(Buffer.from('4282847765626d', 'hex')) &&
      /V_(VP8|VP9|AV1)\b/.test(header.toString('latin1'));
  }
  const header = Buffer.alloc(32);
  let atoms = 0, video = false, data = false;
  async function scan(offset, end, level) {
    while (offset + 8 <= end && ++atoms < 1024) {
      const { bytesRead } = await file.read(header, 0, header.length, offset);
      if (bytesRead < 8) return;
      const type = header.toString('latin1', 4, 8);
      const length = header.readUInt32BE(0);
      if (length === 1 && bytesRead < 16) return;
      const prefix = length === 1 ? 16 : 8;
      const bytes = length === 1 ? Number(header.readBigUInt64BE(8)) : length || end - offset;
      if (bytes < prefix || offset + bytes > end) return;
      if (level === 0 && type === 'mdat' && bytes > prefix) data = true;
      if (type === ['moov', 'trak', 'mdia'][level]) {
        await scan(offset + prefix, offset + bytes, level + 1);
      }
      if (level === 3 && type === 'hdlr' && Math.min(bytesRead, bytes) >= prefix + 12 &&
          header.toString('latin1', prefix + 8, prefix + 12) === 'vide') video = true;
      if (video && data) return;
      offset += bytes;
    }
  }
  await scan(0, size, 0);
  return video && data;
}

export async function importVideo(root, req, ext, signal) {
  if (!types.has(ext)) fail('请导入 MP4、MOV 或 WebM 视频', 415);
  const rawLength = req.headers?.['content-length'];
  const length = rawLength === undefined ? null : Number(rawLength);
  if (length > limit) fail('单个视频不能超过 256 MB', 413);
  if (length !== null && (!Number.isSafeInteger(length) || length < 1)) fail('无效的视频大小');
  const dir = await mediaFolder(root, importsDir, true);
  const mediaId = randomUUID() + '.' + ext;
  const temp = join(dir, mediaId + '.part');
  const file = await open(temp, 'wx+', 0o600);
  let complete = false;
  try {
    let size = 0;
    try {
      // Keep the socket alive when rejecting a chunked upload over the limit.
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        signal?.throwIfAborted();
        size += chunk.length;
        if (size > limit) fail('单个视频不能超过 256 MB', 413);
        await file.writeFile(chunk);
      }
      if (length !== null && size !== length) fail('视频上传不完整，请重试');
      if (!await hasVideoTrack(file, size, ext)) fail('没有找到可用的视频轨道，请检查文件格式', 415);
    } finally { await file.close(); }
    signal?.throwIfAborted();
    await rename(temp, join(dir, mediaId));
    complete = true;
    return { ok: true, mediaId };
  } finally {
    if (!complete) await rm(temp, { force: true }).catch(() => {});
  }
}

function byteRange(value, size) {
  if (value === undefined) return { start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export async function streamVideo(root, req, res, { mediaId, output }) {
  const rendered = output !== undefined;
  if (rendered ? mediaId !== undefined || !isStoryboardFile(output) : !isVideoMediaId(mediaId)) {
    fail('无效的视频编号');
  }
  const dir = await mediaFolder(root, rendered ? 'outputs' : importsDir);
  const name = rendered ? output : mediaId;
  const path = join(dir, name);
  if (!(await lstat(path)).isFile() || relative(dir, await realpath(path)) !== name) fail('只能读取项目内的视频文件', 403);
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const info = await file.stat();
    if (!info.isFile() || info.nlink !== 1 || !info.size || (!rendered && info.size > limit)) {
      fail('不支持的视频文件或链接', 403);
    }
    const headers = {
      'accept-ranges': 'bytes', 'cache-control': 'private, no-store',
      'content-type': types.get(name.split('.').at(-1)),
      'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff'
    };
    const range = byteRange(req.headers?.range, info.size);
    if (!range) {
      res.writeHead(416, { ...headers, 'content-range': 'bytes */' + info.size });
      return res.end();
    }
    const { start, end } = range;
    const partial = req.headers?.range !== undefined;
    if (partial) headers['content-range'] = 'bytes ' + start + '-' + end + '/' + info.size;
    res.writeHead(partial ? 206 : 200, { ...headers, 'content-length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    await pipeline(file.createReadStream({ start, end, autoClose: false }), res);
  } finally { await file.close(); }
}
