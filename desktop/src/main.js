'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  Notification,
  safeStorage,
  screen,
  session,
  shell,
} = require('electron');
const { Store } = require('./store');
const { loginBridgeScript, loginConfigScript } = require('./login-bridge');
const { checkForUpdate, downloadUpdate } = require('./update');
const { Downloads, uniqueDownloadPath } = require('./downloads');
const { NSIS_UPDATE_ARGS, portableTarget, portableUpdateScript } = require('./update-install');

const APP_ID = 'com.dshremotephone.desktop';
const REPO_URL = 'https://github.com/wwpanni/dsh-web-phone';
const MIN_WIDTH = 960;
const MIN_HEIGHT = 620;

let store = null;
let mainWindow = null;
let guestContents = null;
let downloads = null;
let cachedUpdate = null;
let downloadedUpdatePath = null;
let activeUpdateDownload = null;
let boundsTimer = null;
let quitting = false;

function themeScheme(mode) {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
}

function windowBackgroundColor() {
  return themeScheme(store.getTheme()) === 'dark' ? '#151517' : '#FFFFFF';
}

function sendToShell(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function openExternalSafe(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return false;
  void shell.openExternal(url.toString()).catch(() => undefined);
  return true;
}

function scheduleSaveWindowState() {
  if (boundsTimer) clearTimeout(boundsTimer);
  boundsTimer = setTimeout(saveWindowState, 400);
}

function saveWindowState() {
  if (boundsTimer) {
    clearTimeout(boundsTimer);
    boundsTimer = null;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const maximized = mainWindow.isMaximized();
    const bounds = maximized || mainWindow.isFullScreen() ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    store.setWindowState({ bounds, maximized });
  } catch {
    // Window geometry is a convenience; ignore failures on shutdown.
  }
}

function boundsAreOnSomeDisplay(bounds) {
  if (!bounds || !Number.isFinite(bounds.x) || !Number.isFinite(bounds.y)) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return (
      bounds.x < area.x + area.width &&
      bounds.x + bounds.width > area.x &&
      bounds.y < area.y + area.height &&
      bounds.y + bounds.height > area.y
    );
  });
}

function createWindow() {
  const saved = store.getWindowState();
  const options = {
    width: saved?.bounds?.width || 1280,
    height: saved?.bounds?.height || 820,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    frame: false,
    show: false,
    title: 'DSH',
    backgroundColor: windowBackgroundColor(),
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  };
  if (boundsAreOnSomeDisplay(saved?.bounds)) {
    options.x = saved.bounds.x;
    options.y = saved.bounds.y;
  }

  mainWindow = new BrowserWindow(options);
  if (saved?.maximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (saved?.maximized) mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.on('resize', scheduleSaveWindowState);
  mainWindow.on('move', scheduleSaveWindowState);
  mainWindow.on('maximize', () => {
    sendToShell('window:maximized', true);
    scheduleSaveWindowState();
  });
  mainWindow.on('unmaximize', () => {
    sendToShell('window:maximized', false);
    scheduleSaveWindowState();
  });
  mainWindow.on('close', saveWindowState);
  mainWindow.on('closed', () => {
    mainWindow = null;
    guestContents = null;
  });

  mainWindow.webContents.on('did-attach-webview', (_event, guest) => {
    attachGuest(guest);
  });

  mainWindow.webContents.on('will-attach-webview', (_event, webPreferences, params) => {
    // Never let the remote page supply its own preload or Node access.
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    if (params.src && !isHttpUrl(params.src) && params.src !== 'about:blank') {
      params.src = 'about:blank';
    }
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    event.preventDefault();
    openExternalSafe(url);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    handleShortcut(event, input);
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'shell', 'index.html'));
}

function attachGuest(guest) {
  guestContents = guest;

  guest.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  guest.on('will-navigate', (event, url) => {
    if (url === 'about:blank' || isHttpUrl(url)) return;
    event.preventDefault();
    openExternalSafe(url);
  });

  guest.on('dom-ready', () => {
    injectLoginBridge(guest);
  });

  guest.on('before-input-event', (event, input) => {
    handleShortcut(event, input);
  });

  guest.on('destroyed', () => {
    if (guestContents === guest) guestContents = null;
  });
}

function injectLoginBridge(guest) {
  if (!guest || guest.isDestroyed()) return;
  let secret = null;
  try {
    secret = store.getSecretForUrl(guest.getURL());
  } catch {
    secret = null;
  }
  guest.executeJavaScript(loginBridgeScript(secret), true).catch(() => undefined);
}

function pushLoginConfig() {
  const guest = guestContents;
  if (!guest || guest.isDestroyed()) return;
  let secret = null;
  try {
    secret = store.getSecretForUrl(guest.getURL());
  } catch {
    secret = null;
  }
  guest.executeJavaScript(loginConfigScript(secret), true).catch(() => undefined);
}

function handleShortcut(event, input) {
  if (!input || input.type !== 'keyDown') return false;
  const key = String(input.key || '').toLowerCase();
  const mod = !!(input.control || input.meta);
  if (key === 'f5' || (mod && key === 'r')) {
    event.preventDefault();
    const target = guestContents && !guestContents.isDestroyed() ? guestContents : mainWindow && mainWindow.webContents;
    if (target) target.reload();
    return true;
  }
  if ((mod && input.shift && key === 'i') || key === 'f12') {
    event.preventDefault();
    toggleDevTools();
    return true;
  }
  if (mod && key === ',') {
    event.preventDefault();
    sendToShell('ui:command', 'open-login');
    return true;
  }
  return false;
}

function toggleDevTools() {
  const target =
    guestContents && !guestContents.isDestroyed()
      ? guestContents
      : mainWindow && !mainWindow.isDestroyed()
        ? mainWindow.webContents
        : null;
  if (target) target.toggleDevTools();
}

async function clearOriginData(rawUrl) {
  let origin;
  try {
    origin = new URL(rawUrl).origin;
  } catch {
    return;
  }
  const ses = session.defaultSession;
  const storages = ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage', 'filesystem', 'shadercache'];
  try {
    await ses.clearStorageData({ origin, storages });
  } catch {
    // Fall through to cookie removal below.
  }
  try {
    const cookies = await ses.cookies.get({ url: origin });
    await Promise.all(cookies.map((cookie) => ses.cookies.remove(origin, cookie.name).catch(() => undefined)));
  } catch {
    // Best effort.
  }
}

function handleDownloadCompleted(entry) {
  if (!entry || !entry.filename) return;
  sendToShell('downloads:completed', entry);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const unfocused = !mainWindow.isFocused() || mainWindow.isMinimized();
  if (!unfocused) return;
  try {
    if (!Notification.isSupported()) return;
    const notification = new Notification({
      title: '下载成功',
      body: entry.filename,
      silent: false,
    });
    notification.on('click', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      sendToShell('ui:command', 'open-downloads');
    });
    notification.show();
  } catch {
    // Native notifications are best-effort; the in-app toast still appears.
  }
}

function launchDetached(command, args, env) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env,
      });
    } catch (error) {
      reject(error);
      return;
    }
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

async function installPortableUpdate(downloadedPath) {
  const portable = portableTarget();
  if (!portable) throw new Error('没有找到便携版程序路径');
  if (!fs.existsSync(portable)) throw new Error('便携版程序文件不存在');
  const probe = path.join(path.dirname(portable), `.dsh-update-${process.pid}.tmp`);
  try {
    await fs.promises.writeFile(probe, '');
    await fs.promises.rm(probe, { force: true });
  } catch {
    throw new Error('便携版所在目录不可写，请移到可写目录或改用安装版');
  }
  const scriptPath = path.join(path.dirname(downloadedPath), 'apply-portable-update.cmd');
  await fs.promises.writeFile(scriptPath, portableUpdateScript(), 'ascii');
  await launchDetached('cmd.exe', ['/d', '/c', scriptPath], {
    ...process.env,
    DSH_UPDATE_SRC: downloadedPath,
    DSH_UPDATE_DST: portable,
    DSH_UPDATE_PID: String(process.pid),
  });
}

function setThemeMode(mode) {
  const { theme } = store.setTheme(mode);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(windowBackgroundColor());
  }
  sendToShell('theme:changed', theme);
  return theme;
}

function buildAppMenu(sender) {
  const theme = store.getTheme();
  const command = (name) => () => {
    if (!sender.isDestroyed()) sender.send('ui:command', name);
  };
  const themeItem = (mode, label) => ({
    label,
    type: 'radio',
    checked: theme === mode,
    click: () => setThemeMode(mode),
  });
  return [
    { label: '关于 DSH Web Phone', click: command('open-about') },
    { type: 'separator' },
    { label: '登录管理…', accelerator: 'CmdOrCtrl+,', click: command('open-login') },
    {
      label: '外观设置',
      submenu: [
        themeItem('system', '跟随系统'),
        themeItem('light', '浅色'),
        themeItem('dark', '深色'),
      ],
    },
    {
      label: cachedUpdate ? `检查更新…（发现 ${cachedUpdate.tag}）` : '检查更新…',
      click: command('open-update'),
    },
    { label: '下载记录…', click: command('open-downloads') },
    { type: 'separator' },
    { label: '开发者工具', accelerator: 'CmdOrCtrl+Shift+I', click: () => toggleDevTools() },
    { type: 'separator' },
    { label: '退出', role: 'quit' },
  ];
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    name: 'DSH Web Phone',
    version: app.getVersion(),
    platform: process.platform,
    repoUrl: REPO_URL,
  }));

  ipcMain.handle('state:get', () => store.getPublicState());

  ipcMain.handle('address:add', (_event, payload) => {
    return store.addAddress({
      url: payload?.url,
      name: payload?.name,
      password: payload?.password,
    });
  });

  ipcMain.handle('address:remove', (_event, id) => store.removeAddress(String(id || '')));

  ipcMain.handle('address:select', (_event, id) => store.selectAddress(String(id || '')));

  ipcMain.handle('login:save', (_event, payload) => {
    const state = store.saveLogin(String(payload?.addressId || ''), {
      password: payload?.password,
      username: payload?.username,
    });
    pushLoginConfig();
    return state;
  });

  ipcMain.handle('login:clear', (_event, addressId) => {
    const state = store.clearSecret(String(addressId || ''));
    pushLoginConfig();
    return state;
  });

  ipcMain.handle('login:logout', async () => {
    const selected = store.getSelected();
    if (!selected) return store.getPublicState();
    await clearOriginData(selected.url);
    const state = store.clearSecret(selected.id);
    pushLoginConfig();
    return state;
  });

  ipcMain.handle('theme:set', (_event, mode) => ({ theme: setThemeMode(mode) }));

  ipcMain.handle('menu:app', (event, coords) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return false;
    const x = Math.max(0, Math.round(Number(coords?.x) || 0));
    const y = Math.max(0, Math.round(Number(coords?.y) || 0));
    Menu.buildFromTemplate(buildAppMenu(event.sender)).popup({ window: win, x, y });
    return true;
  });

  ipcMain.handle('window:minimize', () => {
    if (mainWindow) mainWindow.minimize();
  });
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => {
    if (mainWindow) mainWindow.close();
  });
  ipcMain.handle('window:is-maximized', () => !!mainWindow && mainWindow.isMaximized());

  ipcMain.handle('devtools:toggle', () => {
    toggleDevTools();
    return true;
  });

  ipcMain.handle('external:open', (_event, url) => openExternalSafe(String(url || '')));

  ipcMain.handle('dialog:confirm', async (event, payload) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const options = {
      type: payload?.danger ? 'warning' : 'question',
      title: 'DSH Web Phone',
      message: String(payload?.message || ''),
      detail: payload?.detail ? String(payload.detail) : undefined,
      buttons: [String(payload?.cancelLabel || '取消'), String(payload?.confirmLabel || '确定')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    };
    const result = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
    return result.response === 1;
  });

  ipcMain.handle('update:check', async () => {
    const info = await checkForUpdate({
      currentVersion: app.getVersion(),
      portable: Boolean(portableTarget()),
    });
    cachedUpdate = info;
    if (!info) downloadedUpdatePath = null;
    return info;
  });

  ipcMain.handle('update:download', async (_event, payload) => {
    if (!cachedUpdate) throw new Error('没有可下载的更新，请先检查更新');
    if (activeUpdateDownload) throw new Error('已有更新正在下载');
    const controller = new AbortController();
    activeUpdateDownload = controller;
    const info = cachedUpdate;
    const filename = path.basename(info.exe.name || 'dsh-web-phone-setup.exe');
    const versionDir = String(info.version || info.tag || 'latest').replace(/[^0-9A-Za-z._-]/g, '_');
    const destination = path.join(app.getPath('temp'), 'dsh-web-phone-updates', versionDir, filename);
    const source = payload?.source === 'cn' ? 'cn' : 'github';
    try {
      await fs.promises.rm(destination, { force: true }).catch(() => undefined);
      const result = await downloadUpdate({
        info,
        source,
        destination,
        fetchImpl: fetch,
        signal: controller.signal,
        onProgress: (progress) => sendToShell('update:progress', progress),
        onAttempt: (attempt) => sendToShell('update:attempt', attempt),
      });
      downloadedUpdatePath = result.path;
      return { cancelled: false, path: result.path, bytes: result.bytes };
    } catch (error) {
      if (controller.signal.aborted || error?.code === 'CANCELLED') return { cancelled: true };
      throw error;
    } finally {
      if (activeUpdateDownload === controller) activeUpdateDownload = null;
    }
  });

  ipcMain.handle('update:cancel', () => {
    if (activeUpdateDownload) activeUpdateDownload.abort();
    return true;
  });

  ipcMain.handle('update:install', async () => {
    const target = downloadedUpdatePath;
    if (!target || !fs.existsSync(target)) throw new Error('更新包不存在，请重新下载');
    if (process.platform !== 'win32') throw new Error('当前系统不支持应用内更新');
    if (portableTarget()) {
      await installPortableUpdate(target);
    } else {
      await launchDetached(target, NSIS_UPDATE_ARGS);
    }
    quitting = true;
    setTimeout(() => {
      app.quit();
    }, 300);
    return true;
  });

  ipcMain.handle('downloads:list', () => downloads.list());

  ipcMain.handle('downloads:open', async (_event, id) => {
    const entry = downloads.find(String(id || ''));
    if (!entry || !entry.path) throw new Error('文件不存在');
    if (!fs.existsSync(entry.path)) throw new Error('文件已被移动或删除');
    const error = await shell.openPath(entry.path);
    if (error) throw new Error(error);
    return true;
  });

  ipcMain.handle('downloads:reveal', (_event, id) => {
    const entry = downloads.find(String(id || ''));
    if (!entry || !entry.path) throw new Error('文件不存在');
    if (!fs.existsSync(entry.path)) throw new Error('文件已被移动或删除');
    shell.showItemInFolder(entry.path);
    return true;
  });

  ipcMain.handle('downloads:remove', (_event, id) => downloads.remove(String(id || '')));
  ipcMain.handle('downloads:clear', () => {
    downloads.clear();
    return true;
  });
}

async function init() {
  // The shell draws its own titlebar menu (菜单 / 刷新); remove Electron's
  // default hidden application menu so its accelerators do not double-fire.
  Menu.setApplicationMenu(null);
  store = new Store({ dir: app.getPath('userData'), safeStorage });
  downloads = new Downloads({
    session: session.defaultSession,
    file: path.join(app.getPath('userData'), 'downloads.json'),
    onChange: (list) => sendToShell('downloads:changed', list),
    onCompleted: (entry) => handleDownloadCompleted(entry),
    resolveSavePath: (filename) => uniqueDownloadPath(app.getPath('downloads'), filename),
  });
  registerIpc();
  createWindow();

  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor(windowBackgroundColor());
    }
    if (store.getTheme() === 'system') sendToShell('theme:changed', 'system');
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId(APP_ID);

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(init).catch((error) => {
    dialog.showErrorBox('DSH Web Phone', `启动失败：${error?.message || String(error)}`);
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && store) createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    quitting = true;
    saveWindowState();
  });

  app.on('will-quit', () => {
    if (downloads) downloads.dispose();
  });
}
