'use strict';

/**
 * Page-side detector shared by the Android shell (injected before content load)
 * and the Electron desktop shell (injected from webview-preload.js).
 *
 * It wraps WebSocket before DSH opens its gateway socket and watches the
 * `sessionStatus/follow` reading records for `completedTurn` increases. DSH
 * acknowledges a completion only while the session is open in a visible,
 * focused view, so a completion that stays unread means the user is not on
 * that page: that is exactly when a notification is emitted.
 */
const RUN_NOTIFY_SCRIPT = `(function () {
  try {
    if (window.__dshPhoneRunNotifyInstalled) return;
    window.__dshPhoneRunNotifyInstalled = true;
    var NativeWebSocket = window.WebSocket;
    if (typeof NativeWebSocket !== 'function') return;
    var ACK_GRACE_MS = 2000;
    var states = Object.create(null);
    var timers = Object.create(null);
    var hidden = Object.create(null);

    function rememberHidden(value) {
      try {
        var stack = [value];
        var visited = 0;
        while (stack.length > 0 && visited < 2000) {
          visited += 1;
          var node = stack.pop();
          if (!node || typeof node !== 'object') continue;
          if (Array.isArray(node)) {
            for (var a = 0; a < node.length; a++) stack.push(node[a]);
            continue;
          }
          var origin = node.origin;
          if ((origin === 'subagent' || origin === 'side') && typeof node.sessionId === 'string') {
            hidden[node.sessionId] = true;
          }
          if ((origin === 'subagent' || origin === 'side') && typeof node.id === 'string') {
            hidden[node.id] = true;
          }
          var catalog = node.subagentCatalog;
          if (node.key === 'subagentCatalog' && Array.isArray(node.val)) catalog = node.val;
          if (Array.isArray(catalog)) {
            for (var c = 0; c < catalog.length; c++) {
              var entry = catalog[c];
              if (entry && typeof entry.id === 'string') hidden[entry.id] = true;
            }
          }
          for (var key in node) {
            if (key === 'subagentCatalog') continue;
            var child = node[key];
            if (child && typeof child === 'object') stack.push(child);
          }
        }
      } catch (error) {}
    }

    function inspectHidden(data) {
      if (typeof data !== 'string' || data.indexOf('subagentCatalog') < 0) return;
      try { rememberHidden(JSON.parse(data)); } catch (error) {}
    }

    function emit(payload) {
      var text = JSON.stringify(payload);
      try {
        if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
          window.ReactNativeWebView.postMessage(text);
          return;
        }
      } catch (error) {}
      try {
        var bridge = window.__DSH_PHONE_NOTIFY__;
        if (bridge && typeof bridge.postMessage === 'function') bridge.postMessage(text);
      } catch (error) {}
    }

    function viewing() {
      try {
        return document.visibilityState === 'visible' && document.hasFocus();
      } catch (error) {
        return false;
      }
    }

    function notify(sessionId, turn) {
      var state = states[sessionId];
      if (!state || state.completedTurn !== turn) return;
      if (hidden[sessionId]) return;
      if (state.notifiedTurn === turn) return;
      if (state.readTurn >= turn) return;
      state.notifiedTurn = turn;
      emit({
        type: 'DSH_RUN_COMPLETE',
        sessionId: sessionId,
        turn: turn,
        failed: state.failed === true,
      });
    }

    function schedule(sessionId, turn) {
      if (timers[sessionId]) {
        clearTimeout(timers[sessionId]);
        delete timers[sessionId];
      }
      if (!viewing()) {
        notify(sessionId, turn);
        return;
      }
      timers[sessionId] = setTimeout(function () {
        delete timers[sessionId];
        notify(sessionId, turn);
      }, ACK_GRACE_MS);
    }

    function accept(state, baseline) {
      if (!state || typeof state.sessionId !== 'string' || typeof state.completedTurn !== 'number') return;
      var previous = states[state.sessionId];
      var next = {
        completedTurn: state.completedTurn,
        readTurn: typeof state.readTurn === 'number' ? state.readTurn : 0,
        failed: state.failed === true,
        notifiedTurn: previous ? previous.notifiedTurn : undefined,
      };
      states[state.sessionId] = next;
      if (baseline || !previous) return;
      if (next.completedTurn > previous.completedTurn) schedule(state.sessionId, next.completedTurn);
    }

    function acceptBaseline(items) {
      if (!Array.isArray(items)) return;
      var seen = Object.create(null);
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item && typeof item.sessionId === 'string') seen[item.sessionId] = true;
      }
      for (var key in states) {
        if (!seen[key]) {
          delete states[key];
          if (timers[key]) {
            clearTimeout(timers[key]);
            delete timers[key];
          }
        }
      }
      for (var index = 0; index < items.length; index++) accept(items[index], true);
    }

    function inspect(data) {
      if (typeof data !== 'string' || data.indexOf('completedTurn') < 0) return;
      var message;
      try { message = JSON.parse(data); } catch (error) { return; }
      if (!message || message.type !== 'item') return;
      var value = message.value;
      if (!value || typeof value !== 'object') return;
      if (value.type === 'baseline') acceptBaseline(value.items);
      else if (value.type === 'changed') accept(value.state, false);
    }

    var tracked = new WeakMap();
    function attach(socket) {
      try {
        if (!socket || tracked.has(socket)) return;
        tracked.set(socket, true);
        socket.addEventListener('message', function (event) {
          try {
            inspect(event && event.data);
            inspectHidden(event && event.data);
          } catch (error) {}
        });
      } catch (error) {}
    }

    var nativeFetch = window.fetch;
    if (typeof nativeFetch === 'function') {
      try {
        window.fetch = function (input, init) {
          var pending = nativeFetch.apply(window, arguments);
          try {
            var url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
            if (url.indexOf('session/list') >= 0) {
              pending.then(function (response) {
                try {
                  response.clone().json().then(rememberHidden, function () {});
                } catch (error) {}
              }, function () {});
            }
          } catch (error) {}
          return pending;
        };
      } catch (error) {}
    }

    var Wrapped;
    try {
      Wrapped = new Proxy(NativeWebSocket, {
        construct: function (target, args) {
          var socket = Reflect.construct(target, args, target);
          attach(socket);
          return socket;
        },
      });
    } catch (error) {
      Wrapped = function (url, protocols) {
        var socket = protocols === undefined ? new NativeWebSocket(url) : new NativeWebSocket(url, protocols);
        attach(socket);
        return socket;
      };
      Wrapped.prototype = NativeWebSocket.prototype;
      var constants = ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'];
      for (var c = 0; c < constants.length; c++) {
        try { Wrapped[constants[c]] = NativeWebSocket[constants[c]]; } catch (error) {}
      }
    }
    window.WebSocket = Wrapped;
  } catch (error) {}
})();`;

/**
 * Validate one page message before showing a desktop notification.
 * @param {unknown} text
 * @returns {{ sessionId: string, failed: boolean, turn: number } | null}
 */
function parseRunNotifyMessage(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > 2048) return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || data.type !== 'DSH_RUN_COMPLETE') return null;
  if (typeof data.sessionId !== 'string' || data.sessionId.length === 0 || data.sessionId.length > 256) {
    return null;
  }
  const turn = typeof data.turn === 'number' && Number.isFinite(data.turn) ? data.turn : 0;
  return { sessionId: data.sessionId, failed: data.failed === true, turn };
}

module.exports = { RUN_NOTIFY_SCRIPT, parseRunNotifyMessage };
