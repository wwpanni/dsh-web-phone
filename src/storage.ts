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
