/**
 * Injected into every DSH web page (after load).
 *
 * Gives the Android back key a structured understanding of what is "one level
 * back" inside the DSH single page app:
 *  1. any DSH modal layer / popup menu / sidebar drawer → dispatch Escape
 *  2. the session's right sidebar (mobile "开始" guide page, file preview,
 *     workspace files, tools panel):
 *       a. an active closable dock tab (file preview, files page, ...) →
 *          click its tab close control (returns to the previous tab / page)
 *       b. otherwise (e.g. the unclosable sole "开始" guide tab) →
 *          click the sidebar collapse control
 *  3. DSH global panel (plugin manager, schedule, ...):
 *       a. plugin manager detail/list headers → click their own back button
 *       b. schedule task detail → Escape on the detail aside
 *       c. otherwise → open the sidebar drawer and click the current session
 *  4. no DSH layer → report canBack=false so the app falls back to webview
 *     history / double-back exit.
 *
 * After closing a layer the bridge blurs focus restored to the trigger button,
 * which suppresses the tooltip bubble (e.g. "打开侧边栏") that appears on focus.
 *
 * Touch gestures:
 *  - rightward swipe starting 24~80dp from the left edge on the plain session
 *    page opens the session drawer (simulates clicking the sidebar opener);
 *  - leftward swipe while the drawer is open closes it.
 */
export const NAV_BRIDGE_SCRIPT = `(function () {
  if (window.__dshNavBridgeInstalled) return;
  window.__dshNavBridgeInstalled = true;

  var MODAL_SELECTOR = '[role="dialog"][aria-modal="true"], [data-menu-popup], [role="menu"]';
  var DRAWER_SELECTOR = '[data-shortcut-modal="sidebar"]';
  var PANEL_SELECTOR = '[data-global-panel]';
  var PLUGIN_PANEL_SELECTOR = '[data-plugin-panel]';
  var PANEL_BACK_SELECTOR = '[data-window-drag] > button';
  var RIGHTBAR_OPEN_SELECTOR = '[data-sidebar-right-panel][data-sidebar-right-open]';

  function isVisible(el) {
    if (!el || !el.getClientRects) return false;
    if (el.getClientRects().length === 0) return false;
    if (!el.ownerDocument || !el.ownerDocument.defaultView) return true;
    var style = el.ownerDocument.defaultView.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function modals() {
    var nodes = document.querySelectorAll(MODAL_SELECTOR);
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var role = el.getAttribute('role');
      var isDialog = role === 'dialog' && el.getAttribute('aria-modal') === 'true';
      var isMenu = role === 'menu' || el.hasAttribute('data-menu-popup');
      if ((isDialog || isMenu) && isVisible(el)) out.push(el);
    }
    return out;
  }

  function drawerOpen() {
    var el = document.querySelector(DRAWER_SELECTOR);
    return el !== null && el.getAttribute('aria-modal') === 'true' && isVisible(el);
  }

  function panelElement() {
    return document.querySelector(PANEL_SELECTOR);
  }

  function rightbarPanel() {
    var nodes = document.querySelectorAll(RIGHTBAR_OPEN_SELECTOR);
    for (var i = nodes.length - 1; i >= 0; i--) {
      if (isVisible(nodes[i])) return nodes[i];
    }
    return null;
  }

  function canBack() {
    if (modals().length > 0) return true;
    if (drawerOpen()) return true;
    if (rightbarPanel() !== null) return true;
    return panelElement() !== null;
  }

  function post(payload) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function pressEscape(target) {
    var node = target || document.body;
    if (!node || node === document.documentElement) node = document.body;
    try {
      node.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true,
      }));
    } catch (e) {}
  }

  function blurSoon() {
    var delays = [0, 80, 200, 400];
    for (var i = 0; i < delays.length; i++) {
      window.setTimeout(function () {
        var ae = document.activeElement;
        if (!ae || ae === document.body || ae === document.documentElement) return;
        var tag = ae.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) return;
        if (modals().length > 0) return;
        if (typeof ae.blur === 'function') ae.blur();
      }, delays[i]);
    }
  }

  function closeTopLayer() {
    var list = modals();
    if (list.length === 0) return false;
    var top = list[list.length - 1];
    var active = document.activeElement;
    var target = active && top.contains(active) ? active : top;
    pressEscape(target);
    if (top.getAttribute('data-shortcut-modal') === 'sidebar') {
      window.setTimeout(function () {
        if (!drawerOpen()) return;
        var mask = document.querySelector('[data-sidebar-mask]');
        if (mask && typeof mask.click === 'function') mask.click();
      }, 120);
    }
    blurSoon();
    return true;
  }

  function clickPanelBack() {
    var panel = panelElement();
    if (!panel) return false;
    var plugin = panel.querySelector(PLUGIN_PANEL_SELECTOR);
    if (!plugin) return false;
    var candidates = plugin.querySelectorAll(PANEL_BACK_SELECTOR);
    for (var i = 0; i < candidates.length; i++) {
      var button = candidates[i];
      if (isVisible(button) && !button.disabled) {
        button.click();
        blurSoon();
        return true;
      }
    }
    return false;
  }

  function closeScheduleDetail() {
    var panel = panelElement();
    if (!panel) return false;
    var page = panel.querySelector('[data-testid="task-manager-page"]');
    if (!page) return false;
    var aside = page.querySelector('aside');
    if (!aside || !isVisible(aside)) return false;
    pressEscape(aside);
    blurSoon();
    return true;
  }

  function closeRightbar() {
    var panel = rightbarPanel();
    if (!panel) return false;
    // Close the active dock tab first so back peels file previews and other
    // rightbar tabs one by one instead of hiding the whole sidebar at once.
    var pane = panel.querySelector('[data-dockkit-pane][data-dockkit-pane-active]') || panel;
    var tabs = pane.querySelectorAll('[role="tab"][aria-selected="true"][data-dockkit-tab]');
    for (var i = tabs.length - 1; i >= 0; i--) {
      var activeTab = tabs[i];
      if (!isVisible(activeTab)) continue;
      var closeButton = activeTab.querySelector('[data-dockkit-tab-close]');
      if (closeButton && isVisible(closeButton) && !closeButton.disabled) {
        closeButton.click();
        blurSoon();
        return true;
      }
      break;
    }
    var toggle = panel.querySelector('[data-sidebar-right-toggle]');
    if (!toggle || !isVisible(toggle) || toggle.disabled) return false;
    toggle.click();
    blurSoon();
    return true;
  }

  function openSessionFromPanel() {
    var toggle = document.querySelector('[data-sidebar-toggle]') || document.querySelector('[data-sidebar-opener]');
    if (!toggle) return false;
    toggle.click();
    var deadline = Date.now() + 1800;
    (function attempt() {
      var rows = document.querySelectorAll('[data-row-key^="session:"]');
      var selected = null;
      var first = null;
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        if (!isVisible(row)) continue;
        if (row.hasAttribute('aria-description')) continue;
        if (!first) first = row;
        if (row.getAttribute('aria-selected') === 'true') { selected = row; break; }
      }
      var pick = selected || first;
      if (pick && typeof pick.click === 'function') {
        pick.click();
        blurSoon();
        return;
      }
      if (Date.now() < deadline) {
        window.setTimeout(attempt, 90);
        return;
      }
      if (drawerOpen()) pressEscape(document.body);
    })();
    return true;
  }

  // ---- left-edge swipe gestures -------------------------------------------------
  // 24dp ~ 80dp from the left edge, expressed as a fraction of the viewport width
  // so mobile mode (390dp) and desktop mode (1024 CSS px scaled) agree closely.
  var SWIPE_ZONE_START = 0.062;
  var SWIPE_ZONE_END = 0.205;
  var SWIPE_MIN_DX = 0.205;
  var SWIPE_MAX_MS = 600;
  var swipe = null;

  function editableTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') return true;
    return target.isContentEditable === true;
  }

  function hasTextSelection() {
    try {
      var sel = window.getSelection && window.getSelection();
      return sel !== null && sel !== undefined && !sel.isCollapsed && String(sel).length > 0;
    } catch (e) {
      return false;
    }
  }

  function openDrawerByGesture() {
    // Only the drawer-mode opener: in wide mode the toggle would collapse the
    // already-visible column instead of opening anything.
    var openers = document.querySelectorAll('[data-sidebar-opener]');
    for (var i = 0; i < openers.length; i++) {
      var button = openers[i];
      if (isVisible(button) && !button.disabled) {
        button.click();
        return true;
      }
    }
    return false;
  }

  function closeDrawerByGesture() {
    var drawer = document.querySelector(DRAWER_SELECTOR);
    if (!drawer) return false;
    pressEscape(drawer);
    window.setTimeout(function () {
      if (!drawerOpen()) return;
      var mask = document.querySelector('[data-sidebar-mask]');
      if (mask && typeof mask.click === 'function') mask.click();
    }, 120);
    blurSoon();
    return true;
  }

  function onTouchStart(event) {
    swipe = null;
    if (!event.touches || event.touches.length !== 1) return;
    var target = event.target;
    if (editableTarget(target)) return;
    var touch = event.touches[0];
    swipe = { x: touch.clientX, y: touch.clientY, t: Date.now() };
  }

  function onTouchEnd(event) {
    if (swipe === null) return;
    var start = swipe;
    swipe = null;
    if (event.touches && event.touches.length > 0) return;
    var ended = event.changedTouches && event.changedTouches[0];
    if (!ended) return;
    if (Date.now() - start.t > SWIPE_MAX_MS) return;
    if (hasTextSelection()) return;
    var dx = ended.clientX - start.x;
    var dy = ended.clientY - start.y;
    var width = window.innerWidth || document.documentElement.clientWidth || 0;
    if (width <= 0) return;
    var minDx = width * SWIPE_MIN_DX;
    if (Math.abs(dx) < minDx || Math.abs(dy) > Math.abs(dx) / 2) return;
    if (dx > 0) {
      // Open: start inside the 24~80dp left-edge zone; only on the plain session
      // page (no dialog/menu, no global panel, no right sidebar) to avoid
      // clashing with selection / horizontal scrolling inside panels.
      if (start.x < width * SWIPE_ZONE_START || start.x > width * SWIPE_ZONE_END) return;
      if (drawerOpen() || modals().length > 0) return;
      if (panelElement() !== null || rightbarPanel() !== null) return;
      openDrawerByGesture();
      return;
    }
    // Close: leftward swipe while the session drawer is open.
    if (drawerOpen()) {
      closeDrawerByGesture();
    }
  }

  function onTouchCancel() {
    swipe = null;
  }

  try {
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    window.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true });
  } catch (e) {}

  window.__dshGoBack = function () {
    if (closeTopLayer()) return true;
    if (drawerOpen()) {
      pressEscape(document.body);
      blurSoon();
      return true;
    }
    if (closeRightbar()) return true;
    if (panelElement() !== null) {
      if (clickPanelBack()) return true;
      if (closeScheduleDetail()) return true;
      return openSessionFromPanel();
    }
    return false;
  };

  var lastPosted = '';
  function syncState() {
    var state = { canBack: canBack(), open: drawerOpen() };
    var key = state.canBack + '|' + state.open;
    if (key === lastPosted) return;
    lastPosted = key;
    post({ type: 'DSH_NAV_STATE', canBack: state.canBack, open: state.open });
  }

  var scheduled = false;
  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(function () {
      scheduled = false;
      syncState();
    }, 30);
  }

  try {
    var observer = new MutationObserver(scheduleSync);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'role', 'data-global-panel', 'data-shortcut-modal', 'data-menu-popup', 'data-sidebar-right-open', 'hidden'],
    });
  } catch (e) {}

  window.addEventListener('load', scheduleSync);
  window.addEventListener('pageshow', scheduleSync);
  window.addEventListener('popstate', scheduleSync);
  window.addEventListener('resize', scheduleSync);
  scheduleSync();
})();`;
