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
export function loginBridgeScript(secret: LoginSecret | null): string {
  return `(function () {
  var initial = ${loginStateJson(secret)};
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
    window.__dshLoginState = next && next.auto === true && next.password ? next : null;
    window.__dshLoginAttempted = false;
    schedule();
  };

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(function () {
      scheduled = false;
      window.__dshLoginTry(false);
    }, 120);
  }

  function isPasswordNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches && node.matches('input[type="password"], #token, #token-form')) return true;
    if (node.querySelector && node.querySelector('input[type="password"], #token, #token-form')) return true;
    return false;
  }

  function boot() {
    window.__dshLoginTry(false);
    try {
      var observer = new MutationObserver(function (mutations) {
        if (window.__dshLoginAttempted) return;
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            if (isPasswordNode(added[j])) { schedule(); return; }
          }
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    window.setTimeout(function () { window.__dshLoginTry(false); }, 600);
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

export function loginStateJson(secret: LoginSecret | null): string {
  if (!secret || !secret.password) return 'null';
  return safeJson({ password: secret.password, username: secret.username || '', auto: true });
}

/** Runtime configuration call for `injectJavaScript`. */
export function loginConfigJs(secret: LoginSecret | null): string {
  return `window.__dshLoginConfig && window.__dshLoginConfig(${loginStateJson(secret)}); true;`;
}
