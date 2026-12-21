import { useRouter } from 'expo-router';
import { Alert, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { clearAll } from '@/src/storage';
import { currentBuild, currentVersion } from '@/src/updater';

export default function SettingsScreen() {
  const router = useRouter();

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
        <Text style={styles.label}>使用说明</Text>
        <Text style={styles.value}>
          这是一个内置浏览器外壳。输入你的 DSH Web 地址后，登录并操作网页即可；不需要在 DSH 中安装任何插件。
          检查 App 更新请进入 DSH 网页的设置页，点击“检查 App 更新”。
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
  danger: { marginTop: 24, padding: 14, borderRadius: 10, backgroundColor: '#fee2e2', alignItems: 'center' },
  dangerText: { color: '#b91c1c', fontWeight: '600' },
});
