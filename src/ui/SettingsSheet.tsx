import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { currentVersion } from '@/src/updater';
import { useTheme } from '@/src/theme';
import type { WebAddress } from '@/src/storage';
import type { ThemeMode } from '@/src/storage';

type SettingsSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  current: WebAddress | null;
  onOpenConnect: () => void;
  hasLoginSecret: boolean;
  onOpenLogin: () => void;
  onLogout: () => void;
};

const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: '跟随系统' },
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' },
];

export function SettingsSheet({
  onClose,
  bottomInset,
  current,
  onOpenConnect,
  hasLoginSecret,
  onOpenLogin,
  onLogout,
}: SettingsSheetProps) {
  const { colors, mode, setMode } = useTheme();

  return (
    <Sheet
      title="登录管理"
      subtitle="管理 DSH 连接、自动登录密码与退出登录"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>外观</Text>
      <View
        style={[
          styles.segment,
          { backgroundColor: colors.surface2, borderColor: colors.border },
        ]}
      >
        {MODES.map((item) => {
          const active = mode === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setMode(item.key)}
              style={[
                styles.segmentItem,
                active && { backgroundColor: colors.accent },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: active ? colors.onAccent : colors.muted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>连接</Text>
      <Pressable
        onPress={onOpenConnect}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
          pressed && { opacity: 0.85 },
        ]}
      >
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="globe-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>DSH 连接</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]} numberOfLines={1}>
            {current ? `${current.name} · ${current.url}` : '未连接'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Text style={[styles.help, { color: colors.muted }]}>
        切换、添加或移除已保存的 DSH 地址
      </Text>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>自动登录</Text>
      <Pressable
        onPress={onOpenLogin}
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
          <Text style={[styles.cardTitle, { color: colors.text }]}>登录密码</Text>
          <Text style={[styles.cardSub, { color: hasLoginSecret ? colors.accent : colors.muted }]}>
            {hasLoginSecret
              ? '已保存（仅本机）· 登录过期时自动登录'
              : '未保存 · 登录过期时需要手动登录'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>
      <Text style={[styles.help, { color: colors.muted }]}>
        密码只保存在本机，不会上传到云端
      </Text>

      <View
        style={[
          styles.card,
          styles.about,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.aboutText}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>DSH</Text>
          <Text style={[styles.cardSub, { color: colors.muted }]}>
            v{currentVersion()}
          </Text>
        </View>
        <View style={[styles.tile, { backgroundColor: 'rgba(124, 107, 255, 0.16)' }]}>
          <Ionicons name="information-circle-outline" size={20} color={colors.accent} />
        </View>
      </View>

      <Pressable
        onPress={onLogout}
        style={({ pressed }) => [
          styles.dangerCard,
          { borderColor: 'rgba(248, 113, 113, 0.35)', backgroundColor: 'rgba(248, 113, 113, 0.10)' },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.dangerText, { color: colors.danger }]}>退出登录</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.danger} />
      </Pressable>

      <Text style={[styles.footnote, { color: colors.muted }]}>DSH 手机端外壳</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 12, marginBottom: 8, marginLeft: 4, marginTop: 4 },
  segment: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '600' },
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
  help: { fontSize: 12, marginLeft: 6, marginBottom: 12 },
  about: { marginTop: 4 },
  aboutText: { flex: 1 },
  dangerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  dangerText: { fontSize: 14, fontWeight: '600' },
  footnote: { fontSize: 12, textAlign: 'center', paddingBottom: 6 },
});
