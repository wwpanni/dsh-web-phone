'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_ITEMS = 100;

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'download'));
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return cleaned || 'download';
}

function uniqueDownloadPath(dir, filename) {
  const safe = sanitizeFilename(filename);
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(safe);
  const base = path.basename(safe, ext);
  let candidate = path.join(dir, safe);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter += 1;
  }
  return candidate;
}

function publicEntry(entry) {
  return {
    id: entry.id,
    filename: entry.filename,
    url: entry.url,
    path: entry.path || '',
    totalBytes: entry.totalBytes || 0,
    receivedBytes: entry.receivedBytes || 0,
    state: entry.state,
    startedAt: entry.startedAt,
    completedAt: entry.completedAt || 0,
  };
}

/**
 * Records files the embedded DSH page downloads. Electron's DownloadItem
 * does the actual transfer; this class keeps a persisted history for the
 * "下载记录" dialog.
 */
class Downloads {
  /**
   * @param {object} options
   * @param {import('electron').Session} options.session
   * @param {string} options.file path to downloads.json
   * @param {(list: object[]) => void} [options.onChange]
   * @param {(entry: object) => void} [options.onCompleted] called when a download finishes successfully
   * @param {(filename: string) => string} [options.resolveSavePath] auto-save path resolver
   */
  constructor({ session, file, onChange, onCompleted, resolveSavePath }) {
    this.session = session;
    this.file = file;
    this.onChange = onChange || (() => undefined);
    this.onCompleted = onCompleted || (() => undefined);
    this.resolveSavePath = resolveSavePath || null;
    this.items = [];
    this.lastNotify = 0;
    this.bound = (event, item) => this.handle(event, item);
    this.load();
    this.session.on('will-download', this.bound);
  }

  load() {
    let loaded;
    try {
      loaded = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      loaded = [];
    }
    if (!Array.isArray(loaded)) loaded = [];
    let changed = false;
    this.items = loaded
      .filter(
        (entry) =>
          entry &&
          typeof entry.id === 'string' &&
          typeof entry.filename === 'string' &&
          typeof entry.startedAt === 'number',
      )
      .slice(0, MAX_ITEMS)
      .map((entry) => {
        const next = {
          id: entry.id,
          filename: entry.filename,
          url: typeof entry.url === 'string' ? entry.url : '',
          path: typeof entry.path === 'string' ? entry.path : '',
          totalBytes: Number(entry.totalBytes) || 0,
          receivedBytes: Number(entry.receivedBytes) || 0,
          state: ['completed', 'cancelled', 'interrupted'].includes(entry.state) ? entry.state : 'interrupted',
          startedAt: entry.startedAt,
          completedAt: Number(entry.completedAt) || 0,
        };
        if (entry.state === 'progressing') {
          next.state = 'interrupted';
          changed = true;
        }
        return next;
      });
    if (changed) this.persist();
  }

  persist() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, `${JSON.stringify(this.items, null, 2)}\n`, { mode: 0o600 });
    } catch {
      // Download history is best-effort; never fail the download itself.
    }
  }

  list() {
    return this.items.map(publicEntry);
  }

  find(id) {
    return this.items.find((entry) => entry.id === id) || null;
  }

  emit(force = false) {
    const now = Date.now();
    if (!force && now - this.lastNotify < 250) return;
    this.lastNotify = now;
    this.onChange(this.list());
  }

  handle(_event, item) {
    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const filename = sanitizeFilename(item.getFilename() || 'download');
    const entry = {
      id,
      filename,
      url: item.getURL() || '',
      path: '',
      totalBytes: Math.max(0, item.getTotalBytes() || 0),
      receivedBytes: Math.max(0, item.getReceivedBytes() || 0),
      state: 'progressing',
      startedAt: Date.now(),
      completedAt: 0,
    };
    if (this.resolveSavePath) {
      try {
        const savePath = this.resolveSavePath(filename);
        if (savePath) item.setSavePath(savePath);
      } catch {
        // Fall back to Electron's default save behavior if the path cannot be prepared.
      }
    }
    this.items.unshift(entry);
    if (this.items.length > MAX_ITEMS) this.items.length = MAX_ITEMS;
    this.persist();
    this.emit(true);

    item.on('updated', () => {
      entry.totalBytes = Math.max(entry.totalBytes, item.getTotalBytes() || 0);
      entry.receivedBytes = item.getReceivedBytes() || 0;
      const state = item.getState();
      if (state === 'progressing') {
        entry.state = 'progressing';
      } else if (state === 'interrupted') {
        entry.state = 'interrupted';
      }
      this.emit();
    });

    item.once('done', (_event, state) => {
      entry.path = item.getSavePath() || entry.path;
      entry.receivedBytes = item.getReceivedBytes() || entry.receivedBytes;
      entry.totalBytes = Math.max(entry.totalBytes, item.getTotalBytes() || 0, entry.receivedBytes);
      entry.state = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
      entry.completedAt = Date.now();
      this.persist();
      if (entry.state === 'completed') {
        try {
          this.onCompleted(publicEntry(entry));
        } catch {
          // A notification failure must never break the download record.
        }
      }
      this.emit(true);
    });
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((entry) => entry.id !== id);
    if (this.items.length === before) return false;
    this.persist();
    this.emit(true);
    return true;
  }

  clear() {
    if (this.items.length === 0) return;
    this.items = [];
    this.persist();
    this.emit(true);
  }

  dispose() {
    if (this.session) this.session.removeListener('will-download', this.bound);
  }
}

module.exports = { Downloads, MAX_ITEMS, sanitizeFilename, uniqueDownloadPath };
