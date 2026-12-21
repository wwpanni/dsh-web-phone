import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';

type BottomBarProps = {
  onUpdate: () => void;
  onSettings: () => void;
  hasUpdate: boolean;
};

export function BottomBar({ onUpdate, onSettings, hasUpdate }: BottomBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.bar,
          borderTopColor: colors.barBorder,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <Pressable
        style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface2 }]}
        onPress={onUpdate}
        accessibilityLabel="更新"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="download-outline" size={23} color={colors.muted} />
          {hasUpdate ? <View style={[styles.badge, { backgroundColor: colors.danger }]} /> : null}
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>更新</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface2 }]}
        onPress={onSettings}
        accessibilityLabel="设置"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="options-outline" size={23} color={colors.muted} />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>设置</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexShrink: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  iconWrap: {
    width: 30,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 1,
    right: 0,
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  label: { fontSize: 12, fontWeight: '500' },
});
