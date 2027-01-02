'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  CN_MIRROR_PREFIXES,
  parseVersion,
  isNewer,
  formatBytes,
  formatReleaseNotes,
  checkForUpdate,
  downloadUpdate,
} = require('../src/update');

function release(overrides = {}) {
  return {
    tag_name: 'v1.5.0',
    body: '## v1.5.0\n\n- 新增 Windows 桌面端\n- 修复问题\n\n**Full Changelog**: https://github.com/wwpanni/dsh-web-phone/compare/v1.4.0...v1.5.0',
    html_url: 'https://github.com/wwpanni/dsh-web-phone/releases/tag/v1.5.0',
    assets: [
      {
        name: 'dsh-web-phone-latest.apk',
        browser_download_url: 'https://github.com/wwpanni/dsh-web-phone/releases/download/v1.5.0/dsh-web-phone-latest.apk',
        size: 1234,
      },
      {
        name: 'dsh-web-phone-latest-setup.exe',
        browser_download_url: 'https://github.com/wwpanni/dsh-web-phone/releases/download/v1.5.0/dsh-web-phone-latest-setup.exe',
        size: 4567,
      },
      {
        name: 'dsh-web-phone-latest-setup.exe.sha256',
        browser_download_url: 'https://github.com/wwpanni/dsh-web-phone/releases/download/v1.5.0/dsh-web-phone-latest-setup.exe.sha256',
        size: 100,
      },
      {
        name: 'dsh-web-phone-latest-portable.exe',
        browser_download_url: 'https://github.com/wwpanni/dsh-web-phone/releases/download/v1.5.0/dsh-web-phone-latest-portable.exe',
        size: 5555,
      },
      {
        name: 'dsh-web-phone-latest-portable.exe.sha256',
        browser_download_url: 'https://github.com/wwpanni/dsh-web-phone/releases/download/v1.5.0/dsh-web-phone-latest-portable.exe.sha256',
        size: 100,
      },
    ],
    ...overrides,
  };
}

test('parseVersion and isNewer compare numeric segments', () => {
  assert.deepEqual(parseVersion('v1.4.10'), [1, 4, 10]);
  assert.equal(isNewer('v1.4.0', '1.3.16'), true);
  assert.equal(isNewer('v1.3.16', 'v1.3.16'), false);
  assert.equal(isNewer('v1.3.9', 'v1.3.16'), false);
  assert.equal(isNewer('v1.3.16', 'v1.3.9'), true);
});

test('formatBytes and formatReleaseNotes clean up display strings', () => {
  assert.equal(formatBytes(0), '未知大小');
  assert.equal(formatBytes(1024), '1 KB');
  assert.equal(formatBytes(1024 * 1024 * 2), '2.0 MB');
  const notes = formatReleaseNotes('## v1.0\n\n- **新增** 功能\n- `code`\n\n**Full Changelog**: https://github.com/a/b/compare/x...y');
  assert.equal(notes, 'v1.0\n\n• 新增 功能\n• code');
  assert.equal(formatReleaseNotes(''), '暂无更新说明。');
});

test('checkForUpdate returns null when up to date', async () => {
  const result = await checkForUpdate({
    currentVersion: '1.5.0',
    fetchImpl: async () => ({ ok: true, json: async () => release() }),
  });
  assert.equal(result, null);
});

test('checkForUpdate picks the Windows installer and checksum', async () => {
  let seenUrl = null;
  const result = await checkForUpdate({
    currentVersion: '1.4.0',
    fetchImpl: async (url) => {
      seenUrl = url;
      return { ok: true, json: async () => release() };
    },
  });
  assert.match(seenUrl, /releases\/latest$/);
  assert.equal(result.tag, 'v1.5.0');
  assert.equal(result.version, '1.5.0');
  assert.equal(result.exe.name, 'dsh-web-phone-latest-setup.exe');
  assert.equal(result.exe.size, 4567);
  assert.equal(result.target, 'setup');
  assert.equal(result.checksum.name, 'dsh-web-phone-latest-setup.exe.sha256');
  assert.equal(result.mirrorUrls.length, CN_MIRROR_PREFIXES.length);
  assert.match(result.mirrorUrls[0], /^https:\/\/git\.6666519\.xyz\/https:\/\//);
  assert.equal(result.notes.includes('Full Changelog'), false);
  assert.equal(result.notes.includes('• 新增 Windows 桌面端'), true);
});

test('checkForUpdate picks the portable exe for portable builds', async () => {
  const result = await checkForUpdate({
    currentVersion: '1.4.0',
    portable: true,
    fetchImpl: async () => ({ ok: true, json: async () => release() }),
  });
  assert.equal(result.target, 'portable');
  assert.equal(result.exe.name, 'dsh-web-phone-latest-portable.exe');
  assert.equal(result.exe.size, 5555);
  assert.equal(result.checksum.name, 'dsh-web-phone-latest-portable.exe.sha256');
  assert.match(result.mirrorUrls[0], /dsh-web-phone-latest-portable\.exe$/);
});

test('checkForUpdate reports missing Windows installer clearly', async () => {
  const withoutExe = release({ assets: [{ name: 'dsh-web-phone-latest.apk', browser_download_url: 'https://x', size: 1 }] });
  await assert.rejects(
    () =>
      checkForUpdate({
        currentVersion: '1.4.0',
        fetchImpl: async () => ({ ok: true, json: async () => withoutExe }),
      }),
    /没有找到 Windows 安装包/,
  );
  await assert.rejects(
    () =>
      checkForUpdate({
        currentVersion: '1.4.0',
        fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }),
      }),
    /HTTP 403/,
  );
});

test('downloadUpdate writes the file, reports progress and verifies sha256', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-update-test-'));
  const destination = path.join(dir, 'installer.exe');
  const payload = Buffer.from('desktop installer payload '.repeat(100));
  const digest = crypto.createHash('sha256').update(payload).digest('hex');
  const progress = [];
  const attempts = [];

  const result = await downloadUpdate({
    info: {
      tag: 'v1.5.0',
      version: '1.5.0',
      exe: { name: 'installer.exe', url: 'https://example.com/installer.exe', size: payload.length },
      checksum: { name: 'installer.exe.sha256', url: 'https://example.com/installer.exe.sha256' },
      mirrorUrls: [],
    },
    source: 'github',
    destination,
    fetchImpl: async (url) => {
      if (url.endsWith('.sha256')) {
        return { ok: true, status: 200, text: async () => `${digest}  installer.exe\n` };
      }
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(payload.subarray(0, 50)));
          controller.enqueue(new Uint8Array(payload.subarray(50)));
          controller.close();
        },
      });
      return {
        ok: true,
        status: 200,
        body: stream,
        headers: new Map([['content-length', String(payload.length)]]),
      };
    },
    onProgress: (value) => progress.push(value),
    onAttempt: (value) => attempts.push(value),
  });

  assert.equal(result.path, destination);
  assert.deepEqual(fs.readFileSync(destination), payload);
  assert.equal(fs.existsSync(`${destination}.part`), false);
  assert.equal(progress.at(-1).percent, 1);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].attempt, 1);
});

test('downloadUpdate falls back to the next mirror and rejects checksum mismatch', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-update-test-'));
  const destination = path.join(dir, 'installer.exe');
  const payload = Buffer.from('good payload');
  const digest = crypto.createHash('sha256').update(payload).digest('hex');

  // First mirror returns 503, second returns the payload, GitHub checksum matches.
  let calls = 0;
  const result = await downloadUpdate({
    info: {
      tag: 'v1.5.0',
      version: '1.5.0',
      exe: { name: 'installer.exe', url: 'https://example.com/installer.exe', size: payload.length },
      checksum: { name: 'installer.exe.sha256', url: 'https://example.com/installer.exe.sha256' },
      mirrorUrls: ['https://bad.example.com/installer.exe', 'https://good.example.com/installer.exe'],
    },
    source: 'cn',
    destination,
    fetchImpl: async (url) => {
      calls += 1;
      if (url === 'https://bad.example.com/installer.exe') {
        return { ok: false, status: 503 };
      }
      if (url.endsWith('.sha256')) {
        return { ok: true, status: 200, text: async () => digest };
      }
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(payload));
          controller.close();
        },
      });
      return {
        ok: true,
        status: 200,
        body: stream,
        headers: new Map([['content-length', String(payload.length)]]),
      };
    },
  });
  assert.deepEqual(fs.readFileSync(destination), payload);
  assert.equal(result.bytes, payload.length);
  assert.ok(calls >= 3);

  // Checksum mismatch removes the file and fails.
  const destination2 = path.join(dir, 'installer2.exe');
  await assert.rejects(
    () =>
      downloadUpdate({
        info: {
          tag: 'v1.5.0',
          version: '1.5.0',
          exe: { name: 'installer2.exe', url: 'https://example.com/installer2.exe', size: payload.length },
          checksum: { name: 'x.sha256', url: 'https://example.com/x.sha256' },
          mirrorUrls: [],
        },
        source: 'github',
        destination: destination2,
        fetchImpl: async (url) => {
          if (url.endsWith('.sha256')) {
            return { ok: true, status: 200, text: async () => '0'.repeat(64) };
          }
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(payload));
              controller.close();
            },
          });
          return { ok: true, status: 200, body: stream, headers: new Map() };
        },
      }),
    /校验失败/,
  );
  assert.equal(fs.existsSync(destination2), false);
});
