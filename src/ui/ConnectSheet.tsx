import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { useTheme } from '@/src/theme';
import type { WebAddress } from '@/src/storage';

type ConnectSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  addresses: WebAddress[];
  currentId: string | null;
  onSelect: (item: WebAddress) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
};

export function ConnectSheet({
  onClose,
  bottomInset,
  addresses,
  currentId,
  onSelect,
  onRemove,
  onAdd,
}: ConnectSheetProps) {
  const { colors } = useTheme();

  return (
    <Sheet
      title="DSH 连接"
      subtitle="选择要连接的 DSH 地址（局域网 / Lucky 反向代理）"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      {addresses.map((item) => {
        const active = item.id === currentId;
        return (
          <View
            key={item.id}
            style={[
              styles.row,
              {
                backgroundColor: colors.surface,
                borderColor: active ? colors.accent : colors.border,
              },
            ]}
          >
            <Pressable
              style={styles.rowMain}
              onPress={() => onSelect(item)}
              accessibilityLabel={`连接到 ${item.name}`}
            >
              <View
                style={[
                  styles.tile,
                  { backgroundColor: active ? 'rgba(124, 107, 255, 0.22)' : colors.surface2 },
                ]}
              >
                <Ionicons
                  name="globe-outline"
                  size={20}
                  color={active ? colors.accent : colors.muted}
                />
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={[styles.rowUrl, { color: colors.muted }]} numberOfLines={1}>
                  {item.url}
                </Text>
              </View>
              {active ? (
                <View style={[styles.check, { backgroundColor: colors.accent }]}>
                  <Ionicons name="checkmark" size={16} color={colors.onAccent} />
                </View>
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              )}
            </Pressable>
            <Pressable
              onPress={() => onRemove(item.id)}
              style={styles.delete}
              hitSlop={8}
              accessibilityLabel={`删除 ${item.name}`}
            >
              <Text style={[styles.deleteText, { color: colors.danger }]}>删除</Text>
            </Pressable>
          </View>
        );
      })}

      {addresses.length === 0 ? (
        <Text style={[styles.empty, { color: colors.muted }]}>还没有保存的 DSH 地址。</Text>
      ) : null}

      <Pressable
        onPress={onAdd}
        style={({ pressed }) => [
          styles.addButton,
          { backgroundColor: colors.accent2 },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.addButtonText, { color: colors.onAccent }]}>＋ 添加地址</Text>
      </Pressable>
      <Text style={[styles.hint, { color: colors.muted }]}>
        地址保存在本机，切换后自动重新加载页面
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 12,
    paddingLeft: 12,
    paddingRight: 6,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowUrl: { fontSize: 12, marginTop: 3 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delete: { paddingHorizontal: 8, paddingVertical: 8 },
  deleteText: { fontSize: 13, fontWeight: '600' },
  empty: { fontSize: 13, textAlign: 'center', marginVertical: 16 },
  addButton: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  addButtonText: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, textAlign: 'center', marginTop: 12, marginBottom: 6 },
});
