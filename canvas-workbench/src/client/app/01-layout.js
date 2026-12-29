    // ---- right-docked overlay panel ----
    // ---- real split-pane: push the app content left by the panel width ----
    function findAppFrame() {
      const layer = document.querySelector('[data-shell-overlay]');
      return layer && layer.parentElement ? layer.parentElement : null;
    }
    let layoutPulseFrame = 0;
    let layoutPulseTimer = 0;
    let layoutPulseLateTimer = 0;
    function notifySplitLayout() {
      cancelAnimationFrame(layoutPulseFrame);
      clearTimeout(layoutPulseTimer);
      clearTimeout(layoutPulseLateTimer);
      layoutPulseFrame = requestAnimationFrame(() => {
        layoutPulseFrame = requestAnimationFrame(() => {
          // DSH 的聊天列表和输入框会缓存可用宽度；主动模拟一次窗口尺寸变化，
          // 等价于用户手动拖动分隔条，但不会移动实际窗口。
          window.dispatchEvent(new Event('resize'));
          if (window.visualViewport) window.visualViewport.dispatchEvent(new Event('resize'));
        });
      });
      // 字体、会话输入框等异步布局完成后再校正一次。
      layoutPulseTimer = setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
      layoutPulseLateTimer = setTimeout(() => window.dispatchEvent(new Event('resize')), 720);
    }
    function applyFramePadding(px) {
      const frame = findAppFrame();
      if (!frame) return;
      const padding = px ? px + 'px' : '';
      if (frame.style.paddingRight === padding) return;
      frame.style.boxSizing = px ? 'border-box' : '';
      frame.style.minWidth = px ? '0' : '';
      frame.style.paddingRight = padding;
      notifySplitLayout();
    }

    function canvasPathWithin(parent, child) {
      const base = String(parent || '').replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/g, '');
      const target = String(child || '').replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/g, '');
      if (!base || !target) return false;
      const insensitive = /^[A-Za-z]:\//.test(base) || /^[A-Za-z]:\//.test(target);
      const left = insensitive ? base.toLowerCase() : base;
      const right = insensitive ? target.toLowerCase() : target;
      return right === left || right.indexOf(left + '/') === 0;
    }

    class CanvasOverlayBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error) {
        try { console.error('[canvas-workbench] CanvasOverlay render failed', error); } catch (_) {}
      }
      render() {
        if (!this.state.error) return React.createElement(CanvasOverlay, this.props);
        const message = String(this.state.error && this.state.error.message || this.state.error || 'unknown error');
        return React.createElement('div', {
          style: { position: 'fixed', top: 0, right: 0, bottom: 0, width: '420px', zIndex: 1000, background: '#15171c', color: '#fecaca', padding: '24px', boxSizing: 'border-box', font: '13px/1.5 sans-serif', whiteSpace: 'pre-wrap', overflow: 'auto', pointerEvents: 'auto' }
        }, 'Canvas overlay failed\\n' + message);
      }
    }

    // The shell overlay and conversation dock are separate DSH slots. Only share
    // view state and callbacks. DSH retains its editor, draft, IME and turn list.
    const canvasChatListeners = new Set();
    let canvasChatView = null;
    function publishCanvasChat(view) {
      canvasChatView = view;
      canvasChatListeners.forEach(listener => listener(view));
    }
    function useCanvasChatView() {
      const [view, setView] = React.useState(() => canvasChatView);
      React.useLayoutEffect(() => {
        canvasChatListeners.add(setView);
        setView(canvasChatView);
        return () => canvasChatListeners.delete(setView);
      }, []);
      return view;
    }
    function focusCanvasComposer() {
      requestAnimationFrame(() => {
        const input = document.querySelector('[data-cw-chat] [data-composer-seat] [data-composer-input]');
        input?.focus({ preventScroll: true });
      });
    }
    // Keep the native history and its scroll range. The browser can skip
    // offscreen message contents once their real block size is known.
    function observeCanvasChatRows(scroll) {
      if (!scroll?.querySelectorAll || typeof ResizeObserver !== 'function') return;
      const selector = '[data-chat-flow-kind]';
      const rows = new Set();
      const sizes = new ResizeObserver(entries => {
        for (const {target, contentRect} of entries) {
          if (!rows.has(target) || !contentRect.height) continue;
          target.style.setProperty('--cw-row-height', contentRect.height + 'px');
          target.dataset.cwSized = '';
        }
      });
      const forget = row => {
        if (!rows.delete(row)) return;
        sizes.unobserve(row);
        delete row.dataset.cwSized;
        row.style.removeProperty('--cw-row-height');
      };
      const observe = row => {
        if (rows.has(row) || !scroll.contains(row)) return;
        rows.add(row);
        sizes.observe(row);
      };
      const visit = (node, fn) => {
        if (node.nodeType !== 1) return;
        if (node.matches(selector)) fn(node);
        node.querySelectorAll(selector).forEach(fn);
      };
      const changes = new MutationObserver(records => {
        for (const record of records) {
          record.removedNodes.forEach(node => visit(node, forget));
          record.addedNodes.forEach(node => visit(node, observe));
        }
      });
      scroll.querySelectorAll(selector).forEach(observe);
      changes.observe(scroll, {childList:true, subtree:true});
      return () => {
        changes.disconnect();
        rows.forEach(forget);
        sizes.disconnect();
      };
    }
    function useCanvasChatSeat(ref, view, sessionId) {
      const mode = view?.mode;
      const overlay = mode && mode !== 'hidden' ? view?.overlay : null;
      const setMode = view?.setMode;
      const composer = React.useRef(null);
      React.useLayoutEffect(() => {
        if (!overlay) return;
        const chat = ref.current?.closest('[data-composer-seat]')?.closest('[data-conversation-content]');
        if (!chat || chat.getAttribute('data-conversation-variant') === 'embedded') return;
        return observeCanvasChatRows(chat.querySelector('[data-conversation-scroll]'));
      }, [ref, overlay, sessionId]);
      // Keep the reservation installed across a mode switch. Removing it even
      // for a synchronous layout read would momentarily resize the iframe.
      React.useLayoutEffect(() => {
        if (!overlay) return;
        return () => {
          composer.current = null;
          overlay.style.removeProperty('--cw-composer-space');
          overlay.style.removeProperty('--cw-chat-space');
        };
      }, [overlay, sessionId]);
      React.useLayoutEffect(() => {
        if (!overlay) return;
        const seat = ref.current?.closest('[data-composer-seat]');
        const chat = seat?.closest('[data-conversation-content]');
        if (!chat || chat.getAttribute('data-conversation-variant') === 'embedded') return;
        const history = mode === 'history';
        chat.dataset.cwChat = mode;
        // Only the compact composer reserves canvas space. Keep its last size
        // while history floats above it, even if the native editor reflows.
        // Notices still need to clear the whole visible conversation.
        const measure = () => {
          if (!history || !composer.current) {
            const height = Math.ceil(seat.getBoundingClientRect().height);
            if (height > 0) composer.current = height;
          }
          const height = composer.current;
          if (height) overlay.style.setProperty('--cw-composer-space', height + 16 + 'px');
          const visible = history ? Math.ceil(chat.getBoundingClientRect().height) : height;
          if (visible) overlay.style.setProperty('--cw-chat-space', visible + 16 + 'px');
        };
        let frame = 0;
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
          if (!frame) frame = requestAnimationFrame(() => { frame = 0; measure(); });
        }) : null;
        observer?.observe(history ? chat : seat);
        measure();
        const scroll = chat.querySelector('[data-conversation-scroll]');
        const animation = history && scroll ? requestAnimationFrame(() => {
          scroll.scrollTop = scroll.scrollHeight;
        }) : 0;
        // Watch the real send control switch to Stop, including keyboard submits.
        // Do not intercept Return or expose a second submit path.
        const busy = () => !!seat.querySelector('button[aria-label^="停止"],button[aria-label^="中止"],button[aria-label^="Stop"]');
        let wasBusy = busy();
        const activity = new MutationObserver(() => {
          const active = busy();
          if (!wasBusy && active) setMode('history');
          wasBusy = active;
        });
        if (!history) activity.observe(seat, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
        return () => {
          if (animation) cancelAnimationFrame(animation);
          if (frame) cancelAnimationFrame(frame);
          observer?.disconnect();
          activity.disconnect();
          delete chat.dataset.cwChat;
        };
      }, [ref, mode, overlay, sessionId, setMode]);
    }
