'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const REPO = 'wwpanni/dsh-web-phone';
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;

/** 国内 GitHub 加速前缀，按顺序尝试（与手机端保持一致）。 */
const CN_MIRROR_PREFIXES = ['https://git.6666519.xyz/'];

const REQUEST_HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'dsh-web-phone-desktop',
};

function parseVersion(input) {
  return String(input || '')
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((part) => Number.parseInt(part, 10));
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Strip Markdown markup so release notes look clean in a native dialog. */
function formatReleaseNotes(raw) {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (/^(\*\*)?Full Changelog(\*\*)?[:\s]/i.test(trimmed)) return false;
      if (/^https?:\/\/github\.com\/[^\s]+\/compare\/[^\s]+$/i.test(trimmed)) return false;
      return true;
    })
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\s*[-*]\s+/, '• '),
    );
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return text || '暂无更新说明。';
}

function pickExeAsset(assets, portable = false) {
  const list = Array.isArray(assets) ? assets : [];
  if (portable) {
    return (
      list.find((asset) => /^dsh-web-phone-latest-portable\.exe$/i.test(asset.name || '')) ||
      list.find((asset) => /portable\.exe$/i.test(asset.name || '')) ||
      null
    );
  }
  return (
    list.find((asset) => /^dsh-web-phone-latest-setup\.exe$/i.test(asset.name || '')) ||
    list.find(
      (asset) =>
        /\.exe$/i.test(asset.name || '') &&
        !/\.blockmap$/i.test(asset.name || '') &&
        !/portable\.exe$/i.test(asset.name || ''),
    ) ||
    null
  );
}

/**
 * Query the latest GitHub release for a Windows installer.
 * @param {object} options
 * @param {string} options.currentVersion
 * @param {boolean} [options.portable] whether this process is the portable build
 * @param {typeof fetch} [options.fetchImpl]
 * @returns {Promise<null | {
 *   tag: string, version: string, target: 'setup' | 'portable', notes: string, pageUrl: string,
 *   exe: { name: string, url: string, size: number },
 *   checksum: { name: string, url: string } | null,
 *   mirrorUrls: string[]
 * }>}
 */
async function checkForUpdate({ currentVersion, portable = false, fetchImpl = fetch }) {
  const response = await fetchImpl(RELEASE_API, {
    headers: REQUEST_HEADERS,
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
  });
  if (!response.ok) {
    throw new Error(`检查更新失败（HTTP ${response.status}）`);
  }
  const release = await response.json();
  if (!release || !release.tag_name) throw new Error('检查更新失败：Release 数据无效');
  if (!isNewer(release.tag_name, currentVersion)) return null;

  const exe = pickExeAsset(release.assets, portable);
  if (!exe || !exe.browser_download_url) {
    throw new Error(portable ? '最新 Release 中没有找到 Windows 便携版' : '最新 Release 中没有找到 Windows 安装包');
  }
  const checksumAsset = (release.assets || []).find(
    (asset) =>
      asset.name === `${exe.name}.sha256` ||
      asset.name === (portable ? 'dsh-web-phone-latest-portable.exe.sha256' : 'dsh-web-phone-latest-setup.exe.sha256'),
  );
  const checksum =
    checksumAsset && checksumAsset.browser_download_url
      ? { name: checksumAsset.name, url: checksumAsset.browser_download_url }
      : null;

  return {
    tag: release.tag_name,
    version: String(release.tag_name).replace(/^v/i, ''),
    target: portable ? 'portable' : 'setup',
    notes: formatReleaseNotes(release.body),
    pageUrl: release.html_url || `https://github.com/${REPO}/releases/latest`,
    exe: {
      name: exe.name,
      url: exe.browser_download_url,
      size: Number(exe.size) || 0,
    },
    checksum,
    mirrorUrls: CN_MIRROR_PREFIXES.map((prefix) => `${prefix}${exe.browser_download_url}`),
  };
}

async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

async function downloadOnce({ url, destination, fetchImpl, onProgress, signal }) {
  const response = await fetchImpl(url, {
    headers: { 'User-Agent': REQUEST_HEADERS['User-Agent'] },
    signal,
  });
  if (!response.ok || !response.body) {
    throw new Error(`下载失败（HTTP ${response.status}）`);
  }
  const total = Number(response.headers.get('content-length')) || 0;
  const temp = `${destination}.part`;
  let received = 0;
  let lastReported = 0;
  const counter = new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      const now = Date.now();
      if (now - lastReported >= 150) {
        lastReported = now;
        onProgress({ received, total, percent: total ? Math.min(1, received / total) : 0 });
      }
      callback(null, chunk);
    },
  });
  await fs.promises.mkdir(path.dirname(destination), { recursive: true });
  try {
    await pipeline(Readable.fromWeb(response.body), counter, fs.createWriteStream(temp), { signal });
    await fs.promises.rename(temp, destination);
    onProgress({ received, total: total || received, percent: 1 });
    return { path: destination, bytes: received, total: total || received };
  } catch (error) {
    await fs.promises.rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

/**
 * Download the Windows installer, trying mirrors in order. Verifies the
 * optional SHA-256 checksum before reporting success.
 */
async function downloadUpdate({
  info,
  source = 'github',
  destination,
  fetchImpl = fetch,
  onProgress = () => undefined,
  onAttempt = () => undefined,
  signal,
}) {
  if (!info || !info.exe || !info.exe.url) throw new Error('没有可下载的更新');
  const urls = source === 'cn' ? [...(info.mirrorUrls || []), info.exe.url] : [info.exe.url];
  let lastError = null;

  for (let attempt = 0; attempt < urls.length; attempt += 1) {
    if (signal?.aborted) {
      const cancelled = new Error('下载已取消');
      cancelled.code = 'CANCELLED';
      throw cancelled;
    }
    onAttempt({ attempt: attempt + 1, total: urls.length, source });
    try {
      const result = await downloadOnce({
        url: urls[attempt],
        destination,
        fetchImpl,
        onProgress: (progress) => onProgress({ ...progress, attempt: attempt + 1, totalAttempts: urls.length }),
        signal,
      });
      if (info.checksum && info.checksum.url) {
        const checksumResponse = await fetchImpl(info.checksum.url, {
          headers: { 'User-Agent': REQUEST_HEADERS['User-Agent'] },
        });
        if (!checksumResponse.ok) throw new Error(`校验文件下载失败（HTTP ${checksumResponse.status}）`);
        const expected = (await checksumResponse.text()).trim().split(/\s+/)[0]?.toLowerCase();
        if (!expected) throw new Error('校验文件格式无效');
        const actual = await sha256File(destination);
        if (expected !== actual) {
          await fs.promises.rm(destination, { force: true }).catch(() => undefined);
          throw new Error('安装包校验失败，已删除下载文件');
        }
      }
      return result;
    } catch (error) {
      lastError = error;
      if (signal?.aborted || error?.code === 'CANCELLED') {
        const cancelled = new Error('下载已取消');
        cancelled.code = 'CANCELLED';
        throw cancelled;
      }
      await fs.promises.rm(destination, { force: true }).catch(() => undefined);
    }
  }
  throw lastError || new Error('下载更新失败');
}

module.exports = {
  REPO,
  RELEASE_API,
  CN_MIRROR_PREFIXES,
  parseVersion,
  isNewer,
  formatBytes,
  formatReleaseNotes,
  checkForUpdate,
  downloadUpdate,
};
