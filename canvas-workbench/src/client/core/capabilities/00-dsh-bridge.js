    // ---- design-mode toggle in the composer dock ----
    let conversationApi = null;
    let uiConversationApi = null;
    let clientRootContext = null;
    let modelDirectoriesApi = null;
    let dshConfigurationHelper = null;
    let activeChatModelSelection = null;
    let activeChatCwd = '';
    let activeChatSessionId = '';
    let activeCanvasProjectPath = '';
    let activeChatContextRevision = 0;
    function conversationServiceUsable(service) {
      // 新版官方桌面把 createDraftImages(sessionId, files) 改名为 createDrafts;
      // 两条签名都认,旧版 DSH 不受影响。
      return Boolean(service) && (typeof service.createDrafts === 'function' || typeof service.createDraftImages === 'function');
    }
    function currentConversationService() {
      if (conversationApi && conversationServiceUsable(conversationApi)) return conversationApi;
      var root = clientRootContext;
      var candidates = [];
      try { if (root && typeof root.get === 'function') candidates.push(root.get('conversation')); } catch (e) {}
      try { candidates.push(root && root.conversation); } catch (e) {}
      for (var index = 0; index < candidates.length; index += 1) {
        var candidate = candidates[index];
        if (conversationServiceUsable(candidate)) { conversationApi = candidate; return candidate; }
      }
      // 不能把只有图片 URL 的 uiConversation 当草稿服务：它没有 createDrafts。
      return null;
    }
    async function waitForConversationService() {
      for (var attempt = 0; attempt < 12; attempt += 1) {
        var service = currentConversationService();
        if (service && conversationServiceUsable(service)) return service;
        await new Promise(function(resolve){setTimeout(resolve,100);});
      }
      return null;
    }
    function imageServiceUsable(service) {
      return Boolean(service) && typeof service.imageUrl === 'function';
    }
    function currentImageService() {
      if (imageServiceUsable(uiConversationApi)) return uiConversationApi;
      var root = clientRootContext;
      var candidates = [];
      try { if (root && typeof root.get === 'function') candidates.push(root.get('uiConversation'), root.get('conversation')); } catch (e) {}
      try { candidates.push(root && root.uiConversation, root && root.conversation); } catch (e) {}
      if (conversationApi) candidates.push(conversationApi);
      for (var index = 0; index < candidates.length; index += 1) {
        var candidate = candidates[index];
        if (imageServiceUsable(candidate)) { uiConversationApi = candidate; return candidate; }
      }
      return null;
    }
    async function waitForImageService() {
      for (var attempt = 0; attempt < 12; attempt += 1) {
        var service = currentImageService();
        if (service && imageServiceUsable(service)) return service;
        await new Promise(function(resolve){setTimeout(resolve,100);});
      }
      return null;
    }
    function setActiveChatContext(cwd, sessionId) {
      const nextCwd = String(cwd || '').trim();
      const nextSessionId = String(sessionId || '');
      if (activeChatCwd === nextCwd && activeChatSessionId === nextSessionId) return;
      activeChatCwd = nextCwd;
      activeChatSessionId = nextSessionId;
      activeChatContextRevision += 1;
      window.dispatchEvent(new CustomEvent('dsh-canvas:project-context', {
        detail: { cwd: activeChatCwd, sessionId: activeChatSessionId }
      }));
    }
    async function resolveAttachmentSource(path) {
      const ref = attachmentFromPath(path);
      const service = await waitForImageService();
      if (!ref || !service || !activeChatSessionId || !imageServiceUsable(service)) {
        return Promise.reject(new Error('图片附件暂不可用'));
      }
      return Promise.resolve(service.imageUrl(activeChatSessionId, ref));
    }
    function dispatchResolvedImage(path) {
      if (attachmentFromPath(path)) {
        resolveAttachmentSource(path)
          .then((url) => dispatchAddImage(path, url))
          .catch(() => {});
        return;
      }
      dispatchAddImage(path, displaySourceUrl(path));
    }
