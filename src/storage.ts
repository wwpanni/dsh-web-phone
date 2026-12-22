import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type WebAddress = {
  id: string;
  name: string;
  url: string;
};

const ADDRESSES_KEY = 'dsh_web_phone_addresses_v1';
const SELECTED_KEY = 'dsh_web_phone_selected_v1';
const THEME_KEY = 'dsh_web_phone_theme_v1';
const DOCK_HEIGHT_KEY = 'dsh_web_phone_dock_height_v1';
const DESKTOP_MODE_KEY = 'dsh_web_phone_desktop_mode_v1';
const LOGIN_KEY_PREFIX = 'dsh_web_phone_login_v1_';

export const DOCK_MIN = 40;
export const DOCK_MAX = 72;
export const DOCK_DEFAULT = 46;
export const DOCK_STEP = 2;

export type ThemeMode = 'system' | 'light' | 'dark';

function webStorage(): Storage | undefined {
  return (globalThis as { localStorage?: Storage }).localStorage;
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return webStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      webStorage()?.setItem(key, value);
    } catch {
      // Ignore storage errors in the browser preview.
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      webStorage()?.removeItem(key);
    } catch {
      // Ignore storage errors in the browser preview.
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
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

export function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function loadAddresses(): Promise<WebAddress[]> {
  const raw = await getItem(ADDRESSES_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is WebAddress =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.url === 'string',
      )
      .map((item) => ({ id: item.id, name: item.name, url: item.url }));
  } catch {
    return [];
  }
}

export async function saveAddresses(list: WebAddress[]): Promise<void> {
  await setItem(ADDRESSES_KEY, JSON.stringify(list));
}

export async function loadSelectedId(): Promise<string | null> {
  return getItem(SELECTED_KEY);
}

export async function saveSelectedId(id: string): Promise<void> {
  await setItem(SELECTED_KEY, id);
}

export async function clearAll(): Promise<void> {
  await Promise.all([removeItem(ADDRESSES_KEY), removeItem(SELECTED_KEY)]);
}

export async function loadThemeMode(): Promise<ThemeMode> {
  const raw = await getItem(THEME_KEY);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  await setItem(THEME_KEY, mode);
}

export async function loadDockHeight(): Promise<number> {
  const raw = await getItem(DOCK_HEIGHT_KEY);
  const value = raw ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return DOCK_DEFAULT;
  return Math.min(DOCK_MAX, Math.max(DOCK_MIN, Math.round(value)));
}

export async function saveDockHeight(height: number): Promise<void> {
  await setItem(DOCK_HEIGHT_KEY, String(height));
}

export async function loadDesktopMode(): Promise<boolean> {
  const raw = await getItem(DESKTOP_MODE_KEY);
  return raw === '1';
}

export async function saveDesktopMode(enabled: boolean): Promise<void> {
  await setItem(DESKTOP_MODE_KEY, enabled ? '1' : '0');
}

export type LoginSecret = {
  /** Password or DSH login token. Stored only in the local secure store. */
  password: string;
  /** Optional username for login forms that ask for one. */
  username?: string;
};

function loginKey(addressId: string): string {
  return `${LOGIN_KEY_PREFIX}${addressId.replace(/[^A-Za-z0-9._-]/g, '_')}`;
}

export async function loadLoginSecret(addressId: string): Promise<LoginSecret | null> {
  const raw = await getItem(loginKey(addressId));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as { password?: unknown; username?: unknown };
    if (typeof record.password !== 'string' || !record.password) return null;
    return {
      password: record.password,
      username: typeof record.username === 'string' && record.username ? record.username : undefined,
    };
  } catch {
    return null;
  }
}

export async function saveLoginSecret(addressId: string, secret: LoginSecret): Promise<void> {
  await setItem(loginKey(addressId), JSON.stringify(secret));
}

export async function clearLoginSecret(addressId: string): Promise<void> {
  await removeItem(loginKey(addressId));
}

/**
 * Accept either a plain password/token or a DSH login link containing
 * `?token=xxx`, and reduce the link to the token like the DSH login page does.
 */
export function normalizeLoginSecretInput(input: string): string {
  const trimmed = input.trim();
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
