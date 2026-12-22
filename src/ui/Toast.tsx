import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme';

export type ToastMessage = { id: number; message: string };

type ToastProps = {
  toast: ToastMessage | null;
  onHidden?: (id: number) => void;
};

/** Floating in-app toast that fades in at the top and dismisses itself. */
export function Toast({ toast, onHidden }: ToastProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    appear.setValue(0);
    const show = Animated.timing(appear, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const hide = Animated.timing(appear, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    show.start();
    AccessibilityInfo.announceForAccessibility(toast.message);
    const hideTimer = setTimeout(() => {
      hide.start(({ finished }) => {
        if (finished) onHidden?.(toast.id);
      });
    }, 2200);
    return () => {
      clearTimeout(hideTimer);
      show.stop();
      hide.stop();
    };
  }, [appear, onHidden, toast]);

  if (!toast) return null;

  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + 14, width }]}>
      <Animated.View
        style={[
          styles.toast,
          {
            backgroundColor: colors.text,
            opacity: appear,
            transform: [
              {
                translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }),
              },
            ],
          },
        ]}
      >
        <Text style={[styles.text, { color: colors.sheet }]} numberOfLines={2}>
          {toast.message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 100,
    alignItems: 'center',
    paddingHorizontal: 24,
    elevation: 20,
  },
  toast: {
    maxWidth: '100%',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
