    // Adobe 桥接（客户端半边）。协议契约：adobe-bridge/PROTOCOL.md；纯函数/常量来自内联的
    // shared/utils/adobe-bridge.js（ADOBE_BRIDGE_APP_LABELS / isAdobeBridgePath …）。
    //
    //   收件：createAdobeBridgePoller —— 画布可见且已绑项目时每 3s：心跳 activate → 拉取 inbound
    //         → 未在画布的文件 add-image（customData.dshBridge 打印出处）→ ack 清单。
    //   发件：requestAdobeBridgeReturn —— srcdoc「→Ps / →Ai」按钮的 request-bridge-return 消息 → host /return。
    //   安装：fetchAdobeBridgeInstallStatus + installAdobeBridgeScripts / installAdobeBridgeCepPanel ——
    //         「更多」菜单只在检测到缺失时显示对应安装按钮（详见函数注释）。
    //
    // 通用"项目新文件自动上画布"会跳过 ADOBE桥接/ 下的路径（isAdobeBridgePath），避免与这里重复添加。
    const ADOBE_BRIDGE_POLL_MS = 3000;
    const adobeBridgeQuery = (current) => 'cwd=' + encodeURIComponent(current.cwd || '') + '&project=' + encodeURIComponent(current.project || '');
    const adobeBridgeJson = (url, body) => fetch(url, body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    ).then((r) => r.json().then((data) => ({ ok: r.ok, data })));

    /**
     * @param {object} deps
     * @param {() => {cwd?:string, project?:string, sessionId?:string}} deps.getProject
     * @param {(path:string) => boolean} deps.isLinked 画布上是否已有该源文件
     * @param {(path:string) => boolean} deps.isQueued 是否已在加入队列
     * @param {(items: object[]) => void} deps.addImages 交给 pendingRef + flushPending
     * @param {(text:string) => void} deps.setFeedback
     */
    function createAdobeBridgePoller({ getProject, isLinked, isQueued, addImages, setFeedback }) {
      let timer = 0;
      let disposed = false;
      let busy = false;
      let fastUntil = 0;
      const schedule = () => {
        if (disposed) return;
        clearTimeout(timer);
        timer = setTimeout(tick, Date.now() < fastUntil ? 250 : ADOBE_BRIDGE_POLL_MS);
      };
      const tick = async () => {
        if (disposed) return;
        const current = getProject() || {};
        if (busy || document.visibilityState !== 'visible' || !current.project) { schedule(); return; }
        busy = true;
        try {
          const heartbeat = { cwd: current.cwd || '', project: current.project || '', sessionId: current.sessionId || '' };
          await adobeBridgeJson('/dsh-canvas/adobe-bridge/activate', heartbeat).catch(() => null);
          const result = await adobeBridgeJson('/dsh-canvas/adobe-bridge/inbound?' + adobeBridgeQuery(current));
          if (disposed || !result.ok || !result.data || !result.data.ok || !Array.isArray(result.data.jobs)) return;
          for (const job of result.data.jobs) {
            if (disposed || current.project !== getProject()?.project || current.sessionId !== getProject()?.sessionId) return;
            const items = Array.isArray(job.items) ? job.items : [];
            const fresh = items.filter((item) => item && item.path && !isLinked(item.path) && !isQueued(item.path));
            if (fresh.length) {
              addImages(fresh.map((item) => ({
                path: item.path, name: item.name, mtime: item.mtime, size: item.size, kind: item.kind, url: item.url, managed: true, explicit: true,
                customData: { dshBridge: { jobId: job.jobId, file: item.name, app: job.app, layer: item.layer && item.layer.name || '', document: job.document && job.document.name || '' } }
              })));
            }
            fastUntil = 0;
            await adobeBridgeJson('/dsh-canvas/adobe-bridge/ack', { ...heartbeat, manifest: job.manifestName }).catch(() => null);
            const label = ADOBE_BRIDGE_APP_LABELS[job.app] || job.app;
            const names = items.map((item) => (item.layer && item.layer.name) || item.name).join('、');
            setFeedback('✓ 已从 ' + label + ' 接收 ' + items.length + ' 张图片' + (fresh.length !== items.length ? '（' + (items.length - fresh.length) + ' 张已在画布）' : '') + '：' + names);
          }
        } catch (err) {
          // 轮询失败静默重试；host 不在线时 fetch 直接 reject，不打扰用户。
        } finally {
          busy = false;
          schedule();
        }
      };
      return {
        start() { disposed = false; clearTimeout(timer); void tick(); },
        collectNow() { if (!disposed) { fastUntil = Date.now() + 3500; clearTimeout(timer); void tick(); } },
        stop() { disposed = true; clearTimeout(timer); }
      };
    }

    /** srcdoc「→Ps / →Ai」→ 写发件箱；host 会顺手远程置入运行中的 PS/AI（用户不必开面板）。detail: { app, items:[…] } */
    function requestAdobeBridgeReturn(current, detail, setFeedback, controlled = false) {
      const app = ADOBE_BRIDGE_APPS.includes(detail && detail.app) ? detail.app : 'photoshop';
      const label = ADOBE_BRIDGE_APP_LABELS[app];
      const items = Array.isArray(detail && detail.items) ? detail.items : [];
      setFeedback('正在把 ' + items.length + ' 张图片送回 ' + label + '…');
      return adobeBridgeJson('/dsh-canvas/adobe-bridge/return', { cwd: current.cwd || '', project: current.project || '', app, items, ...(controlled ? { singleJob: true, sessionId: current.sessionId || '' } : {}) })
        .then((result) => {
          if (!result.ok || !result.data || !result.data.ok) throw new Error((result.data && result.data.error) || '写入发件箱失败');
          const d = result.data;
          if (controlled) return d;
          const remote = d.remote || {};
          const originName = d.origin ? ((d.origin.layer && d.origin.layer.name) || (d.origin.document && d.origin.document.name) || '') : '';
          let tail;
          if (Number(remote.placed) > 0) tail = '已直接置入 ' + label + (originName ? '并归位到「' + originName + '」' : '') + '（' + remote.placed + ' 项）';
          else if (remote.attempted && !remote.running) tail = label + ' 未运行——打开它后在「文件 → 脚本 → DSH画布桥接」面板点「置入」';
          else if (remote.error) tail = '自动置入失败：' + remote.error + '；可在 ' + label + ' 面板点「置入」';
          else tail = '在 ' + label + ' 面板点「置入」';
          setFeedback('✓ ' + tail + '（发件箱 #' + d.seq + '，' + (d.files || []).length + ' 个文件）');
        })
        .catch((err) => {
          if (controlled) throw err;
          setFeedback('⚠ 返回 ' + label + ' 失败：' + String((err && err.message) || err));
        });
    }

    /** 顶栏「取 Ps 图层 / 取 Ai 对象」：远程让运行中的 PS/AI 把当前选区送进收件箱，轮询器随后自动上画布。 */
    function pullFromAdobe(current, app, setFeedback, opts) {
      const label = ADOBE_BRIDGE_APP_LABELS[app] || app;
      const what = app === 'photoshop' ? '图层' : '对象';
      setFeedback('正在从 ' + label + ' 取当前选中的' + what + '…');
      return adobeBridgeJson('/dsh-canvas/adobe-bridge/pull', { cwd: current.cwd || '', project: current.project || '', sessionId: current.sessionId || '', app, merged: !!(opts && opts.merged), dpi: opts && opts.dpi, ...(opts?.controlled ? { singleJob: true } : {}) })
        .then((result) => {
          const d = result.data || {};
          if (!result.ok || !d.ok) throw new Error(d.error || '取回失败');
          if (opts?.controlled) return d;
          setFeedback('✓ 已从 ' + label + ' 取到 ' + d.count + ' 项' + what + '，正在加入画布');
          return d.count;
        })
        .catch((err) => {
          if (opts?.controlled) throw err;
          setFeedback('⚠ 从 ' + label + ' 取' + what + '失败：' + String((err && err.message) || err));
        });
    }

    // Chat may name selected elements, never paths, file content or arbitrary Adobe commands.
    async function controlAdobe(app, direction, ids, env) {
      if (!ADOBE_BRIDGE_APPS.includes(app) || !['pull', 'send'].includes(direction)) throw new Error('未知 Adobe 操作');
      env.check();
      if (!env.project?.project) throw new Error('请先打开画布项目');
      const label = ADOBE_BRIDGE_APP_LABELS[app];
      if (direction === 'send') {
        if (!Array.isArray(ids) || !ids.length || ids.length > 50 || new Set(ids).size !== ids.length ||
          ids.some(id => typeof id !== 'string' || !id)) throw new Error('请选择 1 至 50 张不同的画布图片');
        const scene = env.scene();
        const images = new Map((scene?.elements || []).filter(el => el?.type === 'image' && !el.isDeleted).map(el => [el.id, el]));
        const items = ids.map(id => {
          const el = images.get(id);
          if (!el) throw new Error('画布选区已变化，请重新选择要发送的图片');
          const custom = el.customData || {};
          const sourcePath = String(custom.dshSourcePath || '');
          const dataURL = sourcePath ? '' : scene.files?.[el.fileId]?.dataURL;
          if (!sourcePath && !dataURL) throw new Error('所选图片没有可返回的数据');
          return { elementId: id, fileId: el.fileId, name: custom.dshFileName || '画布图片-' + id.slice(-6) + '.png',
            sourcePath, sourceKind: custom.dshSourceKind || 'image', dataURL, bridge: custom.dshBridge || null };
        });
        const result = await requestAdobeBridgeReturn(env.project, { app, items }, env.feedback, true);
        env.check();
        const placed = Number(result.remote?.placed || 0);
        if (placed && placed !== items.length) throw new Error('置入数量与选区不一致，请先核对 ' + label + ' 文档');
        env.feedback(placed ? '✓ 已在 ' + label + ' 置入 ' + placed + ' 项' :
          '已加入发件箱，尚未置入。请确认 ' + label + ' 已打开文档并获授权，再在桥接面板点「置入」');
        return { placed, queued: !placed };
      }

      const { count, jobId } = await pullFromAdobe(env.project, app, env.feedback, { controlled: true, dpi: app === 'illustrator' ? 150 : undefined });
      env.check();
      if (!jobId || !Number.isInteger(count) || count < 1) throw new Error('未取得有效的 Adobe 接收清单，请核对画布');
      env.feedback('正在把 ' + count + ' 项 ' + label + ' 内容加入画布…');
      env.collect();
      const received = () => (env.scene()?.elements || []).filter(el => {
        const bridge = el?.customData?.dshBridge;
        return el?.type === 'image' && !el.isDeleted && bridge?.app === app && !bridge.derived && bridge.jobId === jobId;
      }).map(el => el.id);
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        env.check();
        const incoming = received();
        if (incoming.length === count) {
          const saved = await env.flush();
          env.check();
          const present = new Set(received());
          if (saved?.stale || saved?.ok === false || incoming.some(id => !present.has(id))) throw new Error('画布内容已变化，未确认保存 Adobe 选区');
          env.feedback('✓ 已从 ' + label + ' 取回并保存 ' + count + ' 项');
          return { ids: incoming };
        }
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      throw new Error('等待 Adobe 选区加入画布超时，请先核对画布，避免重复取回');
    }

    /** 「更多」菜单按需显示安装入口：查一次桥接状态，缺什么才显示对应按钮。
     *  查询失败按"已安装"处理（不让按钮闪现），装完后由调用方再查一次让按钮消失。 */
    function fetchAdobeBridgeInstallStatus() {
      return adobeBridgeJson('/dsh-canvas/adobe-bridge/status')
        .then((result) => {
          const d = (result.ok && result.data && result.data.ok) ? result.data : {};
          return { scriptsInstalled: d.scriptsInstalled !== false, cepInstalled: d.cepInstalled !== false };
        })
        .catch(() => ({ scriptsInstalled: true, cepInstalled: true }));
    }

    /** 安装入口（菜单里按需出现，见 fetchAdobeBridgeInstallStatus）。
     *  elevate=false：只刷新用户副本（远程驱动 / 「浏览…」用它；DSH 启动时也自动做，无 UI 入口）。
     *  elevate=true（macOS）：PS/AI 的应用脚本目录都是 root 权限，弹系统管理员密码框把脚本装进菜单——
     *  密码由 macOS 自己的对话框收集，插件接触不到。实测 PS 2025 不扫描用户级目录，菜单入口只有这条路。 */
    function installAdobeBridgeScripts(setFeedback, elevate) {
      setFeedback(elevate ? '请在系统弹出的对话框里输入 Mac 管理员密码…' : '正在刷新桥接脚本副本…');
      return adobeBridgeJson('/dsh-canvas/adobe-bridge/install-scripts', { elevate: !!elevate })
        .then((result) => {
          const d = result.data || {};
          if (!result.ok || !d.ok) throw new Error(d.error || '安装失败');
          const okNames = (d.installed || []).map((i) => i.name).join('、');
          if (!elevate) {
            setFeedback('✓ 脚本副本已刷新：' + (d.userCopyDir || '') + (okNames ? '；菜单目录也已更新（' + okNames + '）' : '；要进 PS/AI 菜单请点「🔐 安装 PS / AI 菜单面板」'));
            return;
          }
          const badText = (d.errors || []).map((e) => (e.name ? e.name + '：' : '') + e.error).join('；');
          setFeedback((okNames ? '✓ 已装进 ' + okNames + ' 的脚本菜单。重启 PS/AI 后在「文件 → 脚本」里就有「DSH画布桥接」' : '⚠ 没有装进任何 Adobe 菜单目录。' + (d.manualHint || '')) + (badText ? '。未成功：' + badText : ''));
        })
        .catch((err) => setFeedback('⚠ ' + (elevate ? '安装菜单面板' : '刷新脚本副本') + '失败：' + String((err && err.message) || err)));
    }

    /** 「更多 → 🧩 安装常驻面板」：CEP 扩展装进用户级目录（免管理员），重启 PS/AI 后
     *  「窗口 → 扩展(旧版) → DSH 画布桥接」出现——可停靠、不挡应用、自动轮询发件箱。DSH 启动时也会自动装。 */
    function installAdobeBridgeCepPanel(setFeedback) {
      setFeedback('正在安装 CEP 常驻面板（用户级目录，不需要密码）…');
      return adobeBridgeJson('/dsh-canvas/adobe-bridge/install-scripts', { cep: true })
        .then((result) => {
          const d = result.data || {};
          if (!result.ok || !d.ok) throw new Error(d.error || '安装失败');
          const debug = d.debugMode && d.debugMode.set ? '' : '；未能自动打开"允许未签名扩展"开关（' + ((d.debugMode && d.debugMode.failures || []).join('、') || '原因未知') + '），面板可能不显示';
          setFeedback('✓ 常驻面板已安装：' + d.dir + '。重启 Photoshop / Illustrator 后在「窗口 → 扩展（旧版）」里打开「DSH 画布桥接」' + debug);
        })
        .catch((err) => setFeedback('⚠ 安装常驻面板失败：' + String((err && err.message) || err)));
    }
