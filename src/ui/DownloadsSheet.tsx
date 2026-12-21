import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  clearDownloads,
  formatDownloadBytes,
  listDownloads,
  openDownload,
  removeDownload,
  type DownloadItem,
} from '@/modules/dsh-downloads';
import { useTheme } from '@/src/theme';
import { Sheet } from '@/src/ui/Sheet';

type DownloadsSheetProps = {
  onClose: () => void;
  bottomInset?: number;
};

function iconForMime(mime: string): keyof typeof Ionicons.glyphMap {
  if (mime.startsWith('image/')) return 'image-outline';
  if (mime.startsWith('video/')) return 'videocam-outline';
  if (mime.startsWith('audio/')) return 'musical-notes-outline';
  if (mime === 'application/pdf') return 'document-text-outline';
  if (mime === 'application/zip' || mime.includes('compressed')) return 'archive-outline';
  return 'document-attach-outline';
}

function formatTime(timestamp: number): string {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusText(item: DownloadItem): string {
  const percent = Math.round(item.progress * 100);
  switch (item.status) {
    case 'pending':
      return '等待下载中';
    case 'running':
      return item.totalBytes > 0
        ? `下载中 ${percent}% · ${formatDownloadBytes(item.downloadedBytes)} / ${formatDownloadBytes(item.totalBytes)}`
        : `下载中 ${percent}%`;
    case 'paused':
      return `已暂停 ${percent}%`;
    case 'successful':
      return `已完成 · ${formatDownloadBytes(item.totalBytes || item.downloadedBytes)}`;
    default:
      return `下载失败${item.reason ? `（错误码 ${item.reason}）` : ''}`;
  }
}

export function DownloadsSheet({ onClose, bottomInset }: DownloadsSheetProps) {
  const { colors } = useTheme();
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const list = await listDownloads();
      setItems(list);
    } catch {
      // Ignore refresh failures.
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 1200);
    return () => clearInterval(timer);
  }, [refresh]);

  const handleOpen = useCallback((item: DownloadItem) => {
    if (item.status !== 'successful') return;
    void (async () => {
      const ok = await openDownload(item);
      if (!ok) {
        Alert.alert('无法打开', '没有找到可以打开这个文件的应用。');
      }
    })();
  }, []);

  const handleRemove = useCallback((item: DownloadItem) => {
    Alert.alert(
      '删除下载',
      item.status === 'successful'
        ? '删除这条记录，同时删除已下载的文件？'
        : '取消并删除这条下载记录？',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => {
            void removeDownload(item).then(() => refresh());
          },
        },
      ],
    );
  }, [refresh]);

  const handleClear = useCallback(() => {
    if (items.length === 0) return;
    Alert.alert('清空下载记录', '会删除全部下载记录与 App 内保存的下载文件，确定继续吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '清空',
        style: 'destructive',
        onPress: () => {
          void clearDownloads().then(() => refresh());
        },
      },
    ]);
  }, [items.length, refresh]);

  return (
    <Sheet
      title="下载"
      subtitle="在 DSH 网页中下载的文件会显示在这里"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <View style={styles.toolbar}>
        <Text style={[styles.sectionLabel, { color: colors.muted }]}>
          下载记录{items.length > 0 ? `（${items.length}）` : ''}
        </Text>
        <View style={styles.toolbarActions}>
          <Pressable
            onPress={() => void refresh()}
            style={({ pressed }) => [
              styles.smallButton,
              { backgroundColor: colors.surface2 },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Ionicons name="refresh-outline" size={16} color={colors.text} />
            <Text style={[styles.smallButtonText, { color: colors.text }]}>刷新</Text>
          </Pressable>
          {items.length > 0 ? (
            <Pressable
              onPress={handleClear}
              style={({ pressed }) => [
                styles.smallButton,
                { backgroundColor: 'rgba(248, 113, 113, 0.12)' },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={[styles.smallButtonText, { color: colors.danger }]}>清空</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {!loaded ? (
        <Text style={[styles.emptyText, { color: colors.muted }]}>加载中…</Text>
      ) : items.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="cloud-download-outline" size={34} color={colors.muted} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>暂无下载记录</Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            在 DSH 网页里下载文件后会出现在这里，点击即可打开文件。
          </Text>
        </View>
      ) : (
        items.map((item) => {
          const active = item.status === 'pending' || item.status === 'running' || item.status === 'paused';
          const failed = item.status === 'failed';
          return (
            <Pressable
              key={item.key}
              onPress={() => handleOpen(item)}
              style={({ pressed }) => [
                styles.itemCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && item.status === 'successful' && { opacity: 0.85 },
              ]}
            >
              <View
                style={[
                  styles.tile,
                  {
                    backgroundColor: failed
                      ? 'rgba(248, 113, 113, 0.14)'
                      : 'rgba(124, 107, 255, 0.16)',
                  },
                ]}
              >
                <Ionicons
                  name={iconForMime(item.mimeType)}
                  size={20}
                  color={failed ? colors.danger : colors.accent}
                />
              </View>
              <View style={styles.itemBody}>
                <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text
                  style={[
                    styles.itemStatus,
                    { color: failed ? colors.danger : item.status === 'successful' ? colors.green : colors.muted },
                  ]}
                  numberOfLines={1}
                >
                  {statusText(item)}
                </Text>
                {item.date ? (
                  <Text style={[styles.itemDate, { color: colors.muted }]}>
                    {formatTime(item.date)}
                  </Text>
                ) : null}
                {active ? (
                  <View style={[styles.progressTrack, { backgroundColor: colors.surface2 }]}>
                    <View
                      style={[
                        styles.progressBar,
                        {
                          backgroundColor: item.status === 'paused' ? colors.muted : colors.accent,
                          width: `${Math.max(4, Math.round(item.progress * 100))}%`,
                        },
                      ]}
                    />
                  </View>
                ) : null}
              </View>
              <Pressable
                onPress={() => handleRemove(item)}
                hitSlop={8}
                style={styles.trashButton}
                accessibilityLabel="删除下载"
              >
                <Ionicons name="trash-outline" size={19} color={colors.muted} />
              </Pressable>
            </Pressable>
          );
        })
      )}

      <Text style={[styles.footnote, { color: colors.muted }]}>
        网页内直接下载的文件会由系统下载管理器保存；网页内生成的 blob 文件会保存在 App 内。点击已完成项打开。
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionLabel: { fontSize: 12, marginLeft: 4 },
  toolbarActions: { flexDirection: 'row', gap: 8 },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallButtonText: { fontSize: 12, fontWeight: '600' },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptyText: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
    gap: 10,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, minWidth: 0 },
  itemName: { fontSize: 14, fontWeight: '600' },
  itemStatus: { fontSize: 12, marginTop: 3 },
  itemDate: { fontSize: 11, marginTop: 3 },
  trashButton: { padding: 4 },
  progressTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 6 },
  progressBar: { height: 4, borderRadius: 2 },
  footnote: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6, paddingHorizontal: 6, paddingBottom: 6 },
});
