import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayerInfo } from '../dxf/types';
import { aciToHex, theme } from '../utils/colors';

interface Props {
  visible: boolean;
  layers: LayerInfo[];
  hidden: ReadonlySet<string>;
  onChange: (hidden: Set<string>) => void;
  onClose: () => void;
}

/** Bảng bật/tắt layer, trượt lên từ dưới. */
export default function LayerSheet({ visible, layers, hidden, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const shown = useMemo(
    () => layers.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase())),
    [layers, q],
  );
  const visibleCount = layers.length - layers.filter((l) => hidden.has(l.name)).length;

  const toggle = (name: string) => {
    const next = new Set(hidden);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onChange(next);
  };
  /** Chỉ hiện một layer (giống lệnh LAYISO). */
  const isolate = (name: string) => onChange(new Set(layers.map((l) => l.name).filter((n) => n !== name)));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Đóng" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Layer</Text>
            <Text style={styles.sub}>Đang hiện {visibleCount}/{layers.length}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.doneBtn} accessibilityRole="button">
            <Text style={styles.doneText}>Xong</Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <Pressable onPress={() => onChange(new Set())} style={styles.actBtn} accessibilityRole="button">
            <Text style={styles.actText}>Hiện tất cả</Text>
          </Pressable>
          <Pressable onPress={() => onChange(new Set(layers.map((l) => l.name)))} style={styles.actBtn} accessibilityRole="button">
            <Text style={styles.actText}>Ẩn tất cả</Text>
          </Pressable>
          <Pressable
            onPress={() => onChange(new Set(layers.filter((l) => !hidden.has(l.name)).map((l) => l.name)))}
            style={styles.actBtn}
            accessibilityRole="button"
          >
            <Text style={styles.actText}>Đảo ngược</Text>
          </Pressable>
        </View>

        {layers.length > 8 && (
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Tìm layer…"
            placeholderTextColor={theme.muted}
            style={styles.search}
            accessibilityLabel="Tìm layer"
          />
        )}

        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 8 }}>
          {shown.map((l) => {
            const on = !hidden.has(l.name);
            return (
              <View key={l.name} style={styles.row}>
                <View style={[styles.swatch, { backgroundColor: aciToHex(l.color) }]} />
                <Pressable onLongPress={() => isolate(l.name)} onPress={() => toggle(l.name)} style={{ flex: 1 }} accessibilityHint="Nhấn giữ để chỉ hiện layer này">
                  <Text style={[styles.name, !on && { color: theme.muted }]} numberOfLines={1}>{l.name}</Text>
                  <Text style={styles.count}>{l.count} đối tượng</Text>
                </Pressable>
                <Switch
                  value={on}
                  onValueChange={() => toggle(l.name)}
                  trackColor={{ false: theme.border, true: theme.accent }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel={`Layer ${l.name}`}
                />
              </View>
            );
          })}
          {shown.length === 0 && <Text style={styles.sub}>Không có layer nào khớp.</Text>}
        </ScrollView>
        <Text style={styles.tip}>Mẹo: nhấn giữ tên một layer để chỉ hiện riêng layer đó.</Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { backgroundColor: theme.panel, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingTop: 8, borderTopWidth: 1, borderColor: theme.border },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.border, marginBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { color: theme.text, fontSize: 20, fontWeight: '800' },
  sub: { color: theme.muted, fontSize: 13, marginTop: 2 },
  doneBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: theme.accent },
  doneText: { color: '#14171C', fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  actBtn: { flex: 1, minHeight: 40, borderRadius: 10, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  actText: { color: theme.text, fontSize: 13, fontWeight: '600' },
  search: { minHeight: 44, borderRadius: 10, backgroundColor: theme.card, color: theme.text, paddingHorizontal: 12, marginBottom: 8, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
  swatch: { width: 16, height: 16, borderRadius: 4 },
  name: { color: theme.text, fontSize: 15, fontWeight: '600' },
  count: { color: theme.muted, fontSize: 12, marginTop: 1 },
  tip: { color: theme.muted, fontSize: 12, marginTop: 8 },
});
