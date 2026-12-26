'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  Store,
  normalizeUrl,
  normalizeLoginSecretInput,
} = require('../src/store');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-store-test-'));
}

function fakeSafeStorage(available = true) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (value) => Buffer.from(`enc:${value}`, 'utf8'),
    decryptString: (buffer) => buffer.toString('utf8').replace(/^enc:/, ''),
  };
}

test('normalizeUrl adds https and strips hash, keeps path', () => {
  assert.equal(normalizeUrl('192.168.0.100:13080'), 'https://192.168.0.100:13080');
  assert.equal(normalizeUrl('http://example.com/'), 'http://example.com');
  assert.equal(normalizeUrl('https://example.com/dsh/?x=1#frag'), 'https://example.com/dsh/?x=1');
  assert.equal(normalizeUrl('ftp://example.com'), null);
  assert.equal(normalizeUrl('  '), null);
});

test('normalizeLoginSecretInput extracts token from a login link', () => {
  const token = 'A'.repeat(43);
  assert.equal(normalizeLoginSecretInput(token), token);
  assert.equal(
    normalizeLoginSecretInput(`https://dsh.example.com/login?token=${token}`),
    token,
  );
  assert.equal(normalizeLoginSecretInput('  my password  '), 'my password');
});

test('store persists addresses and encrypts the password', () => {
  const dir = tempDir();
  const safeStorage = fakeSafeStorage();
  const store = new Store({ dir, safeStorage });
  const state = store.addAddress({
    url: 'http://192.168.0.100:13080',
    name: '家里的 DSH',
    password: 's3cret-password',
  });

  assert.equal(state.addresses.length, 1);
  assert.equal(state.selectedId, state.addresses[0].id);
  assert.equal(state.hasSecret[state.addresses[0].id], true);
  assert.equal(state.secureStorage, true);
  assert.equal(store.getSecret(state.selectedId).password, 's3cret-password');

  const file = fs.readFileSync(path.join(dir, 'config.json'), 'utf8');
  assert.equal(file.includes('s3cret-password'), false);
  assert.match(file, /"enc": true/);

  const reloaded = new Store({ dir, safeStorage });
  assert.equal(reloaded.getPublicState().addresses[0].name, '家里的 DSH');
  assert.equal(reloaded.getSecret(reloaded.getPublicState().selectedId).password, 's3cret-password');
});

test('store keeps saved password when only username changes', () => {
  const dir = tempDir();
  const store = new Store({ dir, safeStorage: fakeSafeStorage() });
  const state = store.addAddress({ url: 'https://a.example.com', password: 'first-pass' });
  const id = state.selectedId;
  const updated = store.saveLogin(id, { password: null, username: 'alice' });
  assert.equal(updated.hasSecret[id], true);
  assert.equal(updated.usernames[id], 'alice');
  assert.equal(store.getSecret(id).password, 'first-pass');
});

test('store rejects empty password when nothing was saved', () => {
  const dir = tempDir();
  const store = new Store({ dir, safeStorage: fakeSafeStorage() });
  const state = store.addAddress({ url: 'https://a.example.com' });
  assert.throws(
    () => store.saveLogin(state.selectedId, { password: '', username: '' }),
    /请输入登录密码或登录令牌/,
  );
});

test('store secret is scoped to the selected address origin', () => {
  const dir = tempDir();
  const store = new Store({ dir, safeStorage: fakeSafeStorage() });
  const state = store.addAddress({ url: 'https://a.example.com/dsh', password: 'pw-a' });
  assert.equal(store.getSecretForUrl('https://a.example.com/login').password, 'pw-a');
  assert.equal(store.getSecretForUrl('https://a.example.com.evil.com/login'), null);
  assert.equal(store.getSecretForUrl('https://b.example.com/login'), null);
  assert.equal(store.getSecretForUrl('not a url'), null);

  store.addAddress({ url: 'https://b.example.com', password: 'pw-b' });
  assert.equal(store.getSecretForUrl('https://b.example.com/').password, 'pw-b');
  assert.equal(store.getSecretForUrl('https://a.example.com/login'), null);
});

test('store falls back to encoded (not encrypted) secrets when safeStorage is unavailable', () => {
  const dir = tempDir();
  const safeStorage = fakeSafeStorage(false);
  const store = new Store({ dir, safeStorage });
  const state = store.addAddress({ url: 'https://a.example.com', password: 'plain-pass' });
  assert.equal(state.secureStorage, false);
  assert.equal(store.getSecret(state.selectedId).password, 'plain-pass');
  assert.match(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'), /"enc": false/);
});

test('store removes the selected address and clears its secret', () => {
  const dir = tempDir();
  const store = new Store({ dir, safeStorage: fakeSafeStorage() });
  const first = store.addAddress({ url: 'https://a.example.com', password: 'pw-a' });
  const firstId = first.selectedId;
  const second = store.addAddress({ url: 'https://b.example.com', password: 'pw-b' });
  const secondId = second.selectedId;
  const afterRemove = store.removeAddress(secondId);
  assert.equal(afterRemove.addresses.length, 1);
  assert.equal(afterRemove.selectedId, firstId);
  assert.equal(store.getSecret(secondId), null);
  assert.equal(store.getSecret(firstId).password, 'pw-a');
  assert.equal(store.selectAddress(firstId).selectedId, firstId);
  assert.throws(() => store.selectAddress('missing-id'), /找不到/);
});

test('store sanitizes invalid config and theme values', () => {
  const dir = tempDir();
  fs.writeFileSync(
    path.join(dir, 'config.json'),
    JSON.stringify({
      addresses: [{ id: 'bad-id', name: 'x', url: 'https://x' }],
      selectedId: 'bad-id',
      theme: 'purple',
      secrets: {},
    }),
  );
  const store = new Store({ dir, safeStorage: fakeSafeStorage() });
  const state = store.getPublicState();
  assert.equal(state.addresses.length, 0);
  assert.equal(state.selectedId, null);
  assert.equal(state.theme, 'system');
  assert.equal(store.setTheme('dark').theme, 'dark');
  assert.equal(store.setTheme('weird').theme, 'system');
});
