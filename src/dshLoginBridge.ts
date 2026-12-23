import type { LoginSecret } from '@/src/storage';

/**
 * Build the JavaScript injected at document start into every DSH page.
 *
 * `window.__dshLoginConfig` updates the credential at runtime (used right
 * after the user saves/clears the password in Settings). The bridge only
 * auto-fills real login forms:
 *  - DSH's own token login page (`#token-form` / `#token`, `input[type=password]`)
 *  - generic login pages whose form action or URL looks like login/signin/auth
 * It never touches password fields in DSH settings or other forms.
 *
 * The credential stays inside the local WebView; nothing here sends it to any
 * network endpoint. Only this DSH login page's own form submission (handled by
 * the page itself) receives the token.
 */
export function loginBridgeScript(
  secret: LoginSecret | null,
  options?: { forceAttempt?: boolean },
): string {
  return `(function () {
  var initial = ${loginStateJson(secret, options?.forceAttempt === true)};
  window.__dshLoginState = initial;
  window.__dshLoginAttempted = false;
  if (window.__dshLoginBridgeInstalled) {
    if (window.__dshLoginConfig) window.__dshLoginConfig(initial);
    return;
  }
  window.__dshLoginBridgeInstalled = true;

  function isVisible(el) {
    if (!el || !el.getClientRects) return false;
    if (el.getClientRects().length === 0) return false;
    if (!el.ownerDocument || !el.ownerDocument.defaultView) return true;
    var style = el.ownerDocument.defaultView.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function setValue(el, value) {
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findPasswordInput() {
    var byId = document.getElementById('token');
    if (byId && byId.type === 'password' && isVisible(byId)) return byId;
    var inputs = document.querySelectorAll('input[type="password"]');
    for (var i = 0; i < inputs.length; i++) {
      if (isVisible(inputs[i])) return inputs[i];
    }
    return null;
  }

  function attemptKey(state) {
    var source = (state.username || '') + '|' + state.password;
    var hash = 5381;
    for (var i = 0; i < source.length; i++) hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
    var origin = '';
    try { origin = String(window.location.origin || ''); } catch (e) {}
    return 'dsh-phone-login-attempted:' + origin + ':' + (hash >>> 0) + ':' + source.length;
  }

  function hasAttempted(state) {
    try { return window.sessionStorage.getItem(attemptKey(state)) === '1'; } catch (e) { return false; }
  }

  function markAttempted(state) {
    try { window.sessionStorage.setItem(attemptKey(state), '1'); } catch (e) {}
  }

  function clearAttempt(state) {
    if (!state || !state.password) return;
    try { window.sessionStorage.removeItem(attemptKey(state)); } catch (e) {}
  }

  function isMainApp() {
    return !findPasswordInput() && !!document.querySelector('[data-sidebar-toggle], [data-sidebar-opener], [data-conversation-content]');
  }

  function clearAttemptIfMain() {
    if (!isMainApp()) return;
    var st = window.__dshLoginState;
    if (st && st.password) clearAttempt(st);
  }

  function post(payload) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function isLoginPage() {
    return !!document.getElementById('token-form') || !!findPasswordInput() || !!document.getElementById('qr-notice');
  }

  function loginErrorText() {
    if (!isLoginPage()) return '';
    var errorEl = document.getElementById('token-error');
    var text = errorEl ? String(errorEl.textContent || '').trim() : '';
    if (text) return text;
    var notice = document.getElementById('qr-notice');
    if (notice && notice.getAttribute('data-state') === 'error') {
      var status = document.getElementById('status');
      var statusText = status ? String(status.textContent || '').trim() : '';
      if (statusText) return statusText;
    }
    return '';
  }

  var loginSuccessPosted = false;
  var lastLoginError = '';

  function reportLoginState() {
    if (isMainApp()) {
      clearAttemptIfMain();
      lastLoginError = '';
      if (!loginSuccessPosted) {
        loginSuccessPosted = true;
        post({ type: 'DSH_LOGIN_SUCCESS' });
      }
      return;
    }
    var text = loginErrorText();
    if (!text) {
      lastLoginError = '';
      return;
    }
    if (text === lastLoginError) return;
    lastLoginError = text;
    var reason = /(无效|过期|错误|invalid|expired)/i.test(text) ? 'invalid' : 'failed';
    var token = '';
    try {
      var input = findPasswordInput();
      if (input && typeof input.value === 'string') token = input.value;
    } catch (e) {}
    post({ type: 'DSH_LOGIN_FAILED', reason: reason, message: text, token: token });
  }

  function isLoginContext(input, form) {
    if (document.getElementById('token-form') && form && form.id === 'token-form') return true;
    if (input.id === 'token') return true;
    var action = form ? (form.getAttribute('action') || '') : '';
    var href = '';
    try { href = String(window.location.href || ''); } catch (e) {}
    var pattern = /(login|signin|sign-in|sign_in|auth)/i;
    return pattern.test(action) || pattern.test(href.split('#')[0].split('?')[0]);
  }

  function findUsernameInput(form, passwordInput) {
    if (!form) return null;
    var candidates = form.querySelectorAll('input');
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!isVisible(el) || el.disabled) continue;
      var type = (el.type || 'text').toLowerCase();
      if (type !== 'text' && type !== 'email' && type !== 'tel' && type !== 'url') continue;
      if (passwordInput.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) return el;
    }
    return null;
  }

  window.__dshLoginTry = function (force) {
    var state = window.__dshLoginState;
    if (!state || state.auto !== true || !state.password) return false;
    if (force) window.__dshLoginAttempted = false;
    if (window.__dshLoginAttempted) return false;
    if (state.force !== true && hasAttempted(state)) {
      window.__dshLoginFailed = true;
      return false;
    }
    var input = findPasswordInput();
    if (!input || !isVisible(input)) return false;
    var form = input.form || (input.closest ? input.closest('form') : null);
    if (!isLoginContext(input, form)) return false;
    window.__dshLoginAttempted = true;
    try {
      if (form && state.username) {
        var userInput = findUsernameInput(form, input);
        if (userInput && !userInput.value) setValue(userInput, state.username);
        else if (userInput && userInput.value !== state.username) {
          /* keep whatever the user typed if it is already filled */
        }
      }
      setValue(input, state.password);
      if (!form) return true;
      markAttempted(state);
      var submitBtn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
      if (typeof form.requestSubmit === 'function') {
        if (submitBtn && !submitBtn.disabled) form.requestSubmit(submitBtn);
        else form.requestSubmit();
      } else if (submitBtn && !submitBtn.disabled) {
        submitBtn.click();
      } else {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
      return true;
    } catch (e) {
      return false;
    }
  };

  window.__dshLoginConfig = function (next) {
    var previous = window.__dshLoginState;
    window.__dshLoginState = next && next.auto === true && next.password ? next : null;
    if (previous && previous.password) clearAttempt(previous);
    if (window.__dshLoginState) clearAttempt(window.__dshLoginState);
    window.__dshLoginAttempted = false;
    window.__dshLoginFailed = false;
    schedule();
  };

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(function () {
      scheduled = false;
      clearAttemptIfMain();
      window.__dshLoginTry(false);
      reportLoginState();
    }, 120);
  }

  function isPasswordNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches && node.matches('input[type="password"], #token, #token-form')) return true;
    if (node.querySelector && node.querySelector('input[type="password"], #token, #token-form')) return true;
    return false;
  }

  function boot() {
    clearAttemptIfMain();
    window.__dshLoginTry(false);
    reportLoginState();
    try {
      var observer = new MutationObserver(function (mutations) {
        reportLoginState();
        if (window.__dshLoginAttempted) return;
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            if (isPasswordNode(added[j])) { schedule(); return; }
          }
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
    window.setTimeout(function () {
      clearAttemptIfMain();
      window.__dshLoginTry(false);
      reportLoginState();
    }, 600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();`;
}

/** Escape JSON for safe embedding into an injected JavaScript expression. */
function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function loginStateJson(secret: LoginSecret | null, forceAttempt = false): string {
  if (!secret || !secret.password) return 'null';
  return safeJson({
    password: secret.password,
    username: secret.username || '',
    auto: true,
    force: forceAttempt,
  });
}

/** Runtime configuration call for `injectJavaScript`. */
export function loginConfigJs(secret: LoginSecret | null): string {
  return `window.__dshLoginConfig && window.__dshLoginConfig(${loginStateJson(secret)}); true;`;
}
