import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

const REPO = 'wwpanni/dsh-web-phone';
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;

/** 国内 GitHub 加速前缀，按顺序尝试。 */
const CN_MIRROR_PREFIXES = [
  'https://git.6666519.xyz/',
];

export type UpdateSource = 'github' | 'cn';

export type UpdateDownloadState = 'downloading' | 'paused';

export type UpdateDownloadOptions = {
  source?: UpdateSource;
  onProgress?: (percent: number) => void;
  onAttempt?: (attempt: number, total: number) => void;
  onStateChange?: (state: UpdateDownloadState) => void;
};

export type UpdateDownloadController = {
  start: () => Promise<string>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  cancel: () => Promise<void>;
};

export class UpdateDownloadCancelledError extends Error {
  constructor() {
    super('下载已取消');
    this.name = 'UpdateDownloadCancelledError';
  }
}

export function isUpdateDownloadCancelled(error: unknown): boolean {
  return error instanceof UpdateDownloadCancelledError;
}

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

export function createUpdateDownload(
  update: AppUpdate,
  options: UpdateDownloadOptions = {},
): UpdateDownloadController {
  const source = options.source ?? 'github';
  const urls =
    source === 'cn'
      ? CN_MIRROR_PREFIXES.map((prefix) => `${prefix}${update.apkUrl}`)
      : [update.apkUrl];

  let localUri = '';
  let task: FileSystem.DownloadResumable | null = null;
  let state: 'idle' | 'downloading' | 'paused' | 'done' | 'cancelled' = 'idle';
  let pauseRequested = false;
  let cancelRequested = false;
  let resumeRequested = false;
  let resumeWaiters: Array<() => void> = [];
  let pausePromise: Promise<void> | null = null;
  let runPromise: Promise<string> | null = null;

  const setState = (next: 'downloading' | 'paused') => {
    if (state === next) return;
    state = next;
    options.onStateChange?.(next);
  };

  const waitForResume = (): Promise<void> => {
    if (resumeRequested) {
      resumeRequested = false;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      resumeWaiters.push(() => resolve());
    });
  };

  const signalResume = () => {
    if (resumeWaiters.length > 0) {
      const waiters = resumeWaiters;
      resumeWaiters = [];
      waiters.forEach((resolve) => resolve());
    } else {
      resumeRequested = true;
    }
  };

  const pause = async (): Promise<void> => {
    if (state !== 'downloading' || !task || cancelRequested) return;
    if (pausePromise) {
      await pausePromise;
      return;
    }
    pauseRequested = true;
    pausePromise = task
      .pauseAsync()
      .then(() => {
        if (!cancelRequested) setState('paused');
      })
      .catch((err: unknown) => {
        pauseRequested = false;
        throw err;
      })
      .finally(() => {
        pausePromise = null;
      });
    await pausePromise;
  };

  const resume = async (): Promise<void> => {
    if (state !== 'paused' || cancelRequested) return;
    if (pausePromise) await pausePromise.catch(() => undefined);
    if (state !== 'paused' || cancelRequested) return;
    signalResume();
  };

  const cancel = async (): Promise<void> => {
    if (cancelRequested) return;
    if (state === 'done' || state === 'cancelled') return;
    cancelRequested = true;
    pauseRequested = false;
    resumeRequested = false;
    signalResume();
    if (task) {
      await task.cancelAsync().catch(() => undefined);
    }
    if (state !== 'idle') state = 'cancelled';
    if (localUri) {
      await FileSystem.deleteAsync(localUri, { idempotent: true }).catch(() => undefined);
    }
  };

  const run = async (): Promise<string> => {
    if (cancelRequested) throw new UpdateDownloadCancelledError();
    if (Platform.OS !== 'android') {
      throw new Error('当前平台不支持安装 APK');
    }
    if (!FileSystem.documentDirectory) {
      throw new Error('无法访问本机存储空间');
    }
    localUri = `${FileSystem.documentDirectory}dsh-web-phone-update.apk`;
    setState('downloading');
    let lastError: Error | null = null;
    for (let index = 0; index < urls.length; index += 1) {
      if (cancelRequested) throw new UpdateDownloadCancelledError();
      options.onAttempt?.(index + 1, urls.length);
      options.onProgress?.(0);
      try {
        await FileSystem.deleteAsync(localUri, { idempotent: true });
        if (cancelRequested) throw new UpdateDownloadCancelledError();
        task = FileSystem.createDownloadResumable(
          urls[index],
          localUri,
          {},
          (progress) => {
            if (cancelRequested || state === 'paused') return;
            const written = progress.totalBytesWritten;
            const total =
              progress.totalBytesExpectedToWrite > 0
                ? progress.totalBytesExpectedToWrite
                : update.size;
            options.onProgress?.(total > 0 ? Math.min(1, written / total) : 0);
          },
        );
        let result = await task.downloadAsync();
        while (result === undefined) {
          if (cancelRequested) throw new UpdateDownloadCancelledError();
          if (!pauseRequested) throw new Error('下载已停止');
          setState('paused');
          await waitForResume();
          if (cancelRequested) throw new UpdateDownloadCancelledError();
          pauseRequested = false;
          setState('downloading');
          result = await task.resumeAsync();
        }
        if (cancelRequested) throw new UpdateDownloadCancelledError();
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
        state = 'done';
        return result.uri;
      } catch (err) {
        if (cancelRequested || isUpdateDownloadCancelled(err)) {
          throw new UpdateDownloadCancelledError();
        }
        lastError = err instanceof Error ? err : new Error(String(err));
        pauseRequested = false;
        task = null;
        await FileSystem.deleteAsync(localUri, { idempotent: true }).catch(() => undefined);
      }
    }
    if (source === 'cn') {
      throw new Error(
        `国内源下载失败（已尝试 ${urls.length} 个加速源）：${lastError?.message ?? '未知错误'}`,
      );
    }
    throw lastError ?? new Error('下载失败');
  };

  return {
    start: () => {
      if (!runPromise) runPromise = run();
      return runPromise;
    },
    pause,
    resume,
    cancel,
  };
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
