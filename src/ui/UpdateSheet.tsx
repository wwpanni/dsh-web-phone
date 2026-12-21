import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { useTheme } from '@/src/theme';
import {
  checkForUpdate,
  currentBuild,
  currentVersion,
  downloadAndInstall,
  formatBytes,
  type AppUpdate,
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
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [installError, setInstallError] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    setError(null);
    try {
      const result = await checkForUpdate();
      setUpdate(result);
      setChecked(true);
      onHasUpdateChange?.(!!result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  }, [checking, onHasUpdateChange]);

  useEffect(() => {
    void runCheck();
    // Only auto-check once when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const install = useCallback(async () => {
    if (!update || downloading) return;
    setDownloading(true);
    setProgress(0);
    setInstallError(null);
    try {
      await downloadAndInstall(update, (percent) => setProgress(percent));
      setUpdate(null);
      onHasUpdateChange?.(false);
    } catch (err) {
      setInstallError(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloading(false);
    }
  }, [downloading, onHasUpdateChange, update]);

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
            v{currentVersion()} · Android {currentBuild()}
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
        onPress={() => void runCheck()}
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
          {update.notes ? (
            <Text style={[styles.notes, { color: colors.muted }]} numberOfLines={6}>
              {update.notes}
            </Text>
          ) : null}
          <Text style={[styles.size, { color: colors.muted }]}>
            APK 大小：{formatBytes(update.size)}
          </Text>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => void install()}
              disabled={downloading}
              style={({ pressed }) => [
                styles.installButton,
                { backgroundColor: colors.accent, opacity: downloading ? 0.7 : pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.installText, { color: colors.onAccent }]}>
                {downloading ? `下载并安装 ${Math.round(progress * 100)}%` : '下载并安装'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(update.pageUrl)}
              disabled={downloading}
              style={({ pressed }) => [
                styles.pageButton,
                { backgroundColor: colors.surface2, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={[styles.pageText, { color: colors.text }]}>发布页</Text>
            </Pressable>
          </View>
          {downloading ? (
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
        从 GitHub Releases 获取新版本，下载 APK 后直接安装；更新不会清除已保存的地址。
      </Text>
    </Sheet>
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
  updateTitle: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  notes: { fontSize: 13, lineHeight: 20, marginBottom: 6 },
  size: { fontSize: 12, marginBottom: 12 },
  actionRow: { flexDirection: 'row', gap: 10 },
  installButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  installText: { fontSize: 14, fontWeight: '600' },
  pageButton: {
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  pageText: { fontSize: 14, fontWeight: '600' },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  progressBar: { height: 5, borderRadius: 3 },
  footnote: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4, paddingHorizontal: 6 },
});
