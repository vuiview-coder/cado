import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Drawing, Shape } from '../dxf/types';
import { theme } from '../utils/colors';
import { DISPLAY_UNITS, DisplayUnit, Formatter } from '../utils/units';

export type Tab = 'overall' | 'object' | 'dims';

interface Props {
  drawing: Drawing;
  tab: Tab;
  onTab: (t: Tab) => void;
  selected: Shape | null;
  unit: DisplayUnit;
  onUnit: (u: DisplayUnit) => void;
  srcUnit: DisplayUnit; // đơn vị gán cho file không khai báo đơn vị
  onSrcUnit: (u: DisplayUnit) => void;
  fmt: Formatter;
  layerNote?: string; // ghi chú khi đang ẩn bớt layer
}

const TYPE_NAMES: Record<string, string> = {
  LINE: 'Đường thẳng',
  LWPOLYLINE: 'Đa tuyến (Polyline)',
  POLYLINE: 'Đa tuyến (Polyline)',
  CIRCLE: 'Đường tròn',
  ARC: 'Cung tròn',
  ELLIPSE: 'Elip',
  SPLINE: 'Đường cong Spline',
  '3DFACE': 'Mặt 3D',
  SOLID: 'Vùng tô đặc',
  TRACE: 'Vùng tô đặc',
  POINT: 'Điểm',
};

export default function InfoPanel({ drawing, tab, onTab, selected, unit, onUnit, srcUnit, onSrcUnit, fmt, layerNote }: Props) {
  const L = fmt.len;
  const b = drawing.bbox;

  return (
    <View style={styles.panel}>
      <View style={styles.tabs}>
        <TabBtn label="Tổng thể" active={tab === 'overall'} onPress={() => onTab('overall')} />
        <TabBtn label="Đối tượng" active={tab === 'object'} onPress={() => onTab('object')} />
        <TabBtn label={`Kích thước ghi (${drawing.dimensions.length})`} active={tab === 'dims'} onPress={() => onTab('dims')} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {tab === 'overall' && (
          <>
            {b ? (
              <View style={styles.bigRow}>
                <Big label="Dài (X)" value={L(b.maxX - b.minX)} />
                <Big label="Rộng (Y)" value={L(b.maxY - b.minY)} />
                <Big label="Cao (Z)" value={b.maxZ - b.minZ > 1e-9 ? L(b.maxZ - b.minZ) : '0'} hint={b.maxZ - b.minZ > 1e-9 ? undefined : 'bản vẽ 2D'} />
              </View>
            ) : (
              <Text style={styles.muted}>Bản vẽ không có đối tượng nào để đo.</Text>
            )}
            <Text style={styles.note}>Khung bao toàn bộ hình vẽ, không tính nét ghi kích thước.</Text>
            {layerNote && <Text style={[styles.note, { color: theme.accent }]}>{layerNote}</Text>}

            <Text style={styles.label}>Hiển thị theo đơn vị</Text>
            <Chips items={DISPLAY_UNITS} value={unit} onChange={(u) => onUnit(u as DisplayUnit)} />

            <Text style={styles.label}>
              Đơn vị bản vẽ: {drawing.units.toMm ? drawing.units.name : 'không khai báo'}
            </Text>
            {!drawing.units.toMm && (
              <>
                <Text style={styles.note}>File không ghi đơn vị. Chọn 1 đơn vị bản vẽ tương ứng với:</Text>
                <Chips items={DISPLAY_UNITS} value={srcUnit} onChange={(u) => onSrcUnit(u as DisplayUnit)} />
              </>
            )}

            <Text style={styles.label}>Thông tin file</Text>
            <Row k="Số đối tượng" v={String(drawing.stats.total)} />
            <Row k="Phiên bản DXF" v={drawing.version || '—'} />
            {Object.keys(drawing.stats.unsupported).length > 0 && (
              <Row k="Chưa hỗ trợ" v={Object.entries(drawing.stats.unsupported).map(([t, n]) => `${t} (${n})`).join(', ')} />
            )}
            {drawing.warnings.map((w, i) => (
              <Text key={i} style={styles.warn}>⚠ {w}</Text>
            ))}
          </>
        )}

        {tab === 'object' && (
          selected ? (
            <>
              <Text style={styles.title}>{TYPE_NAMES[selected.type] ?? selected.type}</Text>
              <Row k="Layer" v={selected.layer} />
              {selected.fromBlock && <Row k="Thuộc block" v={selected.fromBlock} />}
              {selected.measure.diameter !== undefined && <Row k="Đường kính" v={L(selected.measure.diameter)} strong />}
              {selected.measure.radius !== undefined && <Row k="Bán kính" v={L(selected.measure.radius)} />}
              {selected.measure.angleDeg !== undefined && <Row k="Góc cung" v={fmt.angle(selected.measure.angleDeg)} />}
              {selected.measure.length !== undefined && (
                <Row k={selected.measure.closed ? 'Chu vi' : 'Chiều dài'} v={L(selected.measure.length)} strong />
              )}
              {selected.measure.area !== undefined && <Row k="Diện tích" v={fmt.area(selected.measure.area)} strong />}
              <Text style={styles.label}>Khung bao đối tượng</Text>
              <Row k="Dài (X)" v={L(selected.bbox.maxX - selected.bbox.minX)} />
              <Row k="Rộng (Y)" v={L(selected.bbox.maxY - selected.bbox.minY)} />
              {selected.bbox.maxZ - selected.bbox.minZ > 1e-9 && <Row k="Cao (Z)" v={L(selected.bbox.maxZ - selected.bbox.minZ)} />}
            </>
          ) : (
            <Text style={styles.muted}>Chạm vào một nét trên bản vẽ để xem kích thước của nó.</Text>
          )
        )}

        {tab === 'dims' && (
          drawing.dimensions.length ? (
            drawing.dimensions.map((d, i) => {
              const val = d.isAngle ? fmt.angle(d.value) : L(d.value);
              const raw = d.isAngle ? fmt.angle(d.value) : fmt.num(d.value);
              const shown = d.overrideText ? d.overrideText.replace('<>', raw) : null;
              return (
                <View key={i} style={styles.dimRow}>
                  <Text style={styles.dimKind}>{d.kind}</Text>
                  <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                    <Text style={styles.dimVal}>{val}</Text>
                    {shown && shown !== raw && <Text style={styles.note}>Ghi trên bản vẽ: {shown}</Text>}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.muted}>Bản vẽ không có đường ghi kích thước (DIMENSION).</Text>
          )
        )}
      </ScrollView>
    </View>
  );
}

function TabBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function Big({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.big}>
      <Text style={styles.bigLabel}>{label}</Text>
      <Text style={styles.bigValue} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
      {hint && <Text style={styles.note}>{hint}</Text>}
    </View>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowK}>{k}</Text>
      <Text style={[styles.rowV, strong && { color: theme.accent, fontWeight: '700' }]} selectable>{v}</Text>
    </View>
  );
}

function Chips({ items, value, onChange }: { items: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.chips}>
      {items.map((it) => (
        <Pressable key={it} onPress={() => onChange(it)} style={[styles.chip, it === value && styles.chipActive]}>
          <Text style={[styles.chipText, it === value && { color: '#111' }]}>{it}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: theme.panel, borderTopWidth: 1, borderColor: theme.border, maxHeight: '42%' },
  tabs: { flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8, gap: 6 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: theme.card },
  tabActive: { backgroundColor: theme.accent },
  tabText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#111' },
  body: { padding: 14, paddingBottom: 28 },
  bigRow: { flexDirection: 'row', gap: 8 },
  big: { flex: 1, backgroundColor: theme.card, borderRadius: 10, padding: 10 },
  bigLabel: { color: theme.muted, fontSize: 12 },
  bigValue: { color: theme.text, fontSize: 20, fontWeight: '700', marginTop: 2 },
  label: { color: theme.muted, fontSize: 12, marginTop: 14, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { color: theme.text, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  note: { color: theme.muted, fontSize: 12, marginTop: 4 },
  muted: { color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 12 },
  warn: { color: '#FFC861', fontSize: 12, marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border, gap: 12 },
  rowK: { color: theme.muted, fontSize: 14 },
  rowV: { color: theme.text, fontSize: 14, flexShrink: 1, textAlign: 'right' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: theme.card },
  chipActive: { backgroundColor: theme.accent2 },
  chipText: { color: theme.text, fontSize: 13, fontWeight: '600' },
  dimRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border, gap: 12 },
  dimKind: { color: theme.muted, fontSize: 14 },
  dimVal: { color: theme.text, fontSize: 16, fontWeight: '700' },
});
