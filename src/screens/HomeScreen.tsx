import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { FileIcon, GearIcon } from '../components/Icons';
import Logo from '../components/Logo';
import { fmtBytes, RecentItem, timeAgo } from '../settings/recent';
import { theme } from '../utils/colors';

interface Props {
  loading: string | null; // null = không bận; chuỗi = nội dung đang làm
  error: string | null;
  recent: RecentItem[];
  onOpen: () => void;
  onSample: () => void;
  onOpenRecent: (it: RecentItem) => void;
  onRemoveRecent: (it: RecentItem) => void;
  onSettings: () => void;
}

export default function HomeScreen({ loading, error, recent, onOpen, onSample, onOpenRecent, onRemoveRecent, onSettings }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.brand}>
        <Logo size={56} />
        <Text style={styles.wordmark} accessibilityRole="header">
          CAD<Text style={{ color: theme.accent }}>o</Text>
        </Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={onSettings} style={styles.gear} hitSlop={8} accessibilityLabel="Cài đặt" accessibilityRole="button">
          <GearIcon size={24} color={theme.text} />
        </Pressable>
      </View>

      <Text style={styles.headline}>Mở bản vẽ,{'\n'}đo ngay.</Text>
      <Text style={styles.subtitle}>
        Xem bản vẽ AutoCAD và đo kích thước dài, rộng, cao – không cần máy tính.
      </Text>
      <View style={styles.chips}>
        {['DWG', 'DXF', '2D & 3D'].map((c) => (
          <View key={c} style={styles.chip}>
            <Text style={styles.chipText}>{c}</Text>
          </View>
        ))}
      </View>

      {error && (
        <View style={styles.error}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {recent.length > 0 ? (
        <View style={{ flex: 1, marginTop: 28 }}>
          <Text style={styles.sectionTitle}>Gần đây</Text>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
            {recent.map((it) => (
              <Pressable
                key={it.id}
                onPress={() => onOpenRecent(it)}
                onLongPress={() =>
                  Alert.alert(it.name, 'Xoá file này khỏi danh sách gần đây?', [
                    { text: 'Huỷ', style: 'cancel' },
                    { text: 'Xoá', style: 'destructive', onPress: () => onRemoveRecent(it) },
                  ])
                }
                disabled={!!loading}
                style={({ pressed }) => [styles.recentRow, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityHint="Nhấn giữ để xoá khỏi danh sách"
              >
                <FileIcon size={22} color={it.fromDwg ? theme.accent : theme.accent2} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.recentName} numberOfLines={1}>{it.name}</Text>
                  <Text style={styles.recentMeta}>{timeAgo(it.openedAt)} · {fmtBytes(it.size)}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.accent} size="large" />
          <Text style={styles.loadingText}>{loading}</Text>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]} onPress={onOpen} accessibilityRole="button">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#14171C" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </Svg>
            <Text style={styles.primaryText}>Mở bản vẽ DWG / DXF</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.85 }]} onPress={onSample} accessibilityRole="button">
            <Text style={styles.secondaryText}>Xem bản vẽ mẫu</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.footer}>
        File DWG được tự chuyển đổi ngay trên máy. Lần đầu mở DWG cần Internet để tải bộ đọc (~8 MB).
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg, paddingHorizontal: 28 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: theme.card },
  sectionTitle: { color: theme.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  recentRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border,
  },
  recentName: { color: theme.text, fontSize: 15, fontWeight: '600' },
  recentMeta: { color: theme.muted, fontSize: 12, marginTop: 2 },
  wordmark: { color: theme.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  headline: { color: theme.text, fontSize: 30, fontWeight: '800', lineHeight: 38, marginTop: 32 },
  subtitle: { color: '#C9D1DC', fontSize: 15, lineHeight: 24, marginTop: 12 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 20 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: theme.card },
  chipText: { color: theme.text, fontSize: 13, fontWeight: '600' },
  actions: { gap: 12 },
  primary: {
    height: 56, borderRadius: 14, backgroundColor: theme.accent,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  primaryText: { color: '#14171C', fontSize: 17, fontWeight: '800' },
  secondary: {
    height: 52, borderRadius: 14, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border,
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { color: theme.text, fontSize: 15, fontWeight: '600' },
  loading: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  loadingText: { color: theme.muted, textAlign: 'center' },
  error: {
    marginTop: 24, padding: 14, borderRadius: 12,
    backgroundColor: 'rgba(255,93,93,0.12)', borderWidth: 1, borderColor: theme.danger,
  },
  errorText: { color: '#FFD0D0', fontSize: 14, lineHeight: 20 },
  footer: { color: theme.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 20 },
});
