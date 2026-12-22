import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

const REPO = 'wwpanni/dsh-web-phone';
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;

/** 国内 GitHub 加速前缀，按顺序尝试。 */
const CN_MIRROR_PREFIXES = [
  'https://gh-proxy.com/',
  'https://ghfast.top/',
  'https://ghproxy.net/',
];

export type UpdateSource = 'github' | 'cn';

export type DownloadUpdateOptions = {
  source?: UpdateSource;
  onAttempt?: (attempt: number, total: number) => void;
};

type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size: number;
};

type GithubRelease = {
  tag_name: string;
  name?: string;
  body?: string;
  html_url: string;
  assets: ReleaseAsset[];
};

export type AppUpdate = {
  tag: string;
  notes: string;
  pageUrl: string;
  apkUrl: string;
  size: number;
};

function parseVersion(input: string): number[] {
  return input
    .replace(/^v/i, '')
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((part) => Number.parseInt(part, 10));
}

function isNewer(latest: string, current: string): boolean {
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

export function currentVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export function currentBuild(): string {
  return String(Constants.expoConfig?.android?.versionCode ?? 100);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatReleaseNotes(raw: string | null | undefined): string {
  const lines = (raw ?? '')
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

export async function checkForUpdate(): Promise<AppUpdate | null> {
  const response = await fetch(RELEASE_API, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dsh-web-phone',
    },
  });
  if (!response.ok) {
    throw new Error(`检查更新失败（HTTP ${response.status}）`);
  }

  const release = (await response.json()) as GithubRelease;
  if (!isNewer(release.tag_name, currentVersion())) {
    return null;
  }

  const apk =
    release.assets.find((asset) => asset.name === 'dsh-web-phone-latest.apk') ??
    release.assets.find((asset) => asset.name.endsWith('.apk') && !asset.name.endsWith('.sha256'));
  if (!apk) {
    throw new Error('最新 Release 中没有找到 APK 文件');
  }

  return {
    tag: release.tag_name,
    notes: formatReleaseNotes(release.body),
    pageUrl: release.html_url,
    apkUrl: apk.browser_download_url,
    size: apk.size,
  };
}

export async function downloadUpdate(
  update: AppUpdate,
  onProgress?: (percent: number) => void,
  options: DownloadUpdateOptions = {},
): Promise<string> {
  if (Platform.OS !== 'android') {
    throw new Error('当前平台不支持安装 APK');
  }
  if (!FileSystem.documentDirectory) {
    throw new Error('无法访问本机存储空间');
  }

  const localUri = `${FileSystem.documentDirectory}dsh-web-phone-update.apk`;
  const source = options.source ?? 'github';
  const urls =
    source === 'cn'
      ? CN_MIRROR_PREFIXES.map((prefix) => `${prefix}${update.apkUrl}`)
      : [update.apkUrl];

  let lastError: Error | null = null;
  for (let index = 0; index < urls.length; index += 1) {
    options.onAttempt?.(index + 1, urls.length);
    onProgress?.(0);
    try {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
      const task = FileSystem.createDownloadResumable(
        urls[index],
        localUri,
        {},
        (progress) => {
          const written = progress.totalBytesWritten;
          const total =
            progress.totalBytesExpectedToWrite > 0
              ? progress.totalBytesExpectedToWrite
              : update.size;
          onProgress?.(total > 0 ? Math.min(1, written / total) : 0);
        },
      );
      const result = await task.downloadAsync();
      if (!result) {
        throw new Error('下载已取消');
      }
      const info = await FileSystem.getInfoAsync(result.uri);
      if (
        update.size > 0 &&
        info.exists &&
        'size' in info &&
        typeof info.size === 'number' &&
        info.size !== update.size
      ) {
        throw new Error('下载文件大小与官方发布不一致');
      }
      return result.uri;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      await FileSystem.deleteAsync(localUri, { idempotent: true }).catch(() => undefined);
    }
  }
  if (source === 'cn') {
    throw new Error(
      `国内源下载失败（已尝试 ${urls.length} 个加速源）：${lastError?.message ?? '未知错误'}`,
    );
  }
  throw lastError ?? new Error('下载失败');
}

export async function installApk(localUri: string): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('当前平台不支持安装 APK');
  }
  const contentUri = await FileSystem.getContentUriAsync(localUri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1, // Intent.FLAG_GRANT_READ_URI_PERMISSION
  });
}
