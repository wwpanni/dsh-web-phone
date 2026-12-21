import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { clearAll } from '@/src/storage';
import {
  checkForUpdate,
  currentBuild,
  currentVersion,
  downloadAndInstall,
  formatBytes,
  type AppUpdate,
} from '@/src/updater';

export default function SettingsScreen() {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);

  const installUpdate = async (update: AppUpdate) => {
    setDownloading(true);
    setProgress(0);
    try {
      await downloadAndInstall(update, setProgress);
    } catch (error) {
      Alert.alert('更新失败', error instanceof Error ? error.message : String(error));
    } finally {
      setDownloading(false);
      setProgress(0);
    }
  };

  const handleCheckUpdate = async () => {
    setChecking(true);
    try {
      const update = await checkForUpdate();
      if (!update) {
        Alert.alert('已是最新版本', `当前版本 ${currentVersion()}`);
        return;
      }
      Alert.alert(
        `发现新版本 ${update.tag}`,
        `${update.notes}\n\nAPK 大小：${formatBytes(update.size)}\n\n首次安装可能需要允许本应用“安装未知应用”。`,
        [
          { text: '稍后', style: 'cancel' },
          { text: '查看发布页', onPress: () => void Linking.openURL(update.pageUrl) },
          { text: '下载并安装', onPress: () => void installUpdate(update) },
        ],
      );
    } catch (error) {
      Alert.alert('检查更新失败', error instanceof Error ? error.message : String(error));
    } finally {
      setChecking(false);
    }
  };

  const confirmClear = () => {
    Alert.alert('清空地址本', '这会删除本机保存的所有 DSH 地址，确定继续吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '确定清空',
        style: 'destructive',
        onPress: () => {
          void clearAll().then(() => router.replace('/'));
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>设置</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>版本</Text>
        <Text style={styles.value}>{currentVersion()}（Android {currentBuild()}）</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>应用内更新</Text>
        <Text style={styles.value}>
          从 GitHub Releases 检查新版本，直接下载 APK 并安装。更新不会清除本机保存的地址。
        </Text>
        <TouchableOpacity
          style={styles.secondary}
          disabled={checking || downloading}
          onPress={() => void handleCheckUpdate()}
        >
          {checking ? (
            <ActivityIndicator color="#2563eb" />
          ) : (
            <Text style={styles.secondaryText}>检查更新</Text>
          )}
        </TouchableOpacity>
        {downloading && (
          <Text style={styles.progress}>正在下载：{Math.round(progress * 100)}%</Text>
        )}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>使用说明</Text>
        <Text style={styles.value}>
          这是一个内置浏览器外壳。输入你的 DSH Web 地址后，登录并操作网页即可；不需要在 DSH 中安装任何插件。
        </Text>
      </View>

      <TouchableOpacity style={styles.danger} onPress={confirmClear}>
        <Text style={styles.dangerText}>清空本机地址本</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff', padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  back: { fontSize: 16, color: '#2563eb', width: 70 },
  title: { fontSize: 18, fontWeight: '600', flex: 1, textAlign: 'center' },
  card: { padding: 16, borderRadius: 12, backgroundColor: '#f6f7f9', marginBottom: 12 },
  label: { fontSize: 13, color: '#666', marginBottom: 6 },
  value: { fontSize: 15, lineHeight: 22 },
  secondary: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#e0ecff',
    alignItems: 'center',
  },
  secondaryText: { color: '#1d4ed8', fontWeight: '600' },
  progress: { marginTop: 10, fontSize: 13, color: '#2563eb' },
  danger: { marginTop: 24, padding: 14, borderRadius: 10, backgroundColor: '#fee2e2', alignItems: 'center' },
  dangerText: { color: '#b91c1c', fontWeight: '600' },
});
