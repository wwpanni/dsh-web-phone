import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type DownloadStatus = 'pending' | 'running' | 'paused' | 'successful' | 'failed';

export type DownloadItem = {
  key: string;
  kind: 'native' | 'local';
  id: string;
  name: string;
  mimeType: string;
  totalBytes: number;
  downloadedBytes: number;
  status: DownloadStatus;
  progress: number;
  date: number;
  localUri: string | null;
  reason: number;
};

type NativeDownload = {
  id: number;
  name: string;
  description: string;
  uri: string;
  mimeType: string;
  localUri: string;
  status: number;
  reason: number;
  totalBytes: number;
  downloadedBytes: number;
  lastModified: number;
};

type NativeDownloadsModule = {
  list(): Promise<string>;
  open(id: number, mimeType: string): Promise<boolean>;
  remove(id: number): Promise<boolean>;
};

type LocalRecord = {
  id: string;
  name: string;
  mimeType: string;
  uri: string;
  size: number;
  date: number;
};

const nativeModule: NativeDownloadsModule | null =
  Platform.OS === 'android'
    ? (requireOptionalNativeModule('DshDownloads') as NativeDownloadsModule | null)
    : null;

function statusOf(code: number): DownloadStatus {
  switch (code) {
    case 1:
      return 'pending';
    case 2:
      return 'running';
    case 3:
      return 'paused';
    case 4:
      return 'successful';
    default:
      return 'failed';
  }
}

function safeName(input: string): string {
  const trimmed = input.trim().replace(/[\\/:*?"<>|]/g, '_');
  return trimmed || 'download';
}

function nameFromUri(uri: string): string {
  if (!uri) return '未命名文件';
  try {
    const clean = uri.split('?')[0].split('#')[0];
    const part = clean.substring(clean.lastIndexOf('/') + 1);
    return part ? decodeURIComponent(part) : clean;
  } catch {
    return '未命名文件';
  }
}

function extensionForMime(mime: string): string {
  switch (mime) {
    case 'application/pdf':
      return '.pdf';
    case 'application/zip':
      return '.zip';
    case 'application/json':
      return '.json';
    case 'text/plain':
      return '.txt';
    case 'text/markdown':
      return '.md';
    case 'text/html':
      return '.html';
    case 'text/csv':
      return '.csv';
    case 'image/png':
      return '.png';
    case 'image/jpeg':
      return '.jpg';
    case 'image/gif':
      return '.gif';
    case 'image/webp':
      return '.webp';
    default:
      return '.bin';
  }
}

function withExtension(name: string, mime: string): string {
  if (/\.[a-z0-9]{1,8}$/i.test(name)) return name;
  return `${name}${extensionForMime(mime)}`;
}

function storageDir(): string | null {
  return FileSystem.documentDirectory ? `${FileSystem.documentDirectory}dsh-downloads/` : null;
}

async function ensureDir(): Promise<string | null> {
  const dir = storageDir();
  if (!dir) return null;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function loadLocalRecords(): Promise<LocalRecord[]> {
  const dir = storageDir();
  if (!dir) return [];
  try {
    const raw = await FileSystem.readAsStringAsync(`${dir}records.json`);
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalRecord =>
        !!item &&
        typeof (item as LocalRecord).id === 'string' &&
        typeof (item as LocalRecord).name === 'string' &&
        typeof (item as LocalRecord).uri === 'string',
    );
  } catch {
    return [];
  }
}

async function saveLocalRecords(list: LocalRecord[]): Promise<void> {
  const dir = await ensureDir();
  if (!dir) return;
  await FileSystem.writeAsStringAsync(`${dir}records.json`, JSON.stringify(list));
}

export async function addBlobDownload(
  name: string,
  mime: string,
  dataUrl: string,
): Promise<DownloadItem | null> {
  const match = /^data:([^;,]*)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  const type = (mime || match[1] || 'application/octet-stream').trim() || 'application/octet-stream';
  const base64 = match[2] ? match[3] : '';
  if (!base64) return null;
  const dir = await ensureDir();
  if (!dir) return null;
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const displayName = withExtension(safeName(name), type);
  const uri = `${dir}${id}-${displayName}`;
  await FileSystem.writeAsStringAsync(uri, base64.replace(/\s/g, ''), {
    encoding: FileSystem.EncodingType.Base64,
  });
  const size = Math.floor((base64.replace(/\s/g, '').length * 3) / 4);
  const record: LocalRecord = {
    id,
    name: displayName,
    mimeType: type,
    uri,
    size,
    date: Date.now(),
  };
  const list = await loadLocalRecords();
  list.unshift(record);
  await saveLocalRecords(list);
  return {
    key: `local:${record.id}`,
    kind: 'local',
    id: record.id,
    name: record.name,
    mimeType: record.mimeType,
    totalBytes: record.size,
    downloadedBytes: record.size,
    status: 'successful',
    progress: 1,
    date: record.date,
    localUri: record.uri,
    reason: 0,
  };
}

export async function listDownloads(): Promise<DownloadItem[]> {
  const items: DownloadItem[] = [];

  if (nativeModule) {
    try {
      const raw = await nativeModule.list();
      const parsed = JSON.parse(raw) as NativeDownload[];
      for (const item of parsed) {
        const status = statusOf(item.status);
        const name =
          withExtension(
            safeName(item.name || item.description || nameFromUri(item.uri)),
            item.mimeType || '',
          );
        items.push({
          key: `native:${item.id}`,
          kind: 'native',
          id: String(item.id),
          name,
          mimeType: item.mimeType || '',
          totalBytes: item.totalBytes,
          downloadedBytes: item.downloadedBytes,
          status,
          progress:
            item.totalBytes > 0
              ? Math.max(0, Math.min(1, item.downloadedBytes / item.totalBytes))
              : status === 'successful'
                ? 1
                : 0,
          date: item.lastModified || 0,
          localUri: item.localUri || null,
          reason: item.reason || 0,
        });
      }
    } catch {
      // Ignore native query failures and still return local downloads.
    }
  }

  const local = await loadLocalRecords();
  for (const record of local) {
    items.push({
      key: `local:${record.id}`,
      kind: 'local',
      id: record.id,
      name: record.name,
      mimeType: record.mimeType,
      totalBytes: record.size,
      downloadedBytes: record.size,
      status: 'successful',
      progress: 1,
      date: record.date,
      localUri: record.uri,
      reason: 0,
    });
  }

  return items.sort((a, b) => b.date - a.date);
}

export async function openDownload(item: DownloadItem): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (item.kind === 'native') {
      if (!nativeModule) return false;
      return await nativeModule.open(Number(item.id), item.mimeType);
    }
    if (!item.localUri) return false;
    const contentUri = await FileSystem.getContentUriAsync(item.localUri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: item.mimeType || '*/*',
      flags: 1,
    });
    return true;
  } catch {
    return false;
  }
}

export async function removeDownload(item: DownloadItem): Promise<boolean> {
  try {
    if (item.kind === 'native') {
      if (!nativeModule) return false;
      return await nativeModule.remove(Number(item.id));
    }
    if (item.localUri) {
      await FileSystem.deleteAsync(item.localUri, { idempotent: true });
    }
    const list = await loadLocalRecords();
    await saveLocalRecords(list.filter((record) => record.id !== item.id));
    return true;
  } catch {
    return false;
  }
}

export async function clearDownloads(): Promise<void> {
  if (nativeModule) {
    try {
      const raw = await nativeModule.list();
      const parsed = JSON.parse(raw) as NativeDownload[];
      for (const item of parsed) {
        await nativeModule.remove(item.id);
      }
    } catch {
      // Ignore native errors.
    }
  }
  const local = await loadLocalRecords();
  for (const record of local) {
    await FileSystem.deleteAsync(record.uri, { idempotent: true }).catch(() => undefined);
  }
  await saveLocalRecords([]);
}

export function formatDownloadBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const DOWNLOAD_HOOK = `(function () {
  if (window.__dshDownloadHook) return;
  window.__dshDownloadHook = true;
  function post(obj) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    try {
      var node = e.target;
      while (node && node !== document && !(node.tagName === 'A' && node.getAttribute && node.getAttribute('href'))) {
        node = node.parentNode;
      }
      if (!node || node === document) return;
      var href = node.href || node.getAttribute('href') || '';
      if (/^(blob:|data:)/i.test(href)) {
        e.preventDefault();
        e.stopPropagation();
        var name = node.getAttribute('download') || 'download';
        fetch(href)
          .then(function (r) { return r.blob(); })
          .then(function (b) {
            var reader = new FileReader();
            reader.onload = function () {
              post({ type: 'DSH_DOWNLOAD_BLOB', name: name, mime: b.type || 'application/octet-stream', data: reader.result });
            };
            reader.readAsDataURL(b);
          })
          .catch(function () {});
      }
    } catch (err) {}
  }, true);
})();`;
