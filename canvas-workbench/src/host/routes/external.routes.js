// 自 lib/index.js apply() 机械迁移（v1.8 Phase 2）：每个 handler 体逐字未改，
// 原来的 `if (pathname === … && req.method === …) { … }` 外壳由 router 负责。
import { open, readdir, stat } from 'node:fs/promises';
import { isWindows, openWithSystem } from '../../../lib/platform.js';
import { basename, dirname, join } from 'node:path';
import { readBody, respond } from '../server/http.js';
import { expandHome, normalizeLocalPath } from '../../shared/utils/paths.js';
import { MAX_SOURCE_BYTES, extOf, isSourceImagePath, sourceKindOf } from '../../shared/utils/image-types.js';
import { name } from '../plugin-meta.js';
import { videoFrameHandler } from '../services/video-frame.js';
import { videoSettingsHandler } from '../services/video-settings.js';
import { voiceSettingsHandler } from '../services/voice-settings.js';
import { videoModelHandler } from '../services/video-model.js';

export function register(router, h) {
  const { ctx, previewUrl, projectDirectory, runProcess, writeManagedImage } = h;
  router.add({ method: 'POST', path: '/dsh-canvas/video-frame', prefix: false }, videoFrameHandler(ctx));
  router.add({ method: null, path: '/dsh-canvas/video-settings', prefix: false }, videoSettingsHandler(h));
  router.add({ method: null, path: '/dsh-canvas/voice-settings', prefix: false }, voiceSettingsHandler(h));
  router.add({ method: 'POST', path: '/dsh-canvas/voice-preview', prefix: false }, async (req, res, context) => {
    const { voicePreviewHandler } = await import('../services/voice-provider.js');
    return voicePreviewHandler(h)(req, res, context);
  });
  router.add({ method: null, path: '/dsh-canvas/video-model', prefix: false }, videoModelHandler(h));
  // Source document lookup stays on the host. A missing manifest must never
  // silently fall back to editing the flattened preview.
  async function sourceDocument(body, projectDir, app, format) {
    if (!body.originJobId) return expandHome(String(body.sourcePath || ''));
    if (!projectDir || typeof body.originJobId !== 'string') throw new Error('请先打开取图时的画布项目');
    const origin = await h.adobeBridge.resolveOrigin(projectDir, {jobId: body.originJobId});
    const path = origin?.document?.path;
    if (origin?.app !== app || origin.jobId !== body.originJobId || !path || extOf(path) !== format)
      throw new Error('找不到原始文档，请在 Adobe 中保存源稿后重新取图');
    if (!(await stat(path).catch(() => null))?.isFile()) throw new Error('源稿已移动，请重新取图');
    return path;
  }
  router.add({ method: 'POST', path: '/dsh-canvas/open-in-photoshop', prefix: false }, async (req, res, { pathname, query, CORS, sameOriginRequest }) => {
          try {
            const body = JSON.parse(await readBody(req) || '{}');
            const projectDir = projectDirectory(body.cwd, body.project);
            if (!projectDir) throw new Error('当前聊天没有画布项目');

            let path = await sourceDocument(body, projectDir, 'photoshop', 'psd');
            let materialized = false;
            if (path && isSourceImagePath(path)) {
              const info = await stat(path);
              if (!info.isFile()) path = '';
            } else {
              path = '';
            }
            if (!path) {
              const image = await writeManagedImage(projectDir, body.name || 'Photoshop-编辑.png', body.dataURL);
              path = image.path;
              materialized = true;
            }

            let opened = false;
            let lastError = '';
            if (isWindows) {
              const result = await openWithSystem(ctx, runProcess, path, dirname(path), { app: 'photoshop' });
              opened = result.ok === true;
              lastError = result.error || result.stderr.trim();
            } else {
              const opener = await ctx.subprocess.resolveExecutable('open');
              const attempts = [['-b', 'com.adobe.Photoshop', path], ['-a', 'Adobe Photoshop 2026', path], ['-a', 'Adobe Photoshop 2025', path], ['-a', 'Adobe Photoshop', path]];
              for (const args of attempts) {
                const result = await runProcess(opener, args, dirname(path));
                if (result.exitCode === 0) { opened = true; break; }
                lastError = result.stderr.trim() || lastError;
              }
            }
            if (!opened) throw new Error(lastError || '未找到 Adobe Photoshop，请先安装或启动 Photoshop');

            const info = await stat(path);
            const watchDirectory = dirname(path);
            const psdBaseline = [];
            try {
              const siblings = await readdir(watchDirectory, { withFileTypes: true });
              for (const sibling of siblings) {
                // macOS 在部分磁盘/共享目录会生成 AppleDouble `._文件名`
                // 元数据。它不是可编辑 PSD，绝不能进入基线或画布。
                if (!sibling.isFile() || sibling.name.startsWith('.') || extOf(sibling.name) !== 'psd') continue;
                const siblingPath = join(watchDirectory, sibling.name);
                const siblingInfo = await stat(siblingPath);
                psdBaseline.push({ path: siblingPath, mtime: siblingInfo.mtimeMs, size: siblingInfo.size });
              }
            } catch (err) {}
            const assetsDir = join(projectDir, 'assets');
            respond(res, 200, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({
              ok: true,
              image: {
                path,
                name: basename(path),
                mtime: info.mtimeMs,
                size: info.size,
                kind: sourceKindOf(path),
                managed: path === assetsDir || path.startsWith(assetsDir + (isWindows ? '\\' : '/')),
                url: previewUrl(path, info.mtimeMs)
              },
              materialized,
              photoshopWatch: { directory: watchDirectory, startedAt: Date.now(), baseline: psdBaseline }
            }));
          } catch (err) {
            respond(res, 500, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ ok: false, error: String((err && err.message) || err) }));
          }
          return;
  });

  router.add({ method: 'POST', path: '/dsh-canvas/photoshop-outputs', prefix: false }, async (req, res, { pathname, query, CORS, sameOriginRequest }) => {
          try {
            const body = JSON.parse(await readBody(req) || '{}');
            const projectDir = projectDirectory(body.cwd, body.project);
            const directory = normalizeLocalPath(body.directory);
            if (!projectDir || !directory) throw new Error('缺少 Photoshop 跟踪目录');
            const directoryInfo = await stat(directory);
            if (!directoryInfo.isDirectory()) throw new Error('Photoshop 跟踪目录不存在');
            const baseline = new Map((Array.isArray(body.baseline) ? body.baseline : []).slice(0, 1000).map((item) => [String(item && item.path || ''), item || {}]));
            const entries = await readdir(directory, { withFileTypes: true });
            const outputs = [];
            for (const entry of entries) {
              if (!entry.isFile() || entry.name.startsWith('.') || extOf(entry.name) !== 'psd') continue;
              const path = join(directory, entry.name);
              const info = await stat(path);
              if (!info.isFile() || info.size <= 0 || info.size > MAX_SOURCE_BYTES) continue;
              const previous = baseline.get(path);
              const changed = !previous || Math.abs(Number(previous.mtime || 0) - info.mtimeMs) > 1 || Number(previous.size || 0) !== info.size;
              if (!changed) continue;
              const normExt = (v) => String(v).replace(/\\/g, '/');
              outputs.push({ path, name: entry.name, mtime: info.mtimeMs, size: info.size, kind: 'psd', managed: normExt(path).startsWith(normExt(join(projectDir, 'assets')) + '/'), url: previewUrl(path, info.mtimeMs) });
            }
            respond(res, 200, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ ok: true, outputs }));
          } catch (err) {
            respond(res, 500, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ ok: false, error: String((err && err.message) || err) }));
          }
          return;
  });

  router.add({ method: 'POST', path: '/dsh-canvas/open-in-illustrator', prefix: false }, async (req, res, { pathname, query, CORS, sameOriginRequest }) => {
          try {
            const body = JSON.parse(await readBody(req) || '{}');
            const projectDir = projectDirectory(body.cwd, body.project);
            const path = await sourceDocument(body, projectDir, 'illustrator', 'ai');
            const kind = sourceKindOf(path);
            if (!projectDir || !path || !isSourceImagePath(path)) throw new Error('Illustrator 编辑需要项目中的源文件（图片/SVG/PDF/AI/PSD 均可）');
            const info = await stat(path);
            if (!info.isFile()) throw new Error('源文件不存在');
            let opened = false;
            let lastError = '';
            if (isWindows) {
              const result = await openWithSystem(ctx, runProcess, path, dirname(path), { app: 'illustrator' });
              opened = result.ok === true;
              lastError = result.error || result.stderr.trim();
            } else {
              const opener = await ctx.subprocess.resolveExecutable('open');
              const attempts = [['-b', 'com.adobe.Illustrator', path], ['-a', 'Adobe Illustrator 2026', path], ['-a', 'Adobe Illustrator 2025', path], ['-a', 'Adobe Illustrator 2024', path], ['-a', 'Adobe Illustrator', path]];
              for (const args of attempts) {
                const result = await runProcess(opener, args, dirname(path));
                if (result.exitCode === 0) { opened = true; break; }
                lastError = result.stderr.trim() || lastError;
              }
            }
            if (!opened) throw new Error(lastError || '未找到 Adobe Illustrator，请先安装或启动 Illustrator');
            respond(res, 200, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ ok: true, path, name: basename(path), kind, mtime: info.mtimeMs, url: previewUrl(path, info.mtimeMs) }));
          } catch (err) {
            respond(res, 500, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ ok: false, error: String((err && err.message) || err) }));
          }
          return;
  });
}
