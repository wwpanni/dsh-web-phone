import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DOCK_DEFAULT, DOCK_MAX, DOCK_MIN, DOCK_STEP } from '@/src/storage';
import { useTheme } from '@/src/theme';
import { Sheet } from '@/src/ui/Sheet';

type DockSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  height: number;
  onChange: (height: number) => void;
};

const PRESETS: { label: string; value: number }[] = [
  { label: '低', value: DOCK_MIN },
  { label: '标准', value: DOCK_DEFAULT },
  { label: '高', value: 60 },
];

export function DockSheet({ onClose, bottomInset, height, onChange }: DockSheetProps) {
  const { colors } = useTheme();

  const step = (delta: number) => {
    const next = Math.min(DOCK_MAX, Math.max(DOCK_MIN, height + delta));
    if (next !== height) onChange(next);
  };

  return (
    <Sheet
      title="底部栏高度调节"
      subtitle="调整底部常驻栏的高度，网页区域会随之变化"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>预览</Text>
      <View
        style={[
          styles.preview,
          { backgroundColor: colors.surface2, borderColor: colors.border },
        ]}
      >
        <View style={styles.previewPage}>
          <Text style={[styles.previewPageText, { color: colors.muted }]}>DSH 页面</Text>
        </View>
        <View
          style={[
            styles.previewBar,
            {
              height,
              backgroundColor: colors.bar,
              borderTopColor: colors.barBorder,
            },
          ]}
        >
          <Ionicons name="resize-outline" size={18} color={colors.muted} />
          <Text style={[styles.previewBarText, { color: colors.muted }]}>底栏 {height}dp</Text>
          <Ionicons name="options-outline" size={18} color={colors.muted} />
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>底栏高度</Text>
      <View
        style={[
          styles.stepperCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Pressable
          onPress={() => step(-DOCK_STEP)}
          disabled={height <= DOCK_MIN}
          style={({ pressed }) => [
            styles.stepButton,
            { backgroundColor: colors.surface2 },
            pressed && { opacity: 0.7 },
            height <= DOCK_MIN && { opacity: 0.4 },
          ]}
          accessibilityLabel="调低"
        >
          <Ionicons name="remove" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.valueWrap}>
          <Text style={[styles.value, { color: colors.text }]}>{height}</Text>
          <Text style={[styles.valueUnit, { color: colors.muted }]}>dp</Text>
        </View>
        <Pressable
          onPress={() => step(DOCK_STEP)}
          disabled={height >= DOCK_MAX}
          style={({ pressed }) => [
            styles.stepButton,
            { backgroundColor: colors.surface2 },
            pressed && { opacity: 0.7 },
            height >= DOCK_MAX && { opacity: 0.4 },
          ]}
          accessibilityLabel="调高"
        >
          <Ionicons name="add" size={22} color={colors.text} />
        </Pressable>
      </View>
      <Text style={[styles.range, { color: colors.muted }]}>
        可调范围 {DOCK_MIN}–{DOCK_MAX} dp，每次调整 {DOCK_STEP} dp
      </Text>

      <View style={styles.presets}>
        {PRESETS.map((item) => {
          const active = height === item.value;
          return (
            <Pressable
              key={item.label}
              onPress={() => onChange(item.value)}
              style={[
                styles.preset,
                {
                  backgroundColor: active ? colors.accent : colors.surface2,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: active ? colors.onAccent : colors.muted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.hint, { color: colors.muted }]}>
        底栏始终占用底部空间，不会悬浮遮挡页面；设置会保存在本机。
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 12, marginBottom: 8, marginLeft: 4, marginTop: 4 },
  preview: {
    height: 170,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 18,
  },
  previewPage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  previewPageText: { fontSize: 12 },
  previewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
  },
  previewBarText: { fontSize: 12, fontWeight: '600' },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: { fontSize: 28, fontWeight: '700' },
  valueUnit: { fontSize: 13 },
  range: { fontSize: 12, marginLeft: 6, marginTop: 8, marginBottom: 14 },
  presets: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  preset: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  presetText: { fontSize: 13, fontWeight: '600' },
  hint: { fontSize: 12, textAlign: 'center', lineHeight: 18, paddingBottom: 6 },
});
