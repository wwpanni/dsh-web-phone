import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';

type BottomBarProps = {
  onAdjust: () => void;
  onSettings: () => void;
  hasUpdate: boolean;
  height: number;
};

export function BottomBar({ onAdjust, onSettings, hasUpdate, height }: BottomBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          height: height + Math.max(insets.bottom, 4),
          paddingBottom: Math.max(insets.bottom, 4),
          backgroundColor: colors.bar,
          borderTopColor: colors.barBorder,
        },
      ]}
    >
      <Pressable
        style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface2 }]}
        onPress={onAdjust}
        accessibilityLabel="调节"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="resize-outline" size={23} color={colors.muted} />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>调节</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface2 }]}
        onPress={onSettings}
        accessibilityLabel="设置"
      >
        <View style={styles.iconWrap}>
          <Ionicons name="options-outline" size={23} color={colors.muted} />
          {hasUpdate ? <View style={[styles.badge, { backgroundColor: colors.danger }]} /> : null}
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
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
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
