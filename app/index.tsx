import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { DSH_SETTINGS_BRIDGE } from '@/src/dshSettingsBridge';
import {
  loadAddresses,
  loadSelectedId,
  makeId,
  normalizeUrl,
  saveAddresses,
  saveSelectedId,
  type WebAddress,
} from '@/src/storage';
import { runUpdateFlow } from '@/src/updateFlow';

const EMPTY_NAV: WebViewNavigation = {
  canGoBack: false,
  canGoForward: false,
  loading: false,
  url: '',
  title: '',
  navigationType: 'other',
  lockIdentifier: 0,
};

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebView>(null);
  const [addresses, setAddresses] = useState<WebAddress[]>([]);
  const [current, setCurrent] = useState<WebAddress | null>(null);
  const [input, setInput] = useState('');
  const [name, setName] = useState('');
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showChrome, setShowChrome] = useState(false);
  const [nav, setNav] = useState<WebViewNavigation>(EMPTY_NAV);

  useEffect(() => {
    (async () => {
      const list = await loadAddresses();
      const selectedId = await loadSelectedId();
      const found = list.find((item) => item.id === selectedId) ?? list[0] ?? null;
      setAddresses(list);
      setCurrent(found);
      setInput(found?.url ?? '');
      setReady(true);
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (webRef.current && nav.canGoBack) {
          webRef.current.goBack();
          return true;
        }
        return false;
      });
      return () => subscription.remove();
    }, [nav.canGoBack]),
  );

  const persist = useCallback(async (list: WebAddress[], selected: WebAddress) => {
    setAddresses(list);
    setCurrent(selected);
    setInput(selected.url);
    setNav({ ...EMPTY_NAV, url: selected.url, loading: true });
    setLoading(true);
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
    await persist([item], item);
    setName('');
  }, [input, name, persist]);

  const go = useCallback(() => {
    const url = normalizeUrl(input);
    if (!url) {
      Alert.alert('地址无效', '请输入完整网址，例如 https://deepseek.example.com');
      return;
    }
    if (!current) {
      void addFirst();
      return;
    }
    if (url === current.url) {
      webRef.current?.reload();
      setLoading(true);
      return;
    }
    let hostname = url;
    try {
      hostname = new URL(url).hostname;
    } catch {
      // Keep the raw URL as the name.
    }
    const updated: WebAddress = { ...current, url, name: current.name || hostname };
    const list = addresses.map((item) => (item.id === updated.id ? updated : item));
    void persist(list, updated);
  }, [addFirst, addresses, current, input, persist]);

  const handleShouldStart = useCallback((request: WebViewNavigation) => {
    const url = request.url;
    if (/^https?:\/\//i.test(url)) return true;
    Linking.openURL(url).catch(() => undefined);
    return false;
  }, []);

  if (!ready) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  if (!current) {
    return (
      <SafeAreaView style={styles.setup}>
        <Text style={styles.title}>DSH Web 手机版</Text>
        <Text style={styles.subtitle}>输入你的 DSH Web 地址，像在电脑浏览器里一样使用。</Text>
        <TextInput
          style={styles.setupInput}
          placeholder="https://your-dsh.example.com"
          placeholderTextColor="#888"
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextInput
          style={styles.setupInput}
          placeholder="名称（可选）"
          placeholderTextColor="#888"
          value={name}
          onChangeText={setName}
        />
        <TouchableOpacity style={styles.primaryButton} onPress={addFirst}>
          <Text style={styles.primaryButtonText}>保存并连接</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      {showChrome && (
        <>
          <View style={styles.addressBar}>
            <TextInput
              style={styles.addressInput}
              value={input}
              onChangeText={setInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              onSubmitEditing={go}
            />
            <TouchableOpacity style={styles.smallButton} onPress={go}>
              <Text style={styles.smallButtonText}>前往</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.toolbar}>
            <TouchableOpacity
              style={styles.toolButton}
              onPress={() => webRef.current?.goBack()}
              disabled={!nav.canGoBack}
            >
              <Text style={[styles.toolText, !nav.canGoBack && styles.disabled]}>‹ 后退</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toolButton}
              onPress={() => webRef.current?.goForward()}
              disabled={!nav.canGoForward}
            >
              <Text style={[styles.toolText, !nav.canGoForward && styles.disabled]}>前进 ›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.toolButton} onPress={() => webRef.current?.reload()}>
              <Text style={styles.toolText}>↻ 刷新</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.toolButton} onPress={() => router.push('/addresses')}>
              <Text style={styles.toolText}>站点</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.toolButton} onPress={() => router.push('/settings')}>
              <Text style={styles.toolText}>设置</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <View style={styles.webContainer}>
        <WebView
          ref={webRef}
          source={{ uri: current.url }}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          startInLoadingState
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => {
            setLoading(false);
            setShowChrome(false);
          }}
          onNavigationStateChange={setNav}
          onShouldStartLoadWithRequest={handleShouldStart}
          injectedJavaScript={DSH_SETTINGS_BRIDGE}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data) as { type?: string };
              if (data.type === 'CHECK_APP_UPDATE') void runUpdateFlow();
            } catch {
              // 忽略其他网页发来的非预期消息
            }
          }}
          bounces={false}
          overScrollMode="never"
        />
        {loading && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator />
          </View>
        )}
      </View>

      <TouchableOpacity
        style={[styles.menuButton, { bottom: insets.bottom + 16 }]}
        onPress={() => setShowChrome((value) => !value)}
        accessibilityLabel={showChrome ? '收起浏览器工具栏' : '显示浏览器工具栏'}
      >
        <Text style={styles.menuButtonText}>{showChrome ? '×' : '⋯'}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  setup: { flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#666', marginBottom: 24, lineHeight: 20 },
  setupInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  primaryButton: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  addressBar: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8 },
  addressInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  smallButton: { backgroundColor: '#2563eb', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  smallButtonText: { color: '#fff', fontSize: 14 },
  toolbar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#eee',
    paddingVertical: 6,
  },
  toolButton: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  toolText: { fontSize: 13, color: '#2563eb' },
  disabled: { color: '#bbb' },
  webContainer: { flex: 1, position: 'relative' },
  webview: { flex: 1 },
  menuButton: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    zIndex: 10,
  },
  menuButtonText: { color: '#fff', fontSize: 24, lineHeight: 26, textAlign: 'center' },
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
