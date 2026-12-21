import { Alert, Linking } from 'react-native';
import {
  checkForUpdate,
  currentVersion,
  downloadAndInstall,
  formatBytes,
  type AppUpdate,
} from './updater';

let running = false;

async function install(update: AppUpdate): Promise<void> {
  try {
    await downloadAndInstall(update);
  } catch (error) {
    Alert.alert('更新失败', error instanceof Error ? error.message : String(error));
  }
}

/**
 * 从 WebView 注入的入口触发：检查 GitHub Release，提示用户并下载安装 APK。
 */
export async function runUpdateFlow(): Promise<void> {
  if (running) return;
  running = true;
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
        { text: '下载并安装', onPress: () => void install(update) },
      ],
    );
  } catch (error) {
    Alert.alert('检查更新失败', error instanceof Error ? error.message : String(error));
  } finally {
    running = false;
  }
}
