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
 *       c. otherwise → close the panel directly through the layout store
 *          (selectPanel(null)), returning to the current conversation
 *  4. no DSH layer → report canBack=false so the app falls back to webview
 *     history / double-back exit.
 *
 * After closing a layer the bridge blurs focus restored to the trigger button,
 * which suppresses the tooltip bubble (e.g. "打开侧边栏") that appears on focus.
 *
 * Touch gesture (velocity based, home page only):
 *  - rightward swipe anywhere on the session home page opens the session
 *    drawer (simulates clicking the sidebar opener);
 *  - leftward swipe anywhere on the session home page opens the session's
 *    right sidebar (simulates clicking the right sidebar expand control);
 *
 * Refresh support:
 *  - window.__dshPhoneRefresh() stores a snapshot of the visible DSH page
 *    (global panel, plugin bundle/row detail, scheduled task detail, settings
 *    dialog) into sessionStorage and reloads; after the reload the bridge
 *    replays the snapshot layer by layer.
 *  - On a cold app launch the bridge clicks "new session" once per launch
 *    token (window.__DSH_PHONE_LAUNCH_TOKEN from the app), after the DSH shell
 *    has mounted; reloads in the same launch do not repeat it.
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
        // Keep focus inside non-drawer modal layers (settings dialog, menus),
        // but blur triggers whose focus is left behind while the drawer (or
        // nothing) is open: the drawer toggle has a focus Tooltip ("收起侧边栏").
        var list = modals();
        for (var m = 0; m < list.length; m++) {
          var modal = list[m];
          if (modal.getAttribute('data-shortcut-modal') === 'sidebar') continue;
          if (modal.contains(ae)) return;
        }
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

  function drawerMode() {
    return document.querySelector('[data-sidebar-drawer]') !== null;
  }

  function clickDrawerOpenButton() {
    // Prefer the visible drawer opener; in wide mode the toggle would collapse
    // the already-visible column instead of opening anything, so only use the
    // inner toggle when the frame is actually in drawer mode.
    var opener = document.querySelector('[data-sidebar-opener]');
    if (opener && isVisible(opener) && !opener.disabled) {
      opener.click();
      return true;
    }
    if (drawerMode()) {
      var toggle = document.querySelector('[data-sidebar-toggle]');
      if (toggle && !toggle.disabled) {
        toggle.click();
        return true;
      }
    }
    return false;
  }

  function clickRightbarOpenButton() {
    var nodes = document.querySelectorAll('[data-sidebar-right-expand]');
    for (var i = 0; i < nodes.length; i++) {
      var button = nodes[i];
      if (!button || !isVisible(button) || button.disabled) continue;
      if (typeof button.click !== 'function') continue;
      button.click();
      return true;
    }
    return false;
  }

  function closeDrawer() {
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

  function layoutActions(node) {
    if (!node) return null;
    var keys = [];
    try { keys = Object.keys(node); } catch (e) { return null; }
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactFiber$') !== 0) continue;
      var fiber = node[keys[i]];
      var depth = 0;
      while (fiber && depth < 60) {
        var props = fiber.memoizedProps || fiber.pendingProps;
        if (props && props.actions && typeof props.actions.selectPanel === 'function') return props.actions;
        fiber = fiber.return;
        depth++;
      }
    }
    return null;
  }

  function closePanelToSession() {
    var panel = panelElement();
    if (!panel) return false;
    var actions = layoutActions(panel);
    if (!actions) return false;
    try {
      actions.selectPanel(null);
      blurSoon();
      return true;
    } catch (e) {
      return false;
    }
  }

  function closeDrawerByAction() {
    var frame = document.querySelector('[data-sidebar-drawer]');
    if (!frame) return false;
    var actions = layoutActions(frame);
    if (!actions || typeof actions.toggleSidebar !== 'function') return false;
    try {
      actions.toggleSidebar();
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- swipe gestures (home page only) -----------------------------------------
  // Thresholds are fractions of the viewport width so mobile (≈390dp) and
  // desktop-mode (1024 CSS px, scaled) viewports agree.
  var SWIPE_MIN_DX_RATIO = 0.18;
  var SWIPE_MIN_DOMINANCE = 1.8;
  var SWIPE_FAST_MS = 350;
  var SWIPE_MAX_MS = 600;
  var SWIPE_MIN_VELOCITY = 0.5;
  var swipe = null;

  function editableTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') return true;
    return target.isContentEditable === true;
  }

  function horizontalScroller(target) {
    var node = target;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.nodeType === 1 && node.scrollWidth > node.clientWidth + 4) {
        try {
          var style = window.getComputedStyle(node);
          if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
        } catch (e) {}
      }
      node = node.parentNode;
    }
    return false;
  }

  function hasTextSelection() {
    try {
      var sel = window.getSelection && window.getSelection();
      return sel !== null && sel !== undefined && !sel.isCollapsed && String(sel).length > 0;
    } catch (e) {
      return false;
    }
  }

  function isHomeSurface() {
    if (!drawerMode()) return false;
    if (modals().length > 0) return false;
    if (panelElement() !== null) return false;
    if (rightbarPanel() !== null) return false;
    return true;
  }

  function isHomePage() {
    if (drawerOpen()) return false;
    return isHomeSurface();
  }

  function onTouchStart(event) {
    swipe = null;
    if (!event.touches || event.touches.length !== 1) return;
    // Gestures are ignored while a drawer is open on a non-home surface.
    if (drawerOpen() && !isHomeSurface()) return;
    var target = event.target;
    if (editableTarget(target) || horizontalScroller(target)) return;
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
    var dt = Date.now() - start.t;
    if (dt > SWIPE_MAX_MS) return;
    if (hasTextSelection()) return;
    var dx = ended.clientX - start.x;
    var dy = ended.clientY - start.y;
    var width = window.innerWidth || document.documentElement.clientWidth || 0;
    if (width <= 0) return;
    var minDx = width * SWIPE_MIN_DX_RATIO;
    if (Math.abs(dx) < minDx) return;
    if (Math.abs(dx) < Math.abs(dy) * SWIPE_MIN_DOMINANCE) return;
    var velocity = Math.abs(dx) / Math.max(dt, 1);
    if (dt > SWIPE_FAST_MS && velocity < SWIPE_MIN_VELOCITY) return;
    if (dx > 0) {
      // Open: only on the session home page; any start position is allowed.
      if (!isHomePage()) return;
      if (clickDrawerOpenButton()) blurSoon();
      return;
    }
    // Leftward swipe opens the session's right sidebar on the home page.
    if (dx < 0) {
      if (!isHomePage()) return;
      if (clickRightbarOpenButton()) blurSoon();
      return;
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

  var REFRESH_SNAPSHOT_KEY = 'dsh-phone-refresh-snapshot';
  var AUTO_SESSION_DONE_KEY = 'dsh-phone-auto-new-session';
  var NEW_SESSION_LABELS = ['新建会话', 'New session', '新規セッション', 'Nueva sesión', 'Nouvelle séance', 'Neue Sitzung', 'Новая сессия', 'Nova sessão'];
  var SETTINGS_LABELS = ['设置', 'Settings', '設定', 'Ajustes', 'Configuración', 'Paramètres', 'Einstellungen', 'Настройки', 'Configurações'];

  function readStore(key) {
    try { return window.sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStore(key, value) {
    try { window.sessionStorage.setItem(key, value); } catch (e) {}
  }
  function removeStore(key) {
    try { window.sessionStorage.removeItem(key); } catch (e) {}
  }
  function readLocal(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeLocal(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) {}
  }

  function labelOf(el) {
    return el ? (el.getAttribute('aria-label') || '') : '';
  }
  function titleOf(root) {
    var h = root ? root.querySelector('h3') : null;
    if (!h) return '';
    return (h.textContent || '').trim();
  }
  function findNewSessionButton() {
    for (var i = 0; i < NEW_SESSION_LABELS.length; i++) {
      var el = document.querySelector('button[aria-label="' + NEW_SESSION_LABELS[i] + '"]');
      if (el) return el;
    }
    return null;
  }
  function activePanelRow() {
    var rows = document.querySelectorAll('nav button[aria-current="page"][aria-label]');
    for (var i = 0; i < rows.length; i++) {
      if (labelOf(rows[i])) return rows[i];
    }
    return null;
  }
  function findPanelRowByLabel(label) {
    var rows = document.querySelectorAll('nav button[aria-label]');
    for (var i = 0; i < rows.length; i++) {
      if (labelOf(rows[i]) === label) return rows[i];
    }
    return null;
  }
  function findButtonByLabel(label) {
    var buttons = document.querySelectorAll('button[aria-label]');
    for (var i = 0; i < buttons.length; i++) {
      if (labelOf(buttons[i]) === label) return buttons[i];
    }
    return null;
  }
  function findSettingsTrigger(savedLabel) {
    var buttons = document.querySelectorAll('button[aria-haspopup="dialog"][aria-label]');
    var saved = null;
    for (var i = 0; i < buttons.length; i++) {
      var label = labelOf(buttons[i]);
      for (var j = 0; j < SETTINGS_LABELS.length; j++) {
        if (label === SETTINGS_LABELS[j]) return buttons[i];
      }
      if (savedLabel && label === savedLabel) saved = buttons[i];
    }
    return saved;
  }
  var ACCOUNT_MENU_LABELS = ['账号菜单', 'Account menu', 'アカウントメニュー', 'Menú de cuenta', 'Menu du compte', 'Kontomenü', 'Меню аккаунта', 'Menu da conta'];
  function findAccountMenuTrigger(savedLabel) {
    var buttons = document.querySelectorAll('button[aria-haspopup="menu"][aria-label]');
    var saved = null;
    for (var i = 0; i < buttons.length; i++) {
      var label = labelOf(buttons[i]);
      for (var j = 0; j < ACCOUNT_MENU_LABELS.length; j++) {
        if (label === ACCOUNT_MENU_LABELS[j]) return buttons[i];
      }
      if (savedLabel && label === savedLabel) saved = buttons[i];
    }
    return saved;
  }
  function findSettingsMenuItem() {
    var items = document.querySelectorAll('[role="menuitem"]');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item.getAttribute('aria-disabled') === 'true') continue;
      var spans = item.querySelectorAll('span');
      for (var s = 0; s < spans.length; s++) {
        var text = (spans[s].textContent || '').trim();
        for (var j = 0; j < SETTINGS_LABELS.length; j++) {
          if (text === SETTINGS_LABELS[j]) return item;
        }
      }
    }
    return null;
  }
  function findCardByPkg(pkg) {
    var cards = document.querySelectorAll('[data-plugin-package]');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute('data-plugin-package') === pkg) return cards[i];
    }
    return null;
  }
  function visiblePluginDetail() {
    var rowDetail = document.querySelector('[data-plugin-row-detail]');
    if (rowDetail && isVisible(rowDetail)) return { kind: 'row', el: rowDetail };
    var bundle = document.querySelector('[data-plugin-detail]');
    if (bundle && isVisible(bundle)) return { kind: 'bundle', el: bundle };
    return null;
  }

  function captureRefreshSnapshot() {
    var snapshot = {
      ts: Date.now(),
      nonConversation: false,
      conversationSession: null,
      panelLabel: null,
      settingsOpen: false,
      settingsLabel: null,
      pluginPkg: null,
      pluginRowTitle: null,
      scheduleTask: null,
    };
    try {
      var panelRow = activePanelRow();
      if (panelRow) snapshot.panelLabel = labelOf(panelRow);
      var settingsModal = document.querySelector('[data-shortcut-modal="settings"]');
      if (settingsModal && isVisible(settingsModal)) {
        snapshot.settingsOpen = true;
        var trigger = document.querySelector('button[aria-haspopup="dialog"][aria-expanded="true"]');
        if (trigger) snapshot.settingsLabel = labelOf(trigger);
        if (!snapshot.settingsLabel) {
          var knownTrigger = findSettingsTrigger(null);
          if (knownTrigger) snapshot.settingsLabel = labelOf(knownTrigger);
        }
        if (!snapshot.settingsLabel) {
          var accountTrigger = findAccountMenuTrigger(null);
          if (accountTrigger) snapshot.settingsLabel = labelOf(accountTrigger);
        }
      }
      var conversation = document.querySelector('[data-conversation-content]');
      if (conversation) {
        var convSession = conversation.getAttribute('data-conversation-session') || '';
        var convPhase = conversation.getAttribute('data-content-phase') || '';
        if (convSession && convPhase === 'active') snapshot.conversationSession = convSession;
      }
      var plugin = visiblePluginDetail();
      if (plugin) {
        if (plugin.kind === 'row') {
          var key = plugin.el.getAttribute('data-plugin-row-detail') || '';
          var hash = key.indexOf('#');
          snapshot.pluginPkg = (hash > 0 ? key.slice(0, hash) : key) || null;
          snapshot.pluginRowTitle = titleOf(plugin.el) || null;
        } else {
          snapshot.pluginPkg = plugin.el.getAttribute('data-plugin-detail') || null;
        }
      }
      var manager = document.querySelector('[data-testid="task-manager-page"]');
      if (manager && isVisible(manager)) {
        var aside = manager.querySelector('aside');
        if (aside && isVisible(aside)) {
          var expanded = manager.querySelector('button[aria-expanded="true"][aria-label]');
          if (expanded) snapshot.scheduleTask = labelOf(expanded);
        }
      }
    } catch (e) {}
    snapshot.nonConversation = !!(snapshot.panelLabel || snapshot.settingsOpen || snapshot.pluginPkg || snapshot.scheduleTask);
    return snapshot;
  }

  window.__dshPhoneRefresh = function () {
    try {
      writeStore(REFRESH_SNAPSHOT_KEY, JSON.stringify(captureRefreshSnapshot()));
    } catch (e) {}
    window.location.reload();
  };

  var restoreRevealPosted = false;
  var restoreRevealScheduled = false;
  var autoSessionPending = false;
  var autoSessionSettled = false;

  function postRestoreDone() {
    if (restoreRevealPosted) return;
    restoreRevealPosted = true;
    post({ type: 'DSH_RESTORE_DONE' });
  }

  function restoreShellVisible() {
    try {
      if (document.getElementById('token-form') || document.getElementById('token')) return true;
      return !!(
        document.querySelector('[data-sidebar-drawer]') ||
        document.querySelector('[data-sidebar-toggle]') ||
        document.querySelector('[data-sidebar-opener]')
      );
    } catch (e) {
      return false;
    }
  }

  function finishRestoreMask() {
    try {
      var root = document.documentElement;
      if (root) root.classList.remove('dsh-phone-restoring');
      var style = document.getElementById('dsh-phone-restoring-style');
      if (style && style.parentNode) style.parentNode.removeChild(style);
    } catch (e) {}
    if (restoreRevealPosted || restoreRevealScheduled) return;
    restoreRevealScheduled = true;
    var startedAt = Date.now();
    function reveal() {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          postRestoreDone();
        });
      });
    }
    function check() {
      var loginPage = false;
      try {
        loginPage = !!(document.getElementById('token-form') || document.getElementById('token'));
      } catch (e) {}
      if (restoreShellVisible()) {
        if (loginPage || !autoSessionPending || autoSessionSettled || Date.now() - startedAt > 3000) {
          reveal();
          return;
        }
      } else if (Date.now() - startedAt > 3000) {
        reveal();
        return;
      }
      window.setTimeout(check, 50);
    }
    check();
  }

  function applyRestoreMask() {
    try {
      var root = document.documentElement;
      if (root) root.classList.add('dsh-phone-restoring');
      if (document.head && !document.getElementById('dsh-phone-restoring-style')) {
        var style = document.createElement('style');
        style.id = 'dsh-phone-restoring-style';
        style.textContent = 'html.dsh-phone-restoring body{visibility:hidden !important;}';
        document.head.appendChild(style);
      }
    } catch (e) {}
  }

  window.__dshPhoneForceReveal = function () {
    window.__dshPhoneRestoreCancelled = true;
    try { removeStore(REFRESH_SNAPSHOT_KEY); } catch (e) {}
    finishRestoreMask();
    postRestoreDone();
  };

  function restoreRefreshSnapshot() {
    var raw = readStore(REFRESH_SNAPSHOT_KEY);
    if (!raw) { finishRestoreMask(); return; }
    var snapshot = null;
    try { snapshot = JSON.parse(raw); } catch (e) { removeStore(REFRESH_SNAPSHOT_KEY); finishRestoreMask(); return; }
    if (!snapshot || !snapshot.ts || Date.now() - snapshot.ts > 60000) {
      removeStore(REFRESH_SNAPSHOT_KEY);
      finishRestoreMask();
      return;
    }
    window.__dshPhoneRestoreCancelled = false;
    if (snapshot.nonConversation || snapshot.conversationSession) applyRestoreMask();
    var deadline = Date.now() + 8000;
    var lastPanelClick = 0;
    var lastCardClick = 0;
    var lastRowClick = 0;
    var lastScheduleClick = 0;
    var settingsPhase = 0;
    var settingsPhaseAt = 0;
    var settingsFailed = false;
    var settingsDrawerOpened = false;
    var settingsDrawerAt = 0;
    var settingsVisibleAt = 0;
    var settingsDrawerClosing = false;
    var settingsDrawerCloseAt = 0;
    var stopped = false;
    var attemptTimer = 0;
    var observer = null;
    var lastAttempt = 0;

    function retriable(last) {
      return last === 0 || Date.now() - last > 2000;
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      if (attemptTimer) window.clearTimeout(attemptTimer);
      if (observer) { try { observer.disconnect(); } catch (e) {} }
      removeStore(REFRESH_SNAPSHOT_KEY);
      finishRestoreMask();
    }
    function scheduleAttempt(minDelay) {
      if (stopped || attemptTimer) return;
      var wait = Math.max(minDelay || 0, 50 - (Date.now() - lastAttempt));
      attemptTimer = window.setTimeout(function () {
        attemptTimer = 0;
        attempt();
      }, wait);
    }
    function attempt() {
      if (stopped) return;
      if (window.__dshPhoneRestoreCancelled) { stop(); return; }
      lastAttempt = Date.now();
      if (Date.now() > deadline) { stop(); return; }
      // A login page has replaced the DSH shell (expired session): do not hide
      // the login form waiting for the restore target; reveal it immediately.
      try {
        if (document.getElementById('token-form') || document.getElementById('token')) { stop(); return; }
      } catch (e) {}
      var pending = false;
      try {
        if (snapshot.conversationSession) {
          var conv = document.querySelector('[data-conversation-content]');
          var convSession = conv ? (conv.getAttribute('data-conversation-session') || '') : '';
          var convPhase = conv ? (conv.getAttribute('data-content-phase') || '') : '';
          if (!(conv && convSession === snapshot.conversationSession && convPhase === 'active')) pending = true;
        }
        if (snapshot.panelLabel) {
          var currentRow = activePanelRow();
          if (!currentRow || labelOf(currentRow) !== snapshot.panelLabel) {
            if (retriable(lastPanelClick)) {
              var targetRow = findPanelRowByLabel(snapshot.panelLabel);
              if (targetRow) { targetRow.click(); lastPanelClick = Date.now(); }
            }
            pending = true;
          }
        }
        if (snapshot.pluginPkg) {
          var pluginPanel = document.querySelector('[data-plugin-panel]');
          if (pluginPanel && isVisible(pluginPanel)) {
            var detail = visiblePluginDetail();
            var bundleVisible = detail !== null && detail.kind === 'bundle'
              && detail.el.getAttribute('data-plugin-detail') === snapshot.pluginPkg;
            var rowVisible = detail !== null && detail.kind === 'row';
            var wantRow = !!snapshot.pluginRowTitle;
            var satisfied = rowVisible || (bundleVisible && !wantRow);
            if (!satisfied) {
              if (!bundleVisible && !rowVisible) {
                if (retriable(lastCardClick)) {
                  var card = findCardByPkg(snapshot.pluginPkg);
                  if (card) {
                    var cardButton = card.querySelector('button');
                    if (cardButton) { cardButton.click(); lastCardClick = Date.now(); }
                  }
                }
              } else if (bundleVisible && wantRow) {
                if (retriable(lastRowClick)) {
                  var rows = detail.el.querySelectorAll('[data-plugin-row]');
                  for (var i = 0; i < rows.length; i++) {
                    if ((rows[i].textContent || '').indexOf(snapshot.pluginRowTitle) === -1) continue;
                    var buttons = rows[i].querySelectorAll('button');
                    for (var j = 0; j < buttons.length; j++) {
                      if (labelOf(buttons[j]).indexOf(snapshot.pluginRowTitle) !== -1) {
                        buttons[j].click();
                        lastRowClick = Date.now();
                        break;
                      }
                    }
                    if (lastRowClick !== 0) break;
                  }
                }
              }
              pending = true;
            }
          } else {
            pending = true;
          }
        }
        if (snapshot.scheduleTask) {
          var manager = document.querySelector('[data-testid="task-manager-page"]');
          if (manager && isVisible(manager)) {
            var aside = manager.querySelector('aside');
            if (!(aside && isVisible(aside))) {
              if (retriable(lastScheduleClick)) {
                var rowButtons = manager.querySelectorAll('button[aria-label]');
                for (var k = 0; k < rowButtons.length; k++) {
                  if (labelOf(rowButtons[k]) === snapshot.scheduleTask) {
                    rowButtons[k].click();
                    lastScheduleClick = Date.now();
                    break;
                  }
                }
              }
              pending = true;
            }
          } else {
            pending = true;
          }
        }
        if (snapshot.settingsOpen) {
          var settingsModal = document.querySelector('[data-shortcut-modal="settings"]');
          if (settingsModal && isVisible(settingsModal)) {
            if (settingsVisibleAt === 0) settingsVisibleAt = Date.now();
            if (settingsDrawerOpened || drawerOpen()) {
              // Keep the page hidden until the drawer used for the restore
              // has actually closed in React: revealing right after mask
              // click shows the sidebar for a frame before the dialog.
              settingsDrawerClosing = true;
              if (settingsDrawerCloseAt === 0 || Date.now() - settingsDrawerCloseAt > 250) {
                settingsDrawerCloseAt = Date.now();
                if (!closeDrawerByAction()) {
                  var drawerMask = document.querySelector('[data-sidebar-mask]');
                  if (drawerMask && typeof drawerMask.click === 'function') drawerMask.click();
                  else pressEscape(document.body);
                }
                blurSoon();
              }
              pending = true;
            } else if (settingsDrawerClosing || Date.now() - settingsVisibleAt < 260) {
              // Let the drawer-close render and the modal enter fade finish,
              // so the first visible frame is the finished settings page.
              settingsDrawerClosing = false;
              pending = true;
            } else {
              settingsPhase = 0;
            }
          } else if (!settingsFailed) {
            settingsVisibleAt = 0;
            settingsDrawerClosing = false;
            settingsDrawerCloseAt = 0;
            var settingsWaited = settingsPhaseAt === 0 ? 0 : Date.now() - settingsPhaseAt;
            if (settingsPhase === 1) {
              var settingsItem = findSettingsMenuItem();
              if (settingsItem) {
                settingsItem.click();
                settingsPhase = 2;
                settingsPhaseAt = Date.now();
                blurSoon();
                pending = true;
              } else if (settingsWaited > 900) {
                if (!drawerOpen() && !settingsDrawerOpened) {
                  if (clickDrawerOpenButton()) {
                    settingsDrawerOpened = true;
                    settingsDrawerAt = Date.now();
                    settingsPhase = 0;
                    settingsPhaseAt = 0;
                    blurSoon();
                    pending = true;
                  } else {
                    settingsFailed = true;
                  }
                } else {
                  settingsFailed = true;
                }
              } else {
                pending = true;
              }
            } else if (settingsPhase === 2 || settingsPhase === 3) {
              if (settingsWaited > 1000) settingsFailed = true;
              else pending = true;
            } else {
              var menuItem = findSettingsMenuItem();
              if (menuItem) {
                menuItem.click();
                settingsPhase = 2;
                settingsPhaseAt = Date.now();
                blurSoon();
                pending = true;
              } else {
                var trigger = findSettingsTrigger(snapshot.settingsLabel);
                if (trigger && isVisible(trigger)) {
                  trigger.click();
                  settingsPhase = 3;
                  settingsPhaseAt = Date.now();
                  blurSoon();
                  pending = true;
                } else {
                  var accountTrigger = findAccountMenuTrigger(snapshot.settingsLabel);
                  if (accountTrigger) {
                    accountTrigger.click();
                    settingsPhase = 1;
                    settingsPhaseAt = Date.now();
                    blurSoon();
                    pending = true;
                  } else if (!drawerOpen() && !settingsDrawerOpened) {
                    if (clickDrawerOpenButton()) {
                      settingsDrawerOpened = true;
                      settingsDrawerAt = Date.now();
                      blurSoon();
                    } else {
                      settingsFailed = true;
                    }
                    pending = true;
                  } else if (settingsDrawerAt !== 0 && Date.now() - settingsDrawerAt > 800) {
                    settingsFailed = true;
                  } else {
                    pending = true;
                  }
                }
              }
            }
          }
        }
      } catch (e) {}
      if (!pending) stop();
      else scheduleAttempt(200);
    }
    try {
      observer = new MutationObserver(function () { scheduleAttempt(0); });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    attempt();
  }

  function scheduleAutoNewSession() {
    var token = window.__DSH_PHONE_LAUNCH_TOKEN;
    if (!token) return;
    if (readLocal(AUTO_SESSION_DONE_KEY) === token) return;
    autoSessionPending = true;
    function settle() {
      autoSessionPending = false;
      autoSessionSettled = true;
    }
    var deadline = Date.now() + 25000;
    var timer = window.setInterval(function () {
      if (Date.now() > deadline) { window.clearInterval(timer); settle(); return; }
      var button = findNewSessionButton();
      if (!button) return;
      window.clearInterval(timer);
      var beforeConv = null;
      try { beforeConv = document.querySelector('[data-conversation-content]'); } catch (e) {}
      var beforeSession = beforeConv ? (beforeConv.getAttribute('data-conversation-session') || '') : '';
      var beforePhase = beforeConv ? (beforeConv.getAttribute('data-content-phase') || '') : '';
      try {
        button.click();
        writeLocal(AUTO_SESSION_DONE_KEY, token);
      } catch (e) {}
      // Wait for the new-session screen to actually render before letting the
      // app remove its loading overlay. Otherwise the previous/initial page is
      // briefly shown and then jumps to the new session (perceived as a flash).
      var clickedAt = Date.now();
      function checkSettled() {
        var conv = null;
        try { conv = document.querySelector('[data-conversation-content]'); } catch (e) {}
        var session = conv ? (conv.getAttribute('data-conversation-session') || '') : '';
        var phase = conv ? (conv.getAttribute('data-content-phase') || '') : '';
        var changed = !conv || session !== beforeSession || phase !== beforePhase;
        var readyNew = changed && phase !== 'settling';
        if (readyNew || Date.now() - clickedAt > 500) {
          window.requestAnimationFrame(function () {
            window.requestAnimationFrame(settle);
          });
          return;
        }
        window.setTimeout(checkSettled, 50);
      }
      window.setTimeout(checkSettled, 50);
    }, 350);
  }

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
      if (closePanelToSession()) return true;
    }
    return false;
  };

  var lastPosted = '';
  function syncState() {
    var open = drawerOpen();
    var state = { canBack: canBack(), open: open };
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
  // Mark auto new-session as pending BEFORE the restore pass can reveal the
  // page: otherwise, when the DSH shell is already mounted at this point,
  // finishRestoreMask() sees pending=false and reveals immediately, showing
  // the initial/previous page before the new-session click (~350ms later).
  try { scheduleAutoNewSession(); } catch (e) {}
  try { restoreRefreshSnapshot(); } catch (e) {}
})();`;

/**
 * Injected at document start (before DSH renders). When the previous page was
 * a non-conversation page (global panel, plugin detail, schedule detail or
 * settings dialog) and the app is doing a refresh restore, hide the page body
 * until NAV_BRIDGE_SCRIPT restores the snapshot, so the default conversation
 * / new-session screen never flashes. WebView background (App theme color)
 * shows through in the meantime.
 */
export const REFRESH_PRELOAD_SCRIPT = `(function () {
  try {
    var raw = null;
    try { raw = window.sessionStorage.getItem('dsh-phone-refresh-snapshot'); } catch (e) { return; }
    if (!raw) return;
    var snapshot = null;
    try { snapshot = JSON.parse(raw); } catch (e) { return; }
    if (!snapshot || !snapshot.ts || Date.now() - snapshot.ts > 60000) return;
    if (!snapshot.nonConversation && !snapshot.conversationSession) return;
    var STYLE_ID = 'dsh-phone-restoring-style';
    var STYLE_TEXT = 'html.dsh-phone-restoring body{visibility:hidden !important;}';
    var root = null;
    function applyMask() {
      if (!root && document.documentElement) {
        root = document.documentElement;
        root.classList.add('dsh-phone-restoring');
      }
      if (document.head && !document.getElementById(STYLE_ID)) {
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = STYLE_TEXT;
        document.head.appendChild(style);
      }
      return !!(root && document.getElementById(STYLE_ID));
    }
    if (!applyMask()) {
      var timer = window.setInterval(function () {
        if (applyMask()) window.clearInterval(timer);
      }, 5);
      window.setTimeout(function () { window.clearInterval(timer); }, 5000);
    }
  } catch (e) {}
})();`;
