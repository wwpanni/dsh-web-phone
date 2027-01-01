import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'dsh-run-complete';

if (Platform.OS === 'android') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let prepared = false;

export async function prepareRunNotifications(): Promise<void> {
  if (Platform.OS !== 'android' || prepared) return;
  prepared = true;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'DSH 运行通知',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted && current.canAskAgain) {
      await Notifications.requestPermissionsAsync();
    }
  } catch {
    // Notifications are optional; never block app startup on them.
  }
}

export async function notifyRunComplete(failed: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: failed ? 'DSH 运行失败' : 'DSH 运行完成',
        body: failed ? '会话运行出错，点击查看' : '会话已运行完成，点击查看',
        data: { kind: 'dsh-run-complete' },
      },
      trigger: null,
    });
  } catch {
    // Best-effort.
  }
}
