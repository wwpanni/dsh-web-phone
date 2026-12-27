'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, ...args) => {
    try {
      callback(...args);
    } catch (error) {
      console.error(error);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

function invoke(channel, ...args) {
  return ipcRenderer.invoke(channel, ...args);
}

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,

  appInfo: () => invoke('app:info'),
  getState: () => invoke('state:get'),

  addAddress: (payload) => invoke('address:add', payload),
  removeAddress: (id) => invoke('address:remove', id),
  selectAddress: (id) => invoke('address:select', id),

  saveLogin: (payload) => invoke('login:save', payload),
  clearLogin: (id) => invoke('login:clear', id),
  logout: () => invoke('login:logout'),

  setTheme: (mode) => invoke('theme:set', mode),
  confirm: (payload) => invoke('dialog:confirm', payload),
  openExternal: (url) => invoke('external:open', url),
  popupAppMenu: (x, y) => invoke('menu:app', { x, y }),
  toggleDevTools: () => invoke('devtools:toggle'),

  onCommand: (callback) => subscribe('ui:command', callback),
  onThemeChanged: (callback) => subscribe('theme:changed', callback),

  windowControls: {
    minimize: () => invoke('window:minimize'),
    toggleMaximize: () => invoke('window:toggle-maximize'),
    close: () => invoke('window:close'),
    isMaximized: () => invoke('window:is-maximized'),
    onMaximizedChange: (callback) => subscribe('window:maximized', callback),
  },

  update: {
    check: () => invoke('update:check'),
    download: (source) => invoke('update:download', { source }),
    cancel: () => invoke('update:cancel'),
    install: () => invoke('update:install'),
    onProgress: (callback) => subscribe('update:progress', callback),
    onAttempt: (callback) => subscribe('update:attempt', callback),
  },

  downloads: {
    list: () => invoke('downloads:list'),
    open: (id) => invoke('downloads:open', id),
    reveal: (id) => invoke('downloads:reveal', id),
    remove: (id) => invoke('downloads:remove', id),
    clear: () => invoke('downloads:clear'),
    onChanged: (callback) => subscribe('downloads:changed', callback),
    onCompleted: (callback) => subscribe('downloads:completed', callback),
  },
});
