/** Desktop Chrome UA used when the user enables "访问电脑版". */
export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Layout width for desktop mode; DSH renders its three-column desktop UI above 768px. */
export const DESKTOP_VIEWPORT_WIDTH = 1024;

/**
 * Injected before content loads in desktop mode. DSH's own `<meta name="viewport">`
 * would otherwise keep the layout at device width (~390px) and trigger the mobile
 * drawer layout even with a desktop User-Agent. Rewriting the meta makes the layout
 * viewport 1024px wide and sets initial-scale so the desktop layout fits the screen
 * width; pinch-zoom stays enabled. react-native-webview does not expose
 * setUseWideViewPort / setLoadWithOverviewMode on Android, so the meta handles fit.
 */
export const DESKTOP_VIEWPORT_SCRIPT = `
(function () {
  var width = ${DESKTOP_VIEWPORT_WIDTH};

  function setMeta() {
    var root = document.head || document.documentElement;
    if (!root) return;
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      root.appendChild(meta);
    }
    var screenWidth = window.screen && window.screen.width ? window.screen.width : 390;
    var scale = Math.min(1, screenWidth / width).toFixed(3);
    var want = 'width=' + width + ', initial-scale=' + scale
      + ', minimum-scale=0.2, maximum-scale=3, user-scalable=yes';
    if (meta.getAttribute('content') !== want) meta.setAttribute('content', want);
  }

  setMeta();
  document.addEventListener('DOMContentLoaded', setMeta);
  var timer = window.setInterval(setMeta, 250);
  window.setTimeout(function () {
    window.clearInterval(timer);
    setMeta();
  }, 6000);
  try {
    new MutationObserver(setMeta).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['content', 'name'],
    });
  } catch (e) {
    // Polling above remains as a fallback.
  }
})();
true;
`;
