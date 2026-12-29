// A selection is a short-lived ordered list of saved node IDs. No filenames,
// URLs or user-supplied media descriptors pass from the browser to the Agent.
import { expandHome } from '../../shared/utils/paths.js';
import { speechChoice } from './voice-choice.js';
import { respond } from '../server/http.js';
import { videoStoryboard } from './video-storyboard.js';

const selected = new Map();
const lifetime = 10 * 60 * 1000;
const maxSessions = 128;

export function getSelectedVideo(sid, project, revision) {
  const ids = getSelectedVideos(sid, project, revision);
  return ids.length === 1 ? ids[0] : '';
}

function isCurrent(entry) {
  const age = Date.now() - entry.at;
  return age >= 0 && age < lifetime && entry.active();
}

export function getSelectedVideos(sid, project, revision) {
  const entry = selected.get(sid);
  if (!entry) return [];
  if (!isCurrent(entry)) {
    selected.delete(sid);
    return [];
  }
  return entry.project === project && entry.revision === revision ? [...entry.nodeIds] : [];
}

export function getSelectedSpeech(sid,project,revision) {
  if (!getSelectedVideos(sid,project,revision).length) return;
  const value=selected.get(sid)?.speech;
  if (value) return {...value};
}

export function videoSelectionHandler(host, videoScope) {
  return async (req, res, { sameOriginRequest }) => {
    const send = (status, data) => respond(res, status, {
      'content-type': 'application/json', 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin'
    }, JSON.stringify(data));
    const fail = (status, error) => send(status, { ok: false, error });
    const site = req.headers?.['sec-fetch-site'];
    if (!sameOriginRequest() || (site && site !== 'same-origin')) return fail(403, '仅允许当前工作台选择视频');
    if (!/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || '')) return fail(415, '视频选区需要 JSON 请求');
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16 * 1024) return fail(413, '视频选区请求过大');
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const scope = videoScope(body);
      const { sessionId: sid, revision, nodeId } = body;
      const { project } = scope, cwd = expandHome(body.cwd);
      if (typeof sid !== 'string' || !sid.trim() || sid.length > 512 || !cwd)
        return fail(400, '请指定当前会话和视频节点');
      const plural = Object.hasOwn(body, 'nodeIds');
      if (plural === Object.hasOwn(body, 'nodeId')) return fail(400, '请指定唯一的视频选区');
      const nodeIds = plural ? body.nodeIds : nodeId === '' ? [] : [nodeId];
      if (!Array.isArray(nodeIds) || nodeIds.length > 12 || nodeIds.some(id => typeof id !== 'string' || !id.trim()) ||
          new Set(nodeIds).size !== nodeIds.length)
        return fail(400, '最多选择 12 个视频节点，节点编号不能为空或重复');
      const success = () => send(200, plural ? { ok: true, nodeIds } : { ok: true, nodeId });
      const active = () => {
        const chat = host.chatContexts?.get(sid);
        return !!chat && (chat.sessionId === undefined || chat.sessionId === sid) && chat.project === project && chat.cwd === cwd;
      };
      if (!active()) return fail(403, '视频选区仅限当前聊天绑定的项目');
      if (!nodeIds.length) {
        selected.delete(sid);
        return success();
      }
      if (!Number.isSafeInteger(revision) || revision <= 0) return fail(400, '请选择已保存的视频节点');
      // A late disk read must never overwrite a newer click or restore a cleared selection.
      const speech=body.speech===undefined ? undefined : speechChoice(body.speech);
      const pending = { project, revision, nodeIds: [], at: Date.now(), active, speech };
      selected.delete(sid);
      if (selected.size >= maxSessions) selected.delete(selected.keys().next().value);
      selected.set(sid, pending);
      try {
        const saved = await videoStoryboard({ ...scope, action: 'load' });
        if (!isCurrent(pending) || selected.get(sid) !== pending || saved.revision !== revision)
          return fail(409, '分镜或选择已变化，请重新选择视频');
        for (const id of nodeIds) {
          const node = saved.board.graph?.nodes.find(n => n.id === id);
          const main = node?.type === 'output' && node.sourceKey !== 'branch' && saved.output;
          if (!['video', 'output'].includes(node?.type) || !(node.mediaId || node.output || main))
            return fail(400, '请选择已导入或已生成的视频节点');
        }
        pending.nodeIds = nodeIds;
        return success();
      } finally {
        if (!pending.nodeIds.length && selected.get(sid) === pending) selected.delete(sid);
      }
    } catch (error) {
      return fail(error.status || 400, '无法核对视频选区，请检查当前项目和分镜');
    }
  };
}
