'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const THEMES = new Set(['system', 'light', 'dark']);
const ADDRESS_HEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

/**
 * Trim a user-entered address and make sure it is http(s).
 * Bare hosts get https:// like the mobile client.
 */
function normalizeUrl(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    const value = url.toString();
    return value.endsWith('/') ? value.slice(0, -1) : value;
  } catch {
    return null;
  }
}

/**
 * Accept a plain password/token or a DSH login link containing `?token=xxx`.
 * Matches the normalization the mobile client performs.
 */
function normalizeLoginSecretInput(input) {
  const trimmed = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{43}$/.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const values = new URL(trimmed).searchParams.getAll('token');
      if (values.length === 1 && values[0]) return values[0];
    } catch {
      // Fall through and keep the original text.
    }
  }
  return trimmed;
}

function makeId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
}

function defaultState() {
  return {
    addresses: [],
    selectedId: null,
    theme: 'system',
    secrets: {},
    window: null,
  };
}

function sanitizeAddressList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        ADDRESS_HEX.test(item.id) &&
        typeof item.name === 'string' &&
        typeof item.url === 'string',
    )
    .map((item) => ({ id: item.id, name: item.name, url: item.url }));
}

function sanitizeWindow(value) {
  if (!value || typeof value !== 'object') return null;
  const { bounds, maximized } = value;
  if (!bounds || typeof bounds !== 'object') return null;
  const width = Number(bounds.width);
  const height = Number(bounds.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  const result = {
    bounds: {
      width: Math.min(3840, Math.max(800, Math.round(width))),
      height: Math.min(2160, Math.max(500, Math.round(height))),
      x: Number.isFinite(Number(bounds.x)) ? Math.round(Number(bounds.x)) : undefined,
      y: Number.isFinite(Number(bounds.y)) ? Math.round(Number(bounds.y)) : undefined,
    },
    maximized: maximized === true,
  };
  return result;
}

class Store {
  /**
   * @param {object} options
   * @param {string} options.dir directory that contains config.json
   * @param {object} [options.safeStorage] Electron safeStorage-compatible object
   */
  constructor({ dir, safeStorage }) {
    this.dir = dir;
    this.file = path.join(dir, 'config.json');
    this.safeStorage = safeStorage || null;
    this.state = this.read();
  }

  read() {
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return defaultState();
    }
    if (!raw || typeof raw !== 'object') return defaultState();
    const addresses = sanitizeAddressList(raw.addresses);
    const ids = new Set(addresses.map((item) => item.id));
    const selectedId = ids.has(raw.selectedId) ? raw.selectedId : (addresses[0]?.id ?? null);
    const secrets = {};
    if (raw.secrets && typeof raw.secrets === 'object') {
      for (const [id, record] of Object.entries(raw.secrets)) {
        if (!ids.has(id)) continue;
        if (record && typeof record === 'object' && typeof record.data === 'string') {
          secrets[id] = { enc: record.enc === true, data: record.data };
        }
      }
    }
    return {
      addresses,
      selectedId,
      theme: THEMES.has(raw.theme) ? raw.theme : 'system',
      secrets,
      window: sanitizeWindow(raw.window),
    };
  }

  write() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file, `${JSON.stringify(this.state, null, 2)}\n`, { mode: 0o600 });
  }

  encryptionAvailable() {
    try {
      return !!(this.safeStorage && this.safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  }

  /** @returns {{ enc: boolean, data: string }} */
  encryptSecret(secret) {
    const json = JSON.stringify({ password: secret.password, username: secret.username || '' });
    if (this.encryptionAvailable()) {
      return { enc: true, data: this.safeStorage.encryptString(json).toString('base64') };
    }
    return { enc: false, data: Buffer.from(json, 'utf8').toString('base64') };
  }

  /** @returns {{ password: string, username: string } | null} */
  decryptSecret(record) {
    if (!record || typeof record.data !== 'string') return null;
    try {
      const json = record.enc
        ? this.safeStorage.decryptString(Buffer.from(record.data, 'base64'))
        : Buffer.from(record.data, 'base64').toString('utf8');
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed.password !== 'string' || !parsed.password) return null;
      return {
        password: parsed.password,
        username: typeof parsed.username === 'string' ? parsed.username : '',
      };
    } catch {
      return null;
    }
  }

  getPublicState() {
    const hasSecret = {};
    const usernames = {};
    for (const address of this.state.addresses) {
      const secret = this.getSecret(address.id);
      hasSecret[address.id] = !!secret;
      usernames[address.id] = secret?.username || '';
    }
    return {
      addresses: this.state.addresses.map((item) => ({ ...item })),
      selectedId: this.state.selectedId,
      theme: this.state.theme,
      hasSecret,
      usernames,
      secureStorage: this.encryptionAvailable(),
    };
  }

  getSelected() {
    return this.state.addresses.find((item) => item.id === this.state.selectedId) || null;
  }

  getSecret(id) {
    if (!this.state.secrets[id]) return null;
    return this.decryptSecret(this.state.secrets[id]);
  }

  /**
   * Find the saved login credential for a page URL. Only the selected
   * connection's credential is ever returned, and only for its own URL prefix,
   * so a different site loaded into the shell never sees it.
   */
  getSecretForUrl(url) {
    const selected = this.getSelected();
    if (!selected || !url) return null;
    let pageOrigin;
    let selectedOrigin;
    try {
      pageOrigin = new URL(url).origin;
      selectedOrigin = new URL(selected.url).origin;
    } catch {
      return null;
    }
    if (pageOrigin !== selectedOrigin) return null;
    return this.getSecret(selected.id);
  }

  addAddress({ url, name, password }) {
    const normalized = normalizeUrl(url);
    if (!normalized) throw new Error('地址无效，请输入完整网址，例如 https://deepseek.example.com');
    let hostname = normalized;
    try {
      hostname = new URL(normalized).hostname;
    } catch {
      // Keep the raw URL as the name.
    }
    const item = {
      id: makeId(),
      name: String(name || '').trim() || hostname,
      url: normalized,
    };
    this.state.addresses.push(item);
    this.state.selectedId = item.id;
    const trimmedPassword = String(password || '').trim();
    if (trimmedPassword) {
      this.state.secrets[item.id] = this.encryptSecret({
        password: normalizeLoginSecretInput(trimmedPassword),
      });
    }
    this.write();
    return this.getPublicState();
  }

  removeAddress(id) {
    const before = this.state.addresses.length;
    this.state.addresses = this.state.addresses.filter((item) => item.id !== id);
    if (this.state.addresses.length === before) return this.getPublicState();
    delete this.state.secrets[id];
    if (this.state.selectedId === id) {
      this.state.selectedId = this.state.addresses[0]?.id ?? null;
    }
    this.write();
    return this.getPublicState();
  }

  selectAddress(id) {
    if (!this.state.addresses.some((item) => item.id === id)) {
      throw new Error('找不到这个 DSH 连接');
    }
    this.state.selectedId = id;
    this.write();
    return this.getPublicState();
  }

  /**
   * Save credentials. When password is empty and a secret already exists,
   * keep the old password and only update the optional username.
   */
  saveLogin(id, { password, username }) {
    if (!this.state.addresses.some((item) => item.id === id)) {
      throw new Error('找不到这个 DSH 连接');
    }
    const existing = this.getSecret(id);
    const given = String(password || '').trim();
    if (!given && !existing) throw new Error('请输入登录密码或登录令牌');
    const nextPassword = given ? normalizeLoginSecretInput(given) : existing.password;
    if (!nextPassword) throw new Error('请输入登录密码或登录令牌');
    this.state.secrets[id] = this.encryptSecret({
      password: nextPassword,
      username: String(username ?? existing?.username ?? '').trim(),
    });
    this.write();
    return this.getPublicState();
  }

  clearSecret(id) {
    if (this.state.secrets[id]) {
      delete this.state.secrets[id];
      this.write();
    }
    return this.getPublicState();
  }

  setTheme(mode) {
    const theme = THEMES.has(mode) ? mode : 'system';
    if (theme !== this.state.theme) {
      this.state.theme = theme;
      this.write();
    }
    return { theme };
  }

  getTheme() {
    return this.state.theme;
  }

  getWindowState() {
    return this.state.window ? JSON.parse(JSON.stringify(this.state.window)) : null;
  }

  setWindowState(value) {
    this.state.window = sanitizeWindow(value);
    this.write();
  }
}

module.exports = {
  Store,
  normalizeUrl,
  normalizeLoginSecretInput,
  makeId,
};
