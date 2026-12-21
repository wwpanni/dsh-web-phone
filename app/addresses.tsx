import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  loadAddresses,
  loadSelectedId,
  makeId,
  normalizeUrl,
  saveAddresses,
  saveSelectedId,
  type WebAddress,
} from '@/src/storage';

export default function AddressesScreen() {
  const router = useRouter();
  const [list, setList] = useState<WebAddress[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    (async () => {
      setList(await loadAddresses());
      setSelectedId(await loadSelectedId());
    })();
  }, []);

  const add = async () => {
    const normalized = normalizeUrl(url);
    if (!normalized) {
      Alert.alert('地址无效', '请输入完整网址，例如 https://deepseek.example.com');
      return;
    }
    let hostname = normalized;
    try {
      hostname = new URL(normalized).hostname;
    } catch {
      // Keep the raw URL as the name.
    }
    const item: WebAddress = { id: makeId(), name: name.trim() || hostname, url: normalized };
    const next = [...list, item];
    setList(next);
    setUrl('');
    setName('');
    await saveAddresses(next);
  };

  const pick = async (item: WebAddress) => {
    await saveSelectedId(item.id);
    router.back();
  };

  const remove = async (id: string) => {
    const next = list.filter((item) => item.id !== id);
    setList(next);
    await saveAddresses(next);
    if (selectedId === id) {
      const fallback = next[0]?.id ?? null;
      setSelectedId(fallback);
      if (fallback) await saveSelectedId(fallback);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>站点管理</Text>
      </View>

      <FlatList
        data={list}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <TouchableOpacity style={styles.rowMain} onPress={() => void pick(item)}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              <Text style={styles.rowUrl}>{item.url}</Text>
              {item.id === selectedId && <Text style={styles.active}>当前站点</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.delete} onPress={() => void remove(item.id)}>
              <Text style={styles.deleteText}>删除</Text>
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>还没有保存的站点。</Text>}
      />

      <View style={styles.addBox}>
        <TextInput
          style={styles.input}
          placeholder="https://your-dsh.example.com"
          placeholderTextColor="#888"
          value={url}
          onChangeText={setUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextInput
          style={styles.input}
          placeholder="名称（可选）"
          placeholderTextColor="#888"
          value={name}
          onChangeText={setName}
        />
        <TouchableOpacity style={styles.addButton} onPress={() => void add()}>
          <Text style={styles.addButtonText}>添加站点</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  back: { fontSize: 16, color: '#2563eb', width: 70 },
  title: { fontSize: 18, fontWeight: '600', flex: 1, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  rowMain: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '500' },
  rowUrl: { fontSize: 12, color: '#666', marginTop: 4 },
  active: { fontSize: 11, color: '#16a34a', marginTop: 4 },
  delete: { paddingHorizontal: 12, paddingVertical: 8 },
  deleteText: { color: '#dc2626', fontSize: 14 },
  empty: { textAlign: 'center', color: '#888', marginTop: 40 },
  addBox: { padding: 16, borderTopWidth: 1, borderColor: '#eee' },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    fontSize: 14,
  },
  addButton: { backgroundColor: '#2563eb', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  addButtonText: { color: '#fff', fontWeight: '600' },
});
