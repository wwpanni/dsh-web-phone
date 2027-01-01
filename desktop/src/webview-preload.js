'use strict';

const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('__DSH_PHONE_NOTIFY__', {
  postMessage: (data) => {
    if (typeof data !== 'string' || data.length === 0 || data.length > 2048) return;
    ipcRenderer.send('dsh:run-notify-message', data);
  },
});

try {
  const script = ipcRenderer.sendSync('dsh:run-notify-script');
  if (typeof script === 'string' && script.length > 0) {
    webFrame.executeJavaScript(script, false).catch(() => undefined);
  }
} catch {
  // Notifications are best-effort; the page keeps working without the detector.
}
