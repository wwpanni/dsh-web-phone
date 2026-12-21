/**
 * 注入到 DSH Web 页面中的脚本：当 DSH 设置界面出现时，挂一个“检查 App 更新”入口。
 * 点击后通过 React Native WebView bridge 调用原生更新逻辑。
 */
export const DSH_SETTINGS_BRIDGE = `
(function () {
  var MARK = 'dsh-phone-update-entry';
  var busy = false;

  function looksLikeSettings() {
    var href = location.href || '';
    if (/settings|setting/i.test(href)) return true;
    var body = document.body;
    if (!body) return false;
    var text = body.innerText || '';
    if (!/设置/.test(text)) return false;
    return !!body.querySelector('[role="dialog"], [class*="setting"], [class*="Settings"], [class*="modal"]');
  }

  function addButton() {
    if (document.getElementById(MARK)) return;
    if (!looksLikeSettings()) return;
    var button = document.createElement('button');
    button.id = MARK;
    button.type = 'button';
    button.textContent = '检查 App 更新';
    button.style.cssText = [
      'position:fixed',
      'right:14px',
      'bottom:14px',
      'z-index:2147483647',
      'padding:10px 14px',
      'border:0',
      'border-radius:10px',
      'background:#2563eb',
      'color:#fff',
      'font-size:14px',
      'line-height:18px',
      'box-shadow:0 4px 12px rgba(0,0,0,.2)',
    ].join(';');
    button.onclick = function () {
      if (busy) return;
      busy = true;
      button.textContent = '正在检查…';
      setTimeout(function () {
        busy = false;
        button.textContent = '检查 App 更新';
      }, 5000);
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'CHECK_APP_UPDATE' }));
      }
    };
    (document.body || document.documentElement).appendChild(button);
  }

  function removeButton() {
    var button = document.getElementById(MARK);
    if (button && !looksLikeSettings()) button.remove();
  }

  var observer = new MutationObserver(function () {
    addButton();
    removeButton();
  });
  observer.observe(document.documentElement || document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  window.addEventListener('popstate', function () {
    setTimeout(function () {
      addButton();
      removeButton();
    }, 200);
  });
  addButton();
})();
`;
