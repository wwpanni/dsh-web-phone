import { type ReactNode } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';

type SheetProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Extra bottom offset so the sheet stays above the soft keyboard. */
  bottomInset?: number;
  children: ReactNode;
};

export function Sheet({ title, subtitle, onClose, bottomInset = 0, children }: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <View style={[styles.overlay, { bottom: bottomInset }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.dim }]}
        onPress={close}
      />
      <View
        style={[
          styles.panel,
          {
            backgroundColor: colors.sheet,
            maxHeight: Math.round(windowHeight * 0.82),
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.muted }]} />
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>
            ) : null}
          </View>
          <Pressable
            onPress={close}
            style={[styles.close, { backgroundColor: colors.surface2 }]}
            hitSlop={8}
            accessibilityLabel="关闭"
          >
            <Text style={[styles.closeText, { color: colors.muted }]}>×</Text>
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  panel: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 72,
    height: 8,
    borderRadius: 4,
    opacity: 0.55,
    marginBottom: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 4,
  },
  headerText: { flex: 1 },
  title: { fontSize: 20, fontWeight: '700' },
  subtitle: { fontSize: 13, marginTop: 4 },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  closeText: { fontSize: 20, lineHeight: 22, fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
});
