import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, win32 } from 'node:path';
import { promisify } from 'node:util';
import { respond } from '../server/http.js';
import { requestSpeech } from './video-provider.js';
import { findFFmpeg } from './video-storyboard.js';

const run = promisify(execFile);
const rate = 48000;
const limit = 8 * 1024 * 1024;
class VoiceError extends Error {}
function fail(status, message) { throw Object.assign(new VoiceError(message), { status }); }

// Windows PowerShell 5.1 uses the system code page for text streams. Read
// UTF-8 JSON and write WAV/JSON directly to the pipes. No user input or
// temporary paths are ever interpolated into the command.
const speechScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$reader = [System.IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
$job = ConvertFrom-Json -InputObject ($reader.ReadToEnd())
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $names = @(foreach ($installed in $speaker.GetInstalledVoices()) {
    if ($installed.Enabled -and $installed.VoiceInfo.Culture.Name -match '^(zh|yue|cmn)(-|_|$)') {
      $installed.VoiceInfo.Name
    }
  })
  if ($job.action -eq 'list') {
    $bytes = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $names -Compress))
  } else {
    if ($job.action -ne 'speak' -or $names -cnotcontains $job.voice) { throw 'Voice unavailable' }
    $speaker.SelectVoice($job.voice)
    if ($speaker.Voice.Name -cne $job.voice) { throw 'Voice changed' }
    $audio = [System.IO.MemoryStream]::new()
    $speaker.SetOutputToWaveStream($audio)
    $speaker.Speak([string]$job.text)
    $speaker.SetOutputToNull()
    $bytes = $audio.ToArray()
  }
  $output = [Console]::OpenStandardOutput()
  $output.Write($bytes,0,$bytes.Length)
  $output.Flush()
} finally {
  $speaker.Dispose()
  $reader.Dispose()
  if ($audio) { $audio.Dispose() }
}
`;
const encodedSpeech = Buffer.from(speechScript,'utf16le').toString('base64');

export function createLocalSpeech(platform, execute = run, systemRoot = process.env.SystemRoot) {
  let cached, loading;
  async function windowsSpeech(payload, signal) {
    if (!systemRoot || !win32.isAbsolute(systemRoot)) throw new Error('无法定位 Windows PowerShell');
    const shell = win32.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const task = execute(shell, ['-NoLogo','-NoProfile','-NonInteractive','-STA','-EncodedCommand',encodedSpeech],
      {signal, windowsHide:true, encoding:'buffer', timeout:payload.action === 'list' ? 15000 : 30000, maxBuffer:limit});
    task.child.stdin.on('error', () => {});
    task.child.stdin.end(Buffer.from(JSON.stringify(payload), 'utf8'));
    return (await task).stdout;
  }

  async function discover() {
    if (platform === 'win32') {
      const voices = JSON.parse((await windowsSpeech({action:'list'})).toString('utf8'));
      return [...new Set(voices.filter(name => typeof name === 'string' && name.trim() &&
        name.length <= 160 && !/[\x00-\x1f\x7f]/.test(name)))];
    }
    if (platform !== 'darwin') return [];
    const { stdout } = await execute('/usr/bin/say', ['-v', '?'], { timeout: 15000 });
    const names = new Set();
    for (const line of stdout.split('\n')) {
      const name = line.match(/^(.+?)\s+(?:zh|yue|cmn)[_-]\S+\s+#/i)?.[1]?.trim();
      // macOS may append a localized region after a voice is first used.
      // Retain it for multilingual voices (Reed, Eddy…), but keep single-locale IDs stable.
      if (name) names.add(name.match(/^(Tingting|Meijia|Sinji)\b/)?.[1] || name);
    }
    return [...names].sort((a,b) => Number(b === 'Tingting') - Number(a === 'Tingting'));
  }

  async function voices() {
    if (cached?.expires > Date.now()) return cached.names.slice();
    // Several panes can request the catalog at startup. Share one process and
    // leave the last successful result usable after a transient timeout.
    loading ??= discover().then(names => {
      cached = {names, expires:Date.now() + 60000};
      return names;
    }).catch(() => cached?.names || []).finally(() => { loading = null; });
    return (await loading).slice();
  }

  async function audio({ voice, speed, text, work, signal }) {
    if (!(await voices()).includes(voice)) fail(400, '请在系统中安装或选择可用的中文音色');
    signal.throwIfAborted();
    if (platform === 'win32') {
      const bytes = await windowsSpeech({action:'speak',voice,text}, signal);
      if (bytes.toString('latin1',0,4) !== 'RIFF' || bytes.toString('latin1',8,12) !== 'WAVE')
        fail(502, 'Windows 配音未返回有效的 WAV 音频');
      // SAPI Rate is a discrete, engine-specific scale. Use FFmpeg's tempo
      // filter so the 0.05x steps in the canvas apply to the actual sound.
      return {bytes, format:'wav', tempo:speed};
    }
    const path = join(work, randomUUID() + '.aiff');
    try {
      await execute('/usr/bin/say', ['-v', voice, '-r', String(Math.round(158 * speed)), '-o', path, '--', text],
        { signal, timeout: 30000 });
      return { bytes: await readFile(path), format: 'aiff' };
    } finally { await rm(path, { force: true }); }
  }
  return {voices, audio};
}
const systemSpeech = createLocalSpeech(process.platform);
export const localVoices = systemSpeech.voices;
const localAudio = systemSpeech.audio;

function checkText(text, max) {
  if (typeof text !== 'string' || !text.trim() || [...text].length > max ||
      /[\x00-\x1f\x7f<>]|\[\[|\]\]/.test(text.normalize('NFKC'))) {
    fail(400, '请输入不含语音标记的纯文本，最多 ' + max + ' 字');
  }
}

async function remoteAudio({ profile, voice, speed, text, signal, transport }) {
  const body = Buffer.from(JSON.stringify({ model: profile.model, voice, input: text, speed, response_format: 'wav' }));
  const response = await requestSpeech({ profile, body, signal, transport });
  const code = response.statusCode;
  if (!(code >= 200 && code < 300)) {
    response.destroy();
    if (code === 401 || code === 403) fail(code, '配音服务拒绝访问，请检查 API Key 和模型权限');
    if (code === 429) fail(429, '配音服务限流或额度不足');
    if (code === 400 || code === 422) fail(400, '请核对配音模型、音色、语速和 WAV 支持情况');
    fail(502, '配音请求失败，请核对服务地址和接口协议');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > limit) fail(502, '配音服务返回的音频过大');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WAVE') return { bytes, format: 'wav' };
  if (bytes.toString('latin1', 0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224)) return { bytes, format: 'mp3' };
  fail(502, '配音服务未返回 WAV 或 MP3 音频');
}

async function normalize(binary, { bytes, format, tempo = 1 }, signal) {
  // 只解码内存里的音频，不让服务商回包指定文件名、协议或命令。
  const filters = tempo === 1 ? 'highpass=f=70' : 'highpass=f=70,atempo=' + tempo;
  const task = run(binary, ['-v', 'error', '-nostdin', '-xerror', '-protocol_whitelist', 'pipe', '-f', format,
    '-i', 'pipe:0', '-map', '0:a:0', '-t', '32', '-af', filters, '-ar', String(rate), '-ac', '1',
    '-f', 's16le', 'pipe:1'], { signal, timeout: 15000, encoding: 'buffer', maxBuffer: rate * 32 * 2, windowsHide: true });
  task.child.stdin.on('error', () => {});
  task.child.stdin.end(bytes);
  const { stdout: data } = await task;
  const raw = new Int16Array(data.buffer, data.byteOffset, data.length / 2);
  let first = 0, last = raw.length, peak = 0;
  while (first < last && Math.abs(raw[first]) < 100) first++;
  while (last > first && Math.abs(raw[last - 1]) < 100) last--;
  if (last - first <= rate * .06 || raw.length >= rate * 32) fail(422, '配音为空或超过 32 秒，请缩短文案或调整语速');
  for (let p = first; p < last; p++) peak = Math.max(peak, Math.abs(raw[p]));
  const gain = Math.min(6, 26000 / peak);
  for (let p = first; p < last; p++) raw[p] = Math.round(raw[p] * gain);
  return data.subarray(Math.max(0, first - 1440) * 2, (last + 3840) * 2);
}

export async function synthesizeVoice({ profile, voice, speed, text, work, signal, binary, transport }) {
  checkText(text, 60);
  if (!Number.isFinite(speed) || speed < .5 || speed > 2) fail(400, '语速需在 0.5 至 2 之间');
  const timer = AbortSignal.timeout(50000);
  const scoped = signal ? AbortSignal.any([timer, signal]) : timer;
  const local = profile.id === 'local';
  try {
    scoped.throwIfAborted();
    const source = await (local ? localAudio : remoteAudio)({ profile, voice, speed, text, work, signal: scoped, transport });
    return await normalize(binary || await findFFmpeg(), source, scoped);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof VoiceError) throw error;
    if (timer.aborted) fail(504, '配音超时，请稍后重试');
    fail(502, local ? '本机配音失败，请检查系统音色和 FFmpeg' : '配音失败，请检查模型接口及音频格式');
  }
}

function wave(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function previewBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > 8192) fail(413, '试听请求过大');
    chunks.push(bytes);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, '试听请求需要 JSON'); }
  if (!body || typeof body.speech !== 'object' || !body.speech || Array.isArray(body.speech) ||
      Object.keys(body).some(k => !['speech', 'text', 'allow_remote'].includes(k)) ||
      Object.keys(body.speech).some(k => !['id', 'voice', 'version', 'speed'].includes(k))) fail(400, '请检查试听设置');
  checkText(body.text, 60);
  return body;
}

export function voicePreviewHandler(_host, { resolveSpeech, transport } = {}) {
  return async (req, res, { sameOriginRequest }) => {
    const headers = { 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff' };
    const controller = new AbortController();
    const cancel = () => controller.abort();
    let work;
    try {
      const site = req.headers?.['sec-fetch-site'];
      if (!sameOriginRequest() || (site && site !== 'same-origin')) fail(403, '仅允许当前工作台试听');
      if (req.method !== 'POST') fail(405, '试听只接受 POST');
      if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || '')) fail(415, '请使用 JSON 请求试听');
      res.once?.('close', cancel);
      const body = await previewBody(req);
      const resolve = resolveSpeech || (await import('./voice-choice.js')).resolveSpeech;
      const { profile, voice, speed } = await resolve(body.speech, body.allow_remote === true);
      if (profile.id !== 'local' && body.allow_remote !== true) fail(403, '使用在线配音需先确认授权');
      const binary = await findFFmpeg();
      work = await mkdtemp(join(tmpdir(), 'dsh-voice-'));
      const pcm = await synthesizeVoice({ profile, voice, speed, text: body.text, work, binary, signal: controller.signal, transport });
      respond(res, 200, { ...headers, 'content-type': 'audio/wav' }, wave(pcm));
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
      const message = error instanceof VoiceError || status < 500 ? error.message : '试听失败，请检查配音设置和 FFmpeg';
      if (!controller.signal.aborted) respond(res, status, { ...headers, 'content-type': 'application/json' }, JSON.stringify({ ok: false, error: message }));
    } finally {
      res.off?.('close', cancel);
      if (work) await rm(work, { recursive: true, force: true }).catch(() => {});
    }
  };
}
