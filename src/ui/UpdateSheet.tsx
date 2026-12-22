import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { Toast, type ToastMessage } from '@/src/ui/Toast';
import { useTheme } from '@/src/theme';
import {
  checkForUpdate,
  createUpdateDownload,
  currentVersion,
  formatBytes,
  installApk,
  isUpdateDownloadCancelled,
  type AppUpdate,
  type UpdateDownloadController,
  type UpdateSource,
} from '@/src/updater';

type UpdateSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  onHasUpdateChange?: (hasUpdate: boolean) => void;
};

export function UpdateSheet({ onClose, bottomInset, onHasUpdateChange }: UpdateSheetProps) {
  const { colors } = useTheme();
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadingSource, setDownloadingSource] = useState<UpdateSource | null>(null);
  const [attemptInfo, setAttemptInfo] = useState<{ attempt: number; total: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [downloadedUri, setDownloadedUri] = useState<string | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [paused, setPaused] = useState(false);
  const downloadRef = useRef<UpdateDownloadController | null>(null);
  const toastIdRef = useRef(0);
  const downloading = downloadingSource !== null;

  const runCheck = useCallback(async (silent = false) => {
    if (checking) return;
    setChecking(true);
    setError(null);
    try {
      const result = await checkForUpdate();
      setUpdate(result);
      if (!result || result.tag !== update?.tag) setDownloadedUri(null);
      setChecked(true);
      onHasUpdateChange?.(!!result);
      if (!silent && !result) {
        toastIdRef.current += 1;
        setToast({ id: toastIdRef.current, message: `已是最新版本 v${currentVersion()}` });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  }, [checking, onHasUpdateChange, update]);

  useEffect(() => {
    void runCheck(true);
    // Only auto-check once when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      const controller = downloadRef.current;
      downloadRef.current = null;
      if (controller) void controller.cancel();
    };
  }, []);

  const doInstall = useCallback(async (uri: string) => {
    setInstallError(null);
    try {
      await installApk(uri);
    } catch (err) {
      setInstallError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const install = useCallback(async (source: UpdateSource = 'github') => {
    if (!update || downloading) return;
    if (downloadedUri) {
      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert('下载完成', `${update.tag} 已下载完成，是否立即更新？`, [
          { text: '取消', style: 'cancel', onPress: () => resolve(false) },
          { text: '立即更新', onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
      });
      if (confirmed) await doInstall(downloadedUri);
      return;
    }
    setDownloadingSource(source);
    setAttemptInfo(null);
    setProgress(0);
    setInstallError(null);
    setPaused(false);
    const controller = createUpdateDownload(update, {
      source,
      onProgress: (percent) => setProgress(percent),
      onAttempt: (attempt, total) => {
        if (source === 'cn') setAttemptInfo({ attempt, total });
      },
      onStateChange: (state) => setPaused(state === 'paused'),
    });
    downloadRef.current = controller;
    try {
      const uri = await controller.start();
      downloadRef.current = null;
      setDownloadedUri(uri);
      setProgress(1);
      setDownloadingSource(null);
      setAttemptInfo(null);
      setPaused(false);
      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert('下载完成', `${update.tag} 已下载完成，是否立即更新？`, [
          { text: '取消', style: 'cancel', onPress: () => resolve(false) },
          { text: '立即更新', onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
      });
      if (confirmed) await doInstall(uri);
    } catch (err) {
      if (isUpdateDownloadCancelled(err)) {
        toastIdRef.current += 1;
        setToast({ id: toastIdRef.current, message: '已取消下载' });
      } else {
        setInstallError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (downloadRef.current === controller) {
        downloadRef.current = null;
        setDownloadingSource(null);
        setAttemptInfo(null);
        setPaused(false);
      }
    }
  }, [doInstall, downloadedUri, downloading, update]);

  const pauseDownload = useCallback(async () => {
    const controller = downloadRef.current;
    if (!controller || paused) return;
    try {
      await controller.pause();
    } catch (err) {
      setInstallError(err instanceof Error ? err.message : String(err));
    }
  }, [paused]);

  const resumeDownload = useCallback(async () => {
    const controller = downloadRef.current;
    if (!controller || !paused) return;
    await controller.resume();
  }, [paused]);

  const cancelDownload = useCallback(async () => {
    const controller = downloadRef.current;
    if (!controller) return;
    await controller.cancel();
  }, []);

  const hideToast = useCallback((id: number) => {
    setToast((current) => (current && current.id === id ? null : current));
  }, []);

  const pillText = checking
    ? '检查中'
    : error
      ? '检查失败'
      : update
        ? '发现新版'
        : checked
          ? '已是最新'
          : '';

  return (
    <>
    <Sheet title="更新" onClose={onClose} bottomInset={bottomInset}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.label, { color: colors.muted }]}>当前版本</Text>
        <View style={styles.versionRow}>
          <Text style={[styles.version, { color: colors.text }]}>
            v{currentVersion()}
          </Text>
          {pillText ? (
            <View
              style={[
                styles.pill,
                {
                  backgroundColor: update
                    ? 'rgba(52, 211, 153, 0.16)'
                    : error
                      ? 'rgba(248, 113, 113, 0.16)'
                      : colors.surface2,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  {
                    color: update
                      ? colors.green
                      : error
                        ? colors.danger
                        : colors.muted,
                  },
                ]}
              >
                {pillText}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <Pressable
        onPress={() => void runCheck(false)}
        disabled={checking || downloading}
        style={({ pressed }) => [
          styles.primaryButton,
          { backgroundColor: colors.accent2 },
          (checking || downloading) && { opacity: 0.65 },
          pressed && { opacity: 0.85 },
        ]}
      >
        {checking ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.onAccent} />
            <Text style={[styles.primaryButtonText, { color: colors.onAccent }]}>
              检查 App 更新
            </Text>
          </View>
        ) : (
          <Text style={[styles.primaryButtonText, { color: colors.onAccent }]}>
            检查 App 更新
          </Text>
        )}
      </Pressable>

      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}

      {update ? (
        <View
          style={[
            styles.card,
            styles.updateCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.updateTitle, { color: colors.text }]}>
            发现新版本 {update.tag}
          </Text>
          <Text style={[styles.notesLabel, { color: colors.muted }]}>更新日志</Text>
          <View style={[styles.notesBox, { backgroundColor: colors.surface2 }]}>
            <Text style={[styles.notes, { color: colors.text }]}>
              {update.notes || '暂无更新说明。'}
            </Text>
          </View>
          <Text style={[styles.size, { color: colors.muted }]}>
            APK 大小：{formatBytes(update.size)}
          </Text>
          {downloading ? (
            <>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void (paused ? resumeDownload() : pauseDownload())}
                  style={({ pressed }) => [
                    styles.controlButton,
                    {
                      backgroundColor: paused ? colors.accent2 : colors.surface2,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.controlText,
                      { color: paused ? colors.onAccent : colors.text },
                    ]}
                  >
                    {paused ? '继续下载' : '暂停下载'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void cancelDownload()}
                  style={({ pressed }) => [
                    styles.controlButton,
                    {
                      backgroundColor: colors.surface2,
                      borderColor: colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.controlText, { color: colors.danger }]}>取消下载</Text>
                </Pressable>
              </View>
              <Text style={[styles.progressStatus, { color: colors.muted }]}>
                {paused ? '已暂停' : '下载中'} {Math.round(progress * 100)}%
              </Text>
            </>
          ) : (
            <View style={styles.actionRow}>
              <Pressable
                onPress={() => void install('github')}
                style={({ pressed }) => [
                  styles.installButton,
                  { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[styles.installText, { color: colors.onAccent }]}>
                  {downloadedUri ? '下载完成 · 立即安装' : '下载更新'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void install('cn')}
                disabled={!!downloadedUri}
                style={({ pressed }) => [
                  styles.cnButton,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: colors.border,
                    opacity: downloadedUri ? 0.55 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.cnText, { color: colors.text }]}>国内源下载</Text>
              </Pressable>
            </View>
          )}
          {downloadingSource === 'cn' && attemptInfo ? (
            <Text style={[styles.attemptHint, { color: colors.muted }]}>
              正在尝试国内源线路 {attemptInfo.attempt}/{attemptInfo.total}…
            </Text>
          ) : null}
          <Pressable
            onPress={() => void Linking.openURL(update.pageUrl)}
            disabled={downloading}
            style={({ pressed }) => [styles.pageLink, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={[styles.pageLinkText, { color: colors.muted }]}>打开发布页</Text>
          </Pressable>
          {downloading || downloadedUri ? (
            <View style={[styles.progressTrack, { backgroundColor: colors.surface2 }]}>
              <View
                style={[
                  styles.progressBar,
                  { backgroundColor: colors.accent, width: `${Math.max(4, Math.round(progress * 100))}%` },
                ]}
              />
            </View>
          ) : null}
          {installError ? (
            <Text style={[styles.error, { color: colors.danger }]}>{installError}</Text>
          ) : null}
        </View>
      ) : null}

      <Text style={[styles.footnote, { color: colors.muted }]}>
        从 GitHub Releases 获取新版本；国内源下载会依次尝试第三方加速线路，失败自动切换下一个源。下载 APK 过程中可暂停、继续或取消下载，取消和关闭弹窗都会删除未完成的下载文件。下载完成后会询问是否立即更新；更新不会清除已保存的地址。
      </Text>
    </Sheet>
    <Toast toast={toast} onHidden={hideToast} />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  label: { fontSize: 12, marginBottom: 6 },
  versionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  version: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: '600' },
  primaryButton: {
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryButtonText: { fontSize: 16, fontWeight: '600' },
  error: { fontSize: 13, marginBottom: 10, lineHeight: 19 },
  updateCard: { marginTop: 2 },
  updateTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  notesLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  notesBox: { borderRadius: 12, padding: 12, marginBottom: 10 },
  notes: { fontSize: 13, lineHeight: 20 },
  size: { fontSize: 12, marginBottom: 12 },
  actionRow: { flexDirection: 'row', gap: 10 },
  installButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  installText: { fontSize: 14, fontWeight: '600' },
  cnButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    alignItems: 'center',
  },
  cnText: { fontSize: 14, fontWeight: '600' },
  controlButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    alignItems: 'center',
  },
  controlText: { fontSize: 14, fontWeight: '600' },
  progressStatus: { fontSize: 12, marginTop: 8, textAlign: 'center' },
  attemptHint: { fontSize: 12, marginTop: 8, textAlign: 'center' },
  pageLink: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 12, marginTop: 2 },
  pageLinkText: { fontSize: 13 },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  progressBar: { height: 5, borderRadius: 3 },
  footnote: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4, paddingHorizontal: 6 },
});
