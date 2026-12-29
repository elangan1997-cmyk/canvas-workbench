    // ---- turn-scoped accumulation ----
    const canvasImagesDefinition = {
      kind: 'canvas-images',
      match(event) {
        if (!event || !event.data || event.data.turn == null) return null;
        if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' };
        // 与 DSH/Codex 原生会话视图一致：替换型 assistant 消息只供模型内部使用，
        // 不应再次出现在用户可见的图片输出里。旧版本没有 surfaceOp 时保持兼容。
        if (event.type === 'assistant/message' && event.surfaceOp !== undefined && event.surfaceOp !== 'append') return null;
        // 不同模型/流式适配器可能在工具结果、消息收尾或 turn/end 携带图片；统一纳入同一轮去重。
        // assistant/chunk 仅处理 block-end，避免高频流式片段增加渲染和解析开销。
        if (event.type === 'assistant/chunk') {
          const chunkType = event.data.chunk && event.data.chunk.type;
          if (chunkType !== 'block-end') return null;
        }
        // tool/call 只用来登记 callId→工具名；自动上画布必须知道某个图片路径
        // 是生图工具写的，还是 read_image / 项目浏览读回来的。
        if (event.type === 'tool/call') return { id: String(event.data.turn), role: 'update' };
        if (event.type === 'tool/result' || event.type === 'assistant/message' || event.type === 'assistant/chunk' || event.type === 'turn/end' || event.type === 'tool/end') return { id: String(event.data.turn), role: 'update' };
        return null;
      },
      start(_context, match) {
        // turn/start 的 time 是本轮开始的墙钟时间；图片输出卡片用它区分
        // “本轮新生成的文件”与“本轮只是读取/提及的旧文件”（按文件 mtime 判定）。
        return { turn: match.event.data.turn, images: [], finalImagesSeen: false, startTime: match.event.time || 0 };
      },
      update(context, match) {
        // 工具名登记必须先于候选计算：read_image / canvas_workbench 结果里的
        // 路径只是“看过/处理过”，不能当成其他渠道新生成图。
        rememberToolCall(match.event);
        if (match.event.type === 'tool/call') return context.state;
        // 登记表先于 imagegen-final 过滤:参考图/其他渠道产出也要进表;
        // 实时轮次里新出现的绝对路径同时进自动上画布候选队列。
        registerNativeImageRefs(match.event);
        queueOtherChannelImages(autoAddCandidates(match.event), match.event && match.event.time, context.state && context.state.startTime);
        const found = extractGeneratedImagePaths(match.event);
        if (!found.length) return context.state;
        const images = [...context.state.images];
        const seen = new Set(images.map((i) => i.path));
        const additions = [];
        for (const entry of found) {
          const p = entry.path;
          if (seen.has(p)) continue;
          const incomingRef = attachmentFromPath(p);
          const incomingName = imageName(p).toLowerCase();
          // Codex wrapper 可能先输出“/ private/tmp/…”的文本路径，随后 read_image
          // 再返回同一图片的持久化附件。附件更可靠，替换掉先到的临时路径。
          if (incomingRef && incomingRef.name) {
            const staleIndex = images.findIndex((item) => !attachmentFromPath(item.path) && imageName(item.path).toLowerCase() === incomingName);
            if (staleIndex >= 0) {
              seen.delete(images[staleIndex].path);
              images.splice(staleIndex, 1);
            }
          } else {
            const attachmentIndex = images.findIndex((item) => {
              const ref = attachmentFromPath(item.path);
              return !!(ref && ref.name && ref.name.toLowerCase() === incomingName);
            });
            if (attachmentIndex >= 0) continue;
          }
          seen.add(p);
          const item = { path: p, seq: match.event.seq, startTime: context.state.startTime || 0, sourcePath: entry.sourcePath || '', producer: 'imagegen' };
          images.push(item);
          additions.push(item);
        }
        if (!additions.length) return context.state;
        return { ...context.state, images };
      },
      buildLocationData(context, scope) {
        if (scope !== 'turn' || !context.state) return null;
        return { kind: 'turn', turn: context.state.turn, key: 'canvas-images', value: { images: context.state.images } };
      }
    };

    // 只有图片输出卡片的“加入画布”按钮能拿到这个闭包内令牌。
    // 其它扫描、工具结果、项目文件同步都不能伪造加入事件。
    const CANVAS_ADD_TOKEN = Math.random().toString(36).slice(2) + Date.now().toString(36);
    function dispatchAddImage(path, url, generated = false) {
      window.dispatchEvent(new CustomEvent('dsh-canvas:add-image', {
        detail: { path, url: url || displaySourceUrl(path), explicit: true, token: CANVAS_ADD_TOKEN,
          customData: generated ? { dshChatGen: true, dshChatGenState: 'complete' } : undefined }
      }));
    }
    // ---- 会话级「文件名 → 可派发引用」登记表 ----
    // 不区分 producer:任何在事件流里出现过的图片路径/附件引用都按文件名
    // 登记,供原生文件卡片「打开方式」菜单把文件名解析回可上画布的引用。
    // 其他渠道的产出常常只有文件卡片、页面上没有任何缩略图,alt/blob 匹配
    // 无从下手;事件流里的路径(工具结果)或附件 sha256 才是稳定锚点。
    const nativeImageRefs = new Map();
    const clientLoadedAt = Date.now();
    function registerNativeImageRefs(event) {
      const candidates = [];
      try {
        candidates.push(...extractImagePaths(event).map((entry) => entry.path));
        const visible = extractAssistantVisibleImages(event);
        if (Array.isArray(visible)) candidates.push(...visible);
        for (const path of candidates) {
          const name = imageName(path).toLowerCase();
          if (!name || name === '生成图片') continue;
          // 绝对路径最稳(插件自己的图片路由可取字节);附件 sha256 次之
          // (经会话服务换 Blob);相对/裸名兜底(渲染时按 cwd/归档目录解析)。
          const rank = (p) => (attachmentFromPath(p) ? 1 : (isLocalAbsolutePath(p) ? 2 : 0));
          const prev = nativeImageRefs.get(name);
          if (!prev || rank(path) >= rank(prev)) nativeImageRefs.set(name, path);
        }
      } catch (err) {}
      return candidates;
    }
    // 会话切换清表:不同会话常有同名产出,旧引用跨会话派发会加错图。
    try {
      window.addEventListener('dsh-canvas:project-context', () => { nativeImageRefs.clear(); }, { passive: true });
    } catch (err) {}
    // ---- 工具名登记（callId → name） ----
    // tool/result 本身不带工具名，必须用前一条 assistant 消息里的 tool-call
    // 块或 tool/call 事件关联。只保留最近 400 条，避免长会话无界增长。
    const toolNamesByCallId = new Map();
    function rememberToolName(id, name) {
      const callId = String(id || '');
      const toolName = String(name || '');
      if (!callId || !toolName) return;
      if (toolNamesByCallId.size >= 400 && !toolNamesByCallId.has(callId)) {
        const oldest = toolNamesByCallId.keys().next().value;
        if (oldest !== undefined) toolNamesByCallId.delete(oldest);
      }
      toolNamesByCallId.set(callId, toolName);
    }
    function rememberToolCall(event) {
      const data = event && event.data;
      if (!data) return;
      rememberToolName(data.callId, data.name);
      const blocks = data.message && data.message.content;
      if (Array.isArray(blocks)) {
        for (const block of blocks) {
          if (block && block.type === 'tool-call') rememberToolName(block.id, block.name);
        }
      }
    }
    function toolNameOfResult(event) {
      const data = event && event.data;
      if (!data) return '';
      return toolNamesByCallId.get(String(data.message && data.message.toolCallId || data.toolCallId || '')) || '';
    }
    // 自动上画布只认“生图/图片处理”工具的产出；读取、浏览、shell、状态查询
    // 都不是产出。旧版无工具名时宁可手动加入，也不把 read_image 的路径灌进画布。
    const AUTO_ADD_BLOCKED_TOOLS = new Set([
      'read', 'read_file', 'read_image', 'read_text', 'view', 'view_image', 'present',
      'list', 'ls', 'find', 'grep', 'glob', 'search', 'bash', 'shell', 'exec', 'terminal',
      'status', 'plan', 'inspect', 'canvas_status', 'canvas_workbench', 'canvas_project_files', 'project_files'
    ]);
    function autoAddToolAllowed(name) {
      const lower = String(name || '').toLowerCase();
      if (!lower) return false;
      if (AUTO_ADD_BLOCKED_TOOLS.has(lower)) return false;
      if (/^(?:read|view|list|find|grep|glob|search|bash|shell|exec|terminal|present|inspect|plan|status)_?/.test(lower)) return false;
      if (/canvas_workbench|canvas_project_files|project_files/.test(lower)) return false;
      return lower === 'imagegen'
        || /image_gen|imagegen|generate_image|image_generation|text_to_image|create_image|edit_image|remove_background|render_image|vectorize|layered_export/.test(lower);
    }
    const normalizePath = (value) => String(value || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const managedImageArea = (path) => {
      const normalized = normalizePath(path);
      return normalized.indexOf('/assets/') >= 0
        || normalized.indexOf('/outputs/') >= 0
        || normalized.indexOf('/DSH聊天生成图片/') >= 0
        || normalized.indexOf('/ADOBE桥接/') >= 0;
    };
    const activeProjectContains = (path) => {
      const active = normalizePath(activeCanvasProjectPath);
      return !!active && normalizePath(path).startsWith(active + '/');
    };
    // 其他画布项目的 assets/outputs/聊天归档：automation status、read_image、
    // 项目浏览都会反复报这些路径。把同一张图复制进当前项目只会造成两份文件，
    // 因此自动队列一律跳过；需要时仍可从文件卡片/图片输出手动加入。
    function autoAddCandidates(event) {
      const data = event && event.data;
      if (!data) return [];
      let candidates = [];
      if (event.type === 'assistant/message' || event.type === 'assistant/chunk') {
        candidates = extractAssistantVisibleImages(event);
      } else if (event.type === 'tool/result') {
        if (!autoAddToolAllowed(toolNameOfResult(event))) return [];
        candidates = extractImagePaths(event).map((entry) => entry.path);
      } else {
        return [];
      }
      return candidates.filter((path) => {
        if (!path || !isLocalAbsolutePath(path) || attachmentFromPath(path)) return false;
        if (managedImageArea(path) && !activeProjectContains(path)) return false;
        return true;
      });
    }
    // ---- 其他渠道产出 → 自动上画布候选队列 ----
    // 首次出图失败后 agent 换工具/换渠道重试成功的图,不走宿主 generation-status
    // 登记,原有自动上画布管线看不见它们(用户实测:重试图一张也上不去)。
    // 这里只收「助手最终可见文本里的路径」和「生图/图片处理工具的产出」,
    // 由 CanvasOverlay 的轮询统一消费:mtime 新鲜度过滤 → 槽位/判重管线与
    // generation-status 完全同款。只收"页面加载后发生的实时轮次"——历史
    // 回放的事件时间戳早于 clientLoadedAt,不进队列,否则重开会话就会把
    // 全部历史图灌上画布。附件引用没有文件 mtime 可判,不自动加(菜单手动加)。
    const otherChannelImageQueue = [];
    const otherChannelQueued = new Set();
    function queueOtherChannelImages(candidates, eventTime, startTime) {
      if (!Array.isArray(candidates)) return;
      const live = Number(eventTime || 0) === 0 || Number(eventTime || 0) >= clientLoadedAt - 5000;
      if (!live || !canvasAutoAddEnabled()) return;
      for (const path of candidates) {
        if (!path || !isLocalAbsolutePath(path) || attachmentFromPath(path)) continue;
        if (managedImageArea(path) && !activeProjectContains(path)) continue;
        if (otherChannelQueued.has(path)) continue;
        otherChannelQueued.add(path);
        otherChannelImageQueue.push({ path: String(path), startTime: Number(startTime) || 0 });
      }
    }
    // ---- 聊天生图自动上画布(1.9)----
    // 开关默认开启;批量生图或大量抽卡重跑时建议关闭,改回卡片上的手动「加入画布」。
    // 自动上画布只认宿主 /dsh-canvas/generation-status 登记的本轮产出路径,
    // 复用与手动按钮完全相同的令牌通道,不新增任何旁路。
    const autoAddDispatched = new Set();
    function canvasAutoAddEnabled() {
      try { return window.localStorage.getItem(AUTO_ADD_KEY) !== 'off'; } catch (err) { return true; }
    }
    function setCanvasAutoAddEnabled(value) {
      try { window.localStorage.setItem(AUTO_ADD_KEY, value ? 'on' : 'off'); } catch (err) {}
    }
    function dispatchGeneratedToCanvas(path) {
      if (!path || autoAddDispatched.has(path)) return false;
      autoAddDispatched.add(path);
      // 宿主登记的产出路径本身就是绝对归档路径,与手动按钮点击时
      // dispatchResolvedImage 拿到的 actionPath 同构,直接派发即可。
      if (attachmentFromPath(path)) dispatchResolvedImage(path);
      else dispatchAddImage(path, displaySourceUrl(path), true);
      return true;
    }
    function revealImageInFinder(path) {
      if (attachmentFromPath(path)) {
        window.alert('这张图片是聊天历史附件，无法直接在系统文件管理器中定位');
        return;
      }
      const resolved = resolveImagePath(path);
      if (!resolved || resolved.indexOf('data:image/') === 0) {
        window.alert('这张图片没有可定位的本地文件');
        return;
      }
      fetch('/dsh-canvas/reveal-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: resolved })
      })
        .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
        .then((result) => {
          if (!result.ok || !result.data || !result.data.ok) throw new Error(result.data && result.data.error || '无法在文件夹中显示');
        })
        .catch((err) => window.alert('无法在文件夹中显示：' + String((err && err.message) || err)));
    }
