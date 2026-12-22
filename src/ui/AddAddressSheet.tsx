import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { useTheme } from '@/src/theme';
import { normalizeUrl } from '@/src/storage';
import { PasswordField } from '@/src/ui/PasswordField';

type AddAddressSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  onSave: (url: string, name: string, password: string) => void;
};

export function AddAddressSheet({ onClose, bottomInset, onSave }: AddAddressSheetProps) {
  const { colors } = useTheme();
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const submit = () => {
    const normalized = normalizeUrl(url);
    if (!normalized) {
      setError('请输入完整网址，例如 https://deepseek.example.com');
      return;
    }
    setError(null);
    onSave(normalized, name.trim(), password);
  };

  return (
    <Sheet
      title="添加地址"
      subtitle="输入 DSH 地址并保存"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <TextInput
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
        placeholder="https://deepseek.example.com"
        placeholderTextColor={colors.muted}
        value={url}
        onChangeText={(value) => {
          setUrl(value);
          if (error) setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        keyboardType="url"
        returnKeyType="next"
        onSubmitEditing={() => nameRef.current?.focus()}
      />
      <TextInput
        ref={nameRef}
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
        placeholder="名称（可选）"
        placeholderTextColor={colors.muted}
        value={name}
        onChangeText={setName}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordField
        inputRef={passwordRef}
        value={password}
        onChangeText={setPassword}
        placeholder="登录密码 / 登录令牌（可选）"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      <Pressable
        onPress={submit}
        style={({ pressed }) => [
          styles.saveButton,
          { backgroundColor: colors.accent2 },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.saveText, { color: colors.onAccent }]}>保存并连接</Text>
      </Pressable>
      <View style={styles.hintRow}>
        <Text style={[styles.hint, { color: colors.muted }]}>
          支持局域网 / 公网 / 反向代理（http:// 或 https://）
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  error: { fontSize: 13, marginBottom: 10, marginLeft: 4 },
  saveButton: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 2,
  },
  saveText: { fontSize: 16, fontWeight: '700' },
  hintRow: { alignItems: 'center', marginTop: 14, marginBottom: 6 },
  hint: { fontSize: 12, textAlign: 'center' },
});
