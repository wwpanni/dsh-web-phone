import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import type { RefObject } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/src/theme';

type PasswordFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputRef?: RefObject<TextInput | null>;
  returnKeyType?: 'done' | 'next';
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
};

/** Password / login-token input with a show-hide eye toggle. */
export function PasswordField({
  value,
  onChangeText,
  placeholder,
  containerStyle,
  inputRef,
  returnKeyType,
  onSubmitEditing,
  autoFocus,
}: PasswordFieldProps) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.border },
        containerStyle,
      ]}
    >
      <TextInput
        ref={inputRef}
        style={[styles.input, { color: colors.text }]}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        secureTextEntry={!visible}
        textContentType="password"
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        autoFocus={autoFocus}
      />
      <Pressable
        onPress={() => setVisible((previous) => !previous)}
        hitSlop={8}
        accessibilityLabel={visible ? '隐藏密码' : '显示密码'}
        style={styles.eyeButton}
      >
        <Ionicons
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={20}
          color={colors.muted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
  },
  eyeButton: {
    paddingLeft: 10,
    paddingVertical: 8,
  },
});
