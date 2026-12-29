    // Run only from an explicit node action. Merely connecting, loading or
    // retrying a graph save must never consume an image request.
    async function generateGraphFrame({ context, prompt, images = [], ratio = '16:9', signal, onProgress }) {
      signal?.throwIfAborted();
      const text = String(prompt || '').trim();
      if (!context?.cwd || !context?.project) throw new Error('请先打开画布项目');
      if (!text) throw new Error('请填写提示词或连接提示词节点');
      if (text.length > 8000) throw new Error('提示词最多 8000 字，请缩短后再生成');
      if (!['1:1', '16:9', '9:16'].includes(ratio)) throw new Error('请选择方形、横屏或竖屏画幅');
      if (images.length > 5) throw new Error('最多连接 5 张参考图，请减少连线');
      const refs = images.map((item, index) => {
        if (!/^data:image\/(?:png|jpeg);base64,/i.test(item?.url || ''))
          throw new Error('第 ' + (index + 1) + ' 张参考图不可用，请重新连接 PNG 或 JPEG');
        return item.url;
      });
      if (refs.reduce((total, url) => total + url.length, 0) > 4 * Math.ceil(32 * 1024 * 1024 / 3) + 160)
        throw new Error('参考图合计超过 32 MB，请减少图片或缩小尺寸');
      const { cwd, project, sessionId } = context;
      const stage = refs.length ? 'Codex 正在参考 ' + refs.length + ' 张图片生成' : 'Codex 正在根据提示词生成图片';
      const start = Date.now();
      onProgress?.(stage);
      const timer = onProgress && setInterval(() => {
        if (!signal?.aborted) onProgress(stage + ' · ' + Math.floor((Date.now() - start) / 1000) + ' 秒');
      }, 5000);
      try {
        const response = await fetch('/dsh-canvas/video-frame', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
          body: JSON.stringify({ cwd, project, sessionId, prompt: text, ratio, images: refs })
        });
        const result = await response.json().catch(() => null);
        signal?.throwIfAborted();
        if (!response.ok || !result?.ok) {
          if (response.status === 404) throw new Error('未加载分镜生图功能，请重启 DSH');
          throw new Error(result?.error || '分镜生图未返回有效结果，请检查 DSH 连接');
        }
        if (!/^data:image\/(?:png|jpeg);base64,[\w+/]/i.test(result.dataURL || '') || !result.name)
          throw new Error('分镜生图未返回有效图片');
        onProgress?.('图片已生成，正在加入画布');
        return { dataURL: result.dataURL, name: result.name };
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof TypeError) throw new Error('与 DSH 的连接已中断，生图状态未知，请先核对任务');
        throw error;
      } finally {
        if (timer != null) clearInterval(timer);
      }
    }
