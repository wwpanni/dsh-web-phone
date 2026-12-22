import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { currentVersion } from '@/src/updater';
import { useTheme } from '@/src/theme';
import { Sheet } from '@/src/ui/Sheet';

type MenuSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  hasUpdate: boolean;
  desktopMode: boolean;
  onToggleDesktop: () => void;
  onOpenSettings: () => void;
  onOpenAppearance: () => void;
  onOpenUpdate: () => void;
  onOpenDownloads: () => void;
  onOpenDock: () => void;
};

export function MenuSheet({
  onClose,
  bottomInset,
  hasUpdate,
  desktopMode,
  onToggleDesktop,
  onOpenSettings,
  onOpenAppearance,
  onOpenUpdate,
  onOpenDownloads,
  onOpenDock,
}: MenuSheetProps) {
  const { colors, mode } = useTheme();
  const modeLabel = mode === 'system' ? '跟随系统' : mode === 'light' ? '浅色' : '深色';

  return (
    <Sheet title="菜单" onClose={onClose} bottomInset={bottomInset}>
      <Pressable
        onPress={onOpenSettings}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="key-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>登录管理</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            DSH 连接、登录密码
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Pressable
        onPress={onOpenAppearance}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="contrast-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>外观设置</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            深浅色模式 · 当前：{modeLabel}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Pressable
        onPress={onOpenUpdate}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="download-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>更新</Text>
          <Text style={[styles.cardSub, { color: hasUpdate ? colors.accent : colors.muted }]}>
            {hasUpdate ? '发现新版本，点击查看' : '检查并安装 App 更新'}
          </Text>
        </View>
        {hasUpdate ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Pressable
        onPress={onOpenDownloads}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="folder-open-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>下载记录</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            查看在 DSH 网页中下载的文件
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Pressable
        onPress={onOpenDock}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="resize-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>底部栏高度调节</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            调整底部按钮栏的高度
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Pressable
        onPress={onToggleDesktop}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="desktop-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>访问电脑版</Text>
          <Text style={[styles.cardSub, { color: desktopMode ? colors.accent : colors.muted }]}>
            {desktopMode ? '已开启 · 桌面版网页布局' : '开启后使用电脑版网页布局'}
          </Text>
        </View>
        <View pointerEvents="none">
          <Switch
            value={desktopMode}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#ffffff"
          />
        </View>
      </Pressable>

      <Text style={[styles.footnote, { color: colors.muted }]}>
        DSH v{currentVersion()}
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 12, marginTop: 3 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  footnote: { fontSize: 12, textAlign: 'center', marginTop: 8, paddingBottom: 6 },
});
