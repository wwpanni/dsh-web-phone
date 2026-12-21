/**
 * Injected into the DSH web page to report whether DSH's left sidebar is open
 * as a drawer (mobile layout) and to let the app close it when the Android
 * back key is pressed.
 *
 * DSH marks the open drawer with a sidebar element carrying
 * `data-shortcut-modal="sidebar"` and `aria-modal="true"`. Its modal layer
 * registers a document-level Escape handler that calls the sidebar toggle,
 * so a synthetic Escape keydown closes the drawer; clicking the mask is a
 * fallback if the Escape path changes.
 */
export const DRAWER_BRIDGE_SCRIPT = `
(function () {
  if (window.__dshDrawerBridgeInstalled) return;
  window.__dshDrawerBridgeInstalled = true;

  function isDrawerOpen() {
    var el = document.querySelector('[data-shortcut-modal="sidebar"]');
    return el !== null && el.getAttribute('aria-modal') === 'true';
  }

  function post(open) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(
          JSON.stringify({ type: 'DSH_DRAWER_STATE', open: open })
        );
      }
    } catch (e) {
      // Ignore bridge failures.
    }
  }

  var last = null;
  function sync() {
    var open = isDrawerOpen();
    if (open !== last) {
      last = open;
      post(open);
    }
  }

  window.__dshDrawerOpen = isDrawerOpen;

  window.__dshCloseDrawer = function () {
    if (!isDrawerOpen()) return false;
    try {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
    } catch (e) {
      // KeyboardEvent may be unavailable on very old WebViews.
    }
    // Fallback: click the drawer mask if Escape did not close it.
    window.setTimeout(function () {
      if (!isDrawerOpen()) return;
      var mask = document.querySelector('[data-sidebar-mask]');
      if (mask && typeof mask.click === 'function') mask.click();
    }, 80);
    return true;
  };

  try {
    var observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        'aria-modal',
        'data-shortcut-modal',
        'data-sidebar-collapsed',
        'data-sidebar-drawer',
        'role',
      ],
    });
  } catch (e) {
    // MutationObserver unavailable: fall back to a light poll.
    window.setInterval(sync, 600);
  }

  window.addEventListener('pageshow', sync);
  document.addEventListener('DOMContentLoaded', sync);
  sync();
  window.setTimeout(sync, 0);
})();
true;
`;
