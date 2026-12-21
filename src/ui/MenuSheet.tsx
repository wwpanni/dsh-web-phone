import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { currentBuild, currentVersion } from '@/src/updater';
import { useTheme } from '@/src/theme';
import { Sheet } from '@/src/ui/Sheet';

type MenuSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  hasUpdate: boolean;
  onOpenSettings: () => void;
  onOpenUpdate: () => void;
};

export function MenuSheet({
  onClose,
  bottomInset,
  hasUpdate,
  onOpenSettings,
  onOpenUpdate,
}: MenuSheetProps) {
  const { colors } = useTheme();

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
          <Ionicons name="options-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>设置</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            外观、下载记录、DSH 连接、关于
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

      <Text style={[styles.footnote, { color: colors.muted }]}>
        DSH v{currentVersion()}（Android {currentBuild()}）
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
