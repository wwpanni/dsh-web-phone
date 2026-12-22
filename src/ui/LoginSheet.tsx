import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Sheet } from '@/src/ui/Sheet';
import { useTheme } from '@/src/theme';

type LoginSheetProps = {
  onClose: () => void;
  bottomInset?: number;
  /** Whether a password/token is already saved for the current address. */
  saved: boolean;
  /** Saved username, used to prefill the optional account field. */
  savedUsername?: string;
  onSave: (password: string | null, username: string) => void;
  onClear: () => void;
};

export function LoginSheet({
  onClose,
  bottomInset,
  saved,
  savedUsername,
  onSave,
  onClear,
}: LoginSheetProps) {
  const { colors } = useTheme();
  const [username, setUsername] = useState(savedUsername ?? '');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!saved && !password.trim()) {
      setError('请输入登录密码或登录令牌');
      return;
    }
    setError(null);
    onSave(password.trim() ? password : null, username);
  };

  const askClear = () => {
    Alert.alert('清除登录密码', '会删除本机保存的登录密码，之后登录过期需要手动登录。', [
      { text: '取消', style: 'cancel' },
      { text: '确定清除', style: 'destructive', onPress: onClear },
    ]);
  };

  return (
    <Sheet
      title="自动登录"
      subtitle="登录过期时自动填写并登录当前 DSH"
      onClose={onClose}
      bottomInset={bottomInset}
    >
      <Text style={[styles.label, { color: colors.muted }]}>账号（可选）</Text>
      <TextInput
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
        placeholder="网页登录页有账号输入框时填写"
        placeholderTextColor={colors.muted}
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="username"
      />

      <Text style={[styles.label, { color: colors.muted }]}>
        登录密码 / 登录令牌{saved ? '（已保存，输入新值可替换）' : ''}
      </Text>
      <View
        style={[
          styles.passwordRow,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <TextInput
          style={[styles.passwordInput, { color: colors.text }]}
          placeholder={saved ? '已保存 • 输入新密码以替换' : '输入密码或粘贴登录令牌 / 登录链接'}
          placeholderTextColor={colors.muted}
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          secureTextEntry={!visible}
          textContentType="password"
          returnKeyType="done"
          onSubmitEditing={submit}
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

      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}

      <View
        style={[
          styles.notice,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent} />
        <Text style={[styles.noticeText, { color: colors.muted }]}>
          密码只加密保存在本机安全存储，不会上传到云端或同步；保存后只在当前这个 DSH
          地址的登录页自动填写并提交。若 DSH 要求登录令牌，可粘贴带 ?token=
          的登录链接。
        </Text>
      </View>

      <Pressable
        onPress={submit}
        style={({ pressed }) => [
          styles.saveButton,
          { backgroundColor: colors.accent2 },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={[styles.saveText, { color: colors.onAccent }]}>
          {saved ? '更新密码并保持自动登录' : '保存并开启自动登录'}
        </Text>
      </Pressable>

      {saved ? (
        <Pressable
          onPress={askClear}
          style={({ pressed }) => [
            styles.clearButton,
            { borderColor: 'rgba(248, 113, 113, 0.35)', backgroundColor: 'rgba(248, 113, 113, 0.10)' },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={[styles.clearText, { color: colors.danger }]}>清除本机保存的登录密码</Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, marginLeft: 4, marginBottom: 6, marginTop: 2 },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 6,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
  },
  eyeButton: { padding: 10 },
  error: { fontSize: 13, marginBottom: 10, marginLeft: 4 },
  notice: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  saveButton: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 2,
  },
  saveText: { fontSize: 16, fontWeight: '700' },
  clearButton: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  clearText: { fontSize: 14, fontWeight: '600' },
});
