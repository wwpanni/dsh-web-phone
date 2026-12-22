import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { loadThemeMode, saveThemeMode, type ThemeMode } from './storage';

export type ThemeColors = {
  shell: string;
  web: string;
  card: string;
  cardBorder: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  bar: string;
  barBorder: string;
  sheet: string;
  green: string;
  danger: string;
  dim: string;
  onAccent: string;
};

export const LIGHT_COLORS: ThemeColors = {
  shell: '#F2F3F6',
  web: '#FFFFFF',
  card: '#FFFFFF',
  cardBorder: '#E4E4E7',
  surface: '#FFFFFF',
  surface2: '#EEF0F5',
  border: '#E2E5EC',
  text: '#15171B',
  muted: '#6D7584',
  accent: '#5B5BF0',
  accent2: '#2563EB',
  bar: '#FFFFFF',
  barBorder: '#E2E5EC',
  sheet: '#FFFFFF',
  green: '#059669',
  danger: '#DC2626',
  dim: 'rgba(0, 0, 0, 0.28)',
  onAccent: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  shell: '#0E1014',
  web: '#151517',
  card: '#2B2B2E',
  cardBorder: '#3A3A3F',
  surface: '#1C1F26',
  surface2: '#252A34',
  border: '#2D323D',
  text: '#F2F4F8',
  muted: '#98A1B0',
  accent: '#7C6BFF',
  accent2: '#3B82F6',
  bar: '#181B21',
  barBorder: '#2B303A',
  sheet: '#15171C',
  green: '#34D399',
  danger: '#F87171',
  dim: 'rgba(0, 0, 0, 0.45)',
  onAccent: '#FFFFFF',
};

type ThemeContextValue = {
  mode: ThemeMode;
  scheme: 'light' | 'dark';
  isDark: boolean;
  ready: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  scheme: 'light',
  isDark: false,
  ready: false,
  colors: LIGHT_COLORS,
  setMode: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const stored = await loadThemeMode();
      if (active) {
        setModeState(stored);
        setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void saveThemeMode(next);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const scheme: 'light' | 'dark' =
      mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
    return {
      mode,
      scheme,
      isDark: scheme === 'dark',
      ready,
      colors: scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS,
      setMode,
    };
  }, [mode, ready, setMode, systemScheme]);

  useEffect(() => {
    // Keep the native window background in sync with the splash/web startup
    // color so no other color can show through between splash exit and paint.
    void SystemUI.setBackgroundColorAsync(value.colors.web).catch(() => undefined);
  }, [value.colors.web]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
