import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { useTheme } from '@/src/theme';
import type { ThemeMode } from '@/src/storage';

type AppearanceSheetProps = {
  onClose: () => void;
  bottomInset?: number;
};

const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: '跟随系统' },
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' },
];

export function AppearanceSheet({ onClose, bottomInset }: AppearanceSheetProps) {
  const { colors, mode, setMode } = useTheme();

  return (
    <Sheet
      title="外观设置"
      subtitle="选择 App 界面的深浅色外观"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>外观模式</Text>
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
              style={[styles.segmentItem, active && { backgroundColor: colors.accent }]}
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
      <Text style={[styles.help, { color: colors.muted }]}>
        深浅色外观只作用于 App 外壳（状态栏、安全区、底栏和弹窗），不会强制改变 DSH 网页自身的主题。
      </Text>
      <Text style={[styles.help, { color: colors.muted }]}>
        选择「跟随系统」时，App 会随手机的深浅色设置自动切换。
      </Text>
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
  help: { fontSize: 12, marginLeft: 6, marginBottom: 10 },
});
