import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import {
  clearLoginSecret,
  DOCK_DEFAULT,
  loadAddresses,
  loadDesktopMode,
  loadDockHeight,
  loadLoginSecret,
  loadSelectedId,
  makeId,
  normalizeLoginSecretInput,
  normalizeUrl,
  saveAddresses,
  saveDesktopMode,
  saveDockHeight,
  saveLoginSecret,
  saveSelectedId,
  type LoginSecret,
  type WebAddress,
} from '@/src/storage';
import { useTheme } from '@/src/theme';
import { checkForUpdate } from '@/src/updater';
import { useImePadding } from '@/src/useImePadding';
import { addBlobDownload, DOWNLOAD_HOOK, listDownloads, type DownloadItem } from '@/modules/dsh-downloads';
import { clearDshCookies } from '@/modules/dsh-session';
import { NAV_BRIDGE_SCRIPT, REFRESH_PRELOAD_SCRIPT } from '@/src/dshNavBridge';
import { loginBridgeScript, loginConfigJs } from '@/src/dshLoginBridge';
import { DESKTOP_UA, DESKTOP_VIEWPORT_SCRIPT } from '@/src/desktopMode';
import { RUN_NOTIFY_SCRIPT } from '@/src/runNotifyBridge';
import { notifyRunComplete, prepareRunNotifications } from '@/src/runNotifications';
import { AddAddressSheet } from '@/src/ui/AddAddressSheet';
import { BottomBar } from '@/src/ui/BottomBar';
import { ConnectSheet } from '@/src/ui/ConnectSheet';
import { DockSheet } from '@/src/ui/DockSheet';
import { DownloadsSheet } from '@/src/ui/DownloadsSheet';
import { LoginSheet } from '@/src/ui/LoginSheet';
import { MenuSheet } from '@/src/ui/MenuSheet';
import { PasswordField } from '@/src/ui/PasswordField';
import { SettingsSheet } from '@/src/ui/SettingsSheet';
import { AppearanceSheet } from '@/src/ui/AppearanceSheet';
import { UpdateSheet } from '@/src/ui/UpdateSheet';

type SheetName = 'dock' | 'menu' | 'update' | 'settings' | 'appearance' | 'login' | 'connect' | 'add' | 'downloads' | null;

function parentSheet(current: Exclude<SheetName, null>): SheetName {
  switch (current) {
    case 'settings':
    case 'appearance':
    case 'update':
      return 'menu';
    case 'connect':
      return 'settings';
    case 'downloads':
      return 'menu';
    case 'login':
      return 'settings';
    case 'add':
      return 'connect';
    case 'dock':
      return 'menu';
    default:
      return null;
  }
}

function backgroundScript(color: string): string {
  const c = JSON.stringify(color);
  return `(function(){try{var id='dsh-phone-bg-style';window.__dshPhoneBackground=${c};function apply(){if(document.getElementById(id))return true;var p=document.head||document.documentElement;if(!p)return false;var s=document.createElement('style');s.id=id;s.textContent='html,body{background-color:'+${c}+';}';p.appendChild(s);return true;}if(!apply()){var t=window.setInterval(function(){if(apply())window.clearInterval(t);},5);window.setTimeout(function(){window.clearInterval(t);},3000);}}catch(e){}})();\n;`;
}

export default function HomeScreen() {
  const { colors, ready: themeReady } = useTheme();
  const insets = useSafeAreaInsets();
  const { keyboardVisible, imePadding } = useImePadding();
  const webRef = useRef<WebView>(null);
  const inputRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const lastBackRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const splashHiddenRef = useRef(false);
  const launchTokenRef = useRef(`launch-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  const downloadStatusesRef = useRef<Map<string, DownloadItem['status']> | null>(null);
  const [addresses, setAddresses] = useState<WebAddress[]>([]);
  const [current, setCurrent] = useState<WebAddress | null>(null);
  const [input, setInput] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canDshBack, setCanDshBack] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [dockHeight, setDockHeight] = useState(DOCK_DEFAULT);
  const [desktopMode, setDesktopMode] = useState(false);
  const [loginSecret, setLoginSecret] = useState<LoginSecret | null>(null);
  const [logoutSeq, setLogoutSeq] = useState(0);

  useEffect(() => {
    void (async () => {
      const [list, selectedId, savedDock, savedDesktop] = await Promise.all([
        loadAddresses(),
        loadSelectedId(),
        loadDockHeight(),
        loadDesktopMode(),
      ]);
      const found = list.find((item) => item.id === selectedId) ?? list[0] ?? null;
      const savedSecret = found ? await loadLoginSecret(found.id) : null;
      setAddresses(list);
      setCurrent(found);
      setInput(found?.url ?? '');
      setDockHeight(savedDock);
      setDesktopMode(savedDesktop);
      setLoginSecret(savedSecret);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (current) void prepareRunNotifications();
  }, [current]);

  const changeDockHeight = useCallback((height: number) => {
    setDockHeight(height);
    void saveDockHeight(height);
  }, []);

  const toggleDesktopMode = useCallback(() => {
    setDesktopMode((previous) => {
      const next = !previous;
      void saveDesktopMode(next);
      return next;
    });
    setCanGoBack(false);
    setCanDshBack(false);
    setSheet(null);
  }, []);

  const refreshPage = useCallback(() => {
    setCanDshBack(false);
    setSheet(null);
    setLoading(true);
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      revealTimerRef.current = null;
      webRef.current?.injectJavaScript(
        'window.__dshPhoneForceReveal && window.__dshPhoneForceReveal(); true;',
      );
      setLoading(false);
    }, 15000);
    webRef.current?.injectJavaScript(
      'window.__dshPhoneRefresh ? window.__dshPhoneRefresh() : window.location.reload(); true;',
    );
  }, []);

  const clearRevealTimer = useCallback(() => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const armRevealFallback = useCallback((delay = 10000) => {
    if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      revealTimerRef.current = null;
      webRef.current?.injectJavaScript(
        'window.__dshPhoneForceReveal && window.__dshPhoneForceReveal(); true;',
      );
      setLoading(false);
    }, delay);
  }, []);

  const currentUrl = current?.url ?? '';

  const hideSplash = useCallback(() => {
    if (splashHiddenRef.current) return;
    splashHiddenRef.current = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void SplashScreen.hideAsync().catch(() => undefined);
      });
    });
  }, []);

  const handleRootLayout = useCallback(() => {
    if (!ready || !themeReady) return;
    hideSplash();
  }, [ready, themeReady, hideSplash]);

  useEffect(() => {
    if (!ready || !themeReady) return;
    // Safety net only: the intended path is the fresh root View's onLayout
    // (its key changes when moving from boot -> setup/home). A long fallback
    // prevents hiding the splash before the first real screen has painted.
    const timer = setTimeout(hideSplash, 1500);
    return () => clearTimeout(timer);
  }, [ready, themeReady, hideSplash]);

  useEffect(() => clearRevealTimer, [clearRevealTimer]);
  useEffect(() => {
    if (!ready || !current || Platform.OS !== 'android') return;

    let active = true;
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const list = await listDownloads();
        if (!active) return;
        const previous = downloadStatusesRef.current;
        const next = new Map<string, DownloadItem['status']>();
        for (const item of list) next.set(item.key, item.status);
        downloadStatusesRef.current = next;
        if (!previous) return;
        for (const item of list) {
          if (item.status === 'successful' && previous.get(item.key) !== 'successful') {
            ToastAndroid.show(`下载成功：${item.name}`, ToastAndroid.LONG);
          }
        }
      } catch {
        // Download polling must never interrupt the WebView.
      } finally {
        checking = false;
      }
    };

    void check();
    const timer = setInterval(() => {
      void check();
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [ready, current]);


  useEffect(() => {
    if (!current) return;
    setLoading(true);
  }, [current?.id, current?.url, desktopMode]);

  useEffect(() => {
    if (!ready || !themeReady || current) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [current, ready, themeReady]);

  useEffect(() => {
    if (!ready || !currentUrl) return;
    let active = true;
    void (async () => {
      try {
        const update = await checkForUpdate();
        if (active) setHasUpdate(!!update);
      } catch {
        // 静默失败，不打扰用户
      }
    })();
    return () => {
      active = false;
    };
  }, [ready, currentUrl]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sheet) {
          setSheet(parentSheet(sheet));
          return true;
        }
        if (canDshBack) {
          webRef.current?.injectJavaScript(
            'window.__dshGoBack && window.__dshGoBack(); true;',
          );
          return true;
        }
        if (webRef.current && canGoBack) {
          webRef.current.goBack();
          return true;
        }
        const now = Date.now();
        if (now - lastBackRef.current < 2000) {
          lastBackRef.current = 0;
          BackHandler.exitApp();
          return true;
        }
        lastBackRef.current = now;
        ToastAndroid.show('再按一次退出应用', ToastAndroid.SHORT);
        return true;
      });
      return () => subscription.remove();
    }, [sheet, canGoBack, canDshBack]),
  );

  const persist = useCallback(async (list: WebAddress[], selected: WebAddress) => {
    setAddresses(list);
    setCurrent(selected);
    setInput(selected.url);
    setLoading(true);
    setCanGoBack(false);
    const savedSecret = await loadLoginSecret(selected.id);
    setLoginSecret(savedSecret);
    await Promise.all([saveAddresses(list), saveSelectedId(selected.id)]);
  }, []);

  const addFirst = useCallback(async () => {
    const url = normalizeUrl(input);
    if (!url) {
      Alert.alert('地址无效', '请输入完整网址，例如 https://deepseek.example.com');
      return;
    }
    let hostname = url;
    try {
      hostname = new URL(url).hostname;
    } catch {
      // Keep the raw URL as the name.
    }
    const item: WebAddress = {
      id: makeId(),
      name: name.trim() || hostname,
      url,
    };
    if (password.trim()) {
      await saveLoginSecret(item.id, {
        password: normalizeLoginSecretInput(password),
      });
    }
    await persist([item], item);
    setName('');
    setPassword('');
  }, [input, name, password, persist]);

  const selectAddress = useCallback(async (item: WebAddress) => {
    setCurrent(item);
    setInput(item.url);
    setLoading(true);
    setCanGoBack(false);
    setCanDshBack(false);
    setSheet(null);
    await saveSelectedId(item.id);
    setLoginSecret(await loadLoginSecret(item.id));
  }, []);

  const removeAddress = useCallback(
    async (id: string) => {
      const next = addresses.filter((item) => item.id !== id);
      setAddresses(next);
      await saveAddresses(next);
      await clearLoginSecret(id);
      if (current?.id === id) {
        const fallback = next[0] ?? null;
        setCurrent(fallback);
        setInput(fallback?.url ?? '');
        setSheet(null);
        setCanDshBack(false);
        setLoginSecret(fallback ? await loadLoginSecret(fallback.id) : null);
        if (fallback) await saveSelectedId(fallback.id);
      }
    },
    [addresses, current],
  );

  const addAddress = useCallback(
    async (url: string, addressName: string, addressPassword: string) => {
      let hostname = url;
      try {
        hostname = new URL(url).hostname;
      } catch {
        // Keep the raw URL as the name.
      }
      const item: WebAddress = { id: makeId(), name: addressName || hostname, url };
      if (addressPassword.trim()) {
        await saveLoginSecret(item.id, {
          password: normalizeLoginSecretInput(addressPassword),
        });
      }
      await persist([...addresses, item], item);
      setSheet(null);
    },
    [addresses, persist],
  );

  const confirmLogout = useCallback(() => {
    if (!current) return;
    const target = current;
    Alert.alert(
      '退出登录',
      '会退出当前 DSH 地址的登录状态，并清除本机保存的自动登录密码；已保存的地址不会删除。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '退出登录',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await clearDshCookies(target.url).catch(() => false);
              await clearLoginSecret(target.id).catch(() => undefined);
              setLoginSecret(null);
              setSheet(null);
              setLoading(true);
              setCanGoBack(false);
              setCanDshBack(false);
              armRevealFallback(15000);
              setLogoutSeq((value) => value + 1);
            })();
          },
        },
      ],
    );
  }, [current, armRevealFallback]);

  const saveLogin = useCallback(
    async (password: string | null, username: string) => {
      if (!current) return;
      const trimmedUsername = username.trim();
      let secret: LoginSecret;
      if (password === null) {
        if (!loginSecret) return;
        secret = {
          password: loginSecret.password,
          username: trimmedUsername || undefined,
        };
      } else {
        secret = {
          password: normalizeLoginSecretInput(password),
          username: trimmedUsername || undefined,
        };
      }
      await saveLoginSecret(current.id, secret);
      setLoginSecret(secret);
      setSheet('settings');
      webRef.current?.injectJavaScript(loginConfigJs(secret));
    },
    [current, loginSecret],
  );

  const clearLogin = useCallback(async () => {
    if (!current) return;
    await clearLoginSecret(current.id);
    setLoginSecret(null);
    setSheet('settings');
    webRef.current?.injectJavaScript(loginConfigJs(null));
  }, [current]);

  const handleShouldStart = useCallback((request: WebViewNavigation) => {
    const url = request.url;
    if (/^https?:\/\//i.test(url)) return true;
    Linking.openURL(url).catch(() => undefined);
    return false;
  }, []);

  const handleMessage = useCallback((event: { nativeEvent: { data: string } }) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        name?: string;
        mime?: string;
        data?: string;
        open?: boolean;
        canBack?: boolean;
        sessionId?: string;
        turn?: number;
        failed?: boolean;
      };
      if (payload.type === 'DSH_DOWNLOAD_BLOB' && payload.data) {
        void addBlobDownload(
          payload.name || 'download',
          payload.mime || 'application/octet-stream',
          payload.data,
        );
      } else if (payload.type === 'DSH_NAV_STATE') {
        setCanDshBack(payload.canBack === true);
      } else if (payload.type === 'DSH_RESTORE_DONE') {
        clearRevealTimer();
        setLoading(false);
      } else if (payload.type === 'DSH_RUN_COMPLETE') {
        if (!(AppState.currentState === 'active' && sheet !== null)) {
          void notifyRunComplete(payload.failed === true);
        }
      }
    } catch {
      // Ignore non-JSON messages from the page.
    }
  }, [clearRevealTimer, sheet]);

  if (!ready) {
    return (
      <View
        key="boot"
        style={[styles.center, { backgroundColor: colors.web }]}
        onLayout={handleRootLayout}
      />
    );
  }

  if (!current) {
    return (
      <View
        key="setup"
        style={[styles.root, { backgroundColor: colors.shell, paddingBottom: imePadding }]}
        onLayout={handleRootLayout}
      >
        <View style={{ height: insets.top }} />
        <ScrollView
          contentContainerStyle={styles.setupContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.title, { color: colors.text }]}>DSH</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            输入你的 DSH Web 地址，连接你的 DSH
          </Text>
          <TextInput
            ref={inputRef}
            style={[
              styles.setupInput,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
            ]}
            placeholder="https://your-dsh.example.com"
            placeholderTextColor={colors.muted}
            value={input}
            onChangeText={setInput}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="next"
            onSubmitEditing={() => nameRef.current?.focus()}
          />
          <TextInput
            ref={nameRef}
            style={[
              styles.setupInput,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
            ]}
            placeholder="名称（可选）"
            placeholderTextColor={colors.muted}
            value={name}
            onChangeText={setName}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <PasswordField
            inputRef={passwordRef}
            value={password}
            onChangeText={setPassword}
            placeholder="登录密码 / 登录令牌（可选）"
            returnKeyType="done"
            onSubmitEditing={() => void addFirst()}
          />
          <Pressable
            onPress={() => void addFirst()}
            style={({ pressed }) => [
              styles.primaryButton,
              { backgroundColor: colors.accent2 },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.primaryButtonText, { color: colors.onAccent }]}>保存并连接</Text>
          </Pressable>
          <Text style={[styles.setupHint, { color: colors.muted }]}>
            支持局域网 / 公网 / 反向代理（http:// 或 https://）
          </Text>
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      key="home"
      style={[styles.root, { backgroundColor: colors.shell, paddingBottom: imePadding }]}
      onLayout={handleRootLayout}
    >
      <View style={{ height: insets.top }} />
      <View style={[styles.webContainer, { backgroundColor: colors.web }]}>
        <WebView
          key={`${current.id}|${current.url}|${desktopMode ? 'desktop' : 'mobile'}|${logoutSeq}`}
          ref={webRef}
          source={{ uri: current.url }}
          userAgent={desktopMode ? DESKTOP_UA : undefined}
          injectedJavaScriptBeforeContentLoaded={`${backgroundScript(colors.web)}window.__DSH_PHONE_LAUNCH_TOKEN=${JSON.stringify(launchTokenRef.current)};\n;${loginBridgeScript(loginSecret)}${
            desktopMode ? `\n;${DESKTOP_VIEWPORT_SCRIPT}` : ''
          }\n;${REFRESH_PRELOAD_SCRIPT}\n;${RUN_NOTIFY_SCRIPT}`}
          style={[styles.webview, { backgroundColor: colors.web }]}
          javaScriptEnabled
          domStorageEnabled
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          onLoadStart={() => {
            setLoading(true);
            setCanDshBack(false);
            armRevealFallback(15000);
          }}
          onLoadEnd={() => armRevealFallback(10000)}
          onNavigationStateChange={(state) => setCanGoBack(state.canGoBack)}
          onShouldStartLoadWithRequest={handleShouldStart}
          injectedJavaScript={`${DOWNLOAD_HOOK}\n;${NAV_BRIDGE_SCRIPT}`}
          onMessage={handleMessage}
          bounces={false}
          overScrollMode="never"
        />
        {loading ? (
          <View style={[styles.loadingOverlay, { backgroundColor: colors.web }]} pointerEvents="none">
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
      </View>

      {!keyboardVisible ? (
        <BottomBar
          hasUpdate={hasUpdate}
          height={dockHeight}
          onRefresh={refreshPage}
          onMenu={() => setSheet('menu')}
        />
      ) : null}

      {sheet === 'menu' ? (
        <MenuSheet
          hasUpdate={hasUpdate}
          onClose={() => setSheet(null)}
          bottomInset={imePadding}
          onOpenSettings={() => setSheet('settings')}
          onOpenAppearance={() => setSheet('appearance')}
          onOpenUpdate={() => setSheet('update')}
          onOpenDownloads={() => setSheet('downloads')}
          onOpenDock={() => setSheet('dock')}
          desktopMode={desktopMode}
          onToggleDesktop={toggleDesktopMode}
        />
      ) : null}

      {sheet === 'dock' ? (
        <DockSheet
          height={dockHeight}
          onChange={changeDockHeight}
          onClose={() => setSheet('menu')}
          bottomInset={imePadding}
        />
      ) : null}

      {sheet === 'update' ? (
        <UpdateSheet
          onClose={() => setSheet('menu')}
          bottomInset={imePadding}
          onHasUpdateChange={setHasUpdate}
        />
      ) : null}

      {sheet === 'settings' ? (
        <SettingsSheet
          current={current}
          onClose={() => setSheet('menu')}
          bottomInset={imePadding}
          onOpenConnect={() => setSheet('connect')}
          hasLoginSecret={loginSecret !== null}
          onOpenLogin={() => setSheet('login')}
          onLogout={confirmLogout}
        />
      ) : null}

      {sheet === 'appearance' ? (
        <AppearanceSheet onClose={() => setSheet('menu')} bottomInset={imePadding} />
      ) : null}

      {sheet === 'login' ? (
        <LoginSheet
          onClose={() => setSheet('settings')}
          bottomInset={imePadding}
          saved={loginSecret !== null}
          savedUsername={loginSecret?.username}
          onSave={(password, username) => void saveLogin(password, username)}
          onClear={() => void clearLogin()}
        />
      ) : null}

      {sheet === 'downloads' ? (
        <DownloadsSheet onClose={() => setSheet('menu')} bottomInset={imePadding} />
      ) : null}

      {sheet === 'connect' ? (
        <ConnectSheet
          addresses={addresses}
          currentId={current.id}
          onClose={() => setSheet('settings')}
          bottomInset={imePadding}
          onSelect={(item) => void selectAddress(item)}
          onRemove={(id) => void removeAddress(id)}
          onAdd={() => setSheet('add')}
        />
      ) : null}

      {sheet === 'add' ? (
        <AddAddressSheet
          onClose={() => setSheet('connect')}
          bottomInset={imePadding}
          onSave={(url, addressName, addressPassword) =>
            void addAddress(url, addressName, addressPassword)
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  setupContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  title: { fontSize: 30, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, marginBottom: 24, lineHeight: 20, textAlign: 'center' },
  setupInput: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  primaryButton: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: { fontSize: 16, fontWeight: '700' },
  setupHint: { fontSize: 12, textAlign: 'center', marginTop: 14 },
  webContainer: { flex: 1, position: 'relative' },
  webview: { flex: 1 },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
