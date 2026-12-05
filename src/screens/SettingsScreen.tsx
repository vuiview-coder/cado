import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import appJson from '../../app.json';
import { isDwgEngineWarm, preloadDwgEngine } from '../dwg/DwgEngine';
import { SNAP_LABEL } from '../dxf/pick';
import { SnapKind } from '../dxf/types';
import { clearRecent, fmtBytes, listRecent } from '../settings/recent';
import { BACKGROUNDS, Settings, useSettings } from '../settings/settings';
import { theme } from '../utils/colors';
import { fmtAngle, fmtNum } from '../utils/units';

interface Props {
  onClose: () => void;
}

type Opt<T> = { value: T; label: string };

const SOURCE_URL = 'https://github.com/vuiview-coder/cado';

export default function SettingsScreen({ onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { settings: s, update, reset } = useSettings();
  const [recentInfo, setRecentInfo] = useState('');
  const [engine, setEngine] = useState<'idle' | 'loading' | 'ready' | 'error'>(isDwgEngineWarm() ? 'ready' : 'idle');
  const [engineMsg, setEngineMsg] = useState('');

  const refreshRecent = async () => {
    const items = await listRecent();
    const bytes = items.reduce((a, it) => a + it.size, 0);
    setRecentInfo(items.length ? `${items.length} file · ${fmtBytes(bytes)}` : 'Chưa có file nào');
  };
  useEffect(() => { refreshRecent(); }, []);

  const preload = async () => {
    setEngine('loading');
    try {
      await preloadDwgEngine();
      setEngine('ready');
    } catch (e) {
      setEngine('error');
      setEngineMsg((e as Error).message);
    }
  };

  const fmt = { precision: s.precision, decimalStyle: s.decimalStyle, angleFormat: s.angleFormat };
  const example = `${fmtNum(1234.5678, fmt)} mm · ${fmtAngle(45.5, fmt)}`;
  const toggleSnap = (k: SnapKind) => update({ snapModes: { ...s.snapModes, [k]: !s.snapModes[k] } });

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Cài đặt</Text>
        <Pressable onPress={onClose} style={styles.doneBtn} accessibilityRole="button">
          <Text style={styles.doneText}>Xong</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 22 }}>
        <Section title="Đơn vị & độ chính xác">
          <Field label="Đơn vị hiển thị mặc định">
            <Segment<Settings['defaultUnit']>
              value={s.defaultUnit}
              onChange={(v) => update({ defaultUnit: v })}
              options={[
                { value: 'auto', label: 'Theo file' }, { value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' },
                { value: 'm', label: 'm' }, { value: 'inch', label: 'inch' },
              ]}
            />
          </Field>
          <Field label="File không ghi đơn vị: 1 đơn vị bản vẽ =">
            <Segment<Settings['unitlessAs']>
              value={s.unitlessAs}
              onChange={(v) => update({ unitlessAs: v })}
              options={[{ value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' }, { value: 'm', label: 'm' }, { value: 'inch', label: 'inch' }]}
            />
          </Field>
          <Field label="Số chữ số thập phân">
            <Segment<number>
              value={s.precision}
              onChange={(v) => update({ precision: v })}
              options={[{ value: -1, label: 'Tự động' }, ...[0, 1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))]}
            />
          </Field>
          <Field label="Kiểu số">
            <Segment<Settings['decimalStyle']>
              value={s.decimalStyle}
              onChange={(v) => update({ decimalStyle: v })}
              options={[{ value: 'vn', label: '1.234,5 (Việt Nam)' }, { value: 'intl', label: '1,234.5 (Quốc tế)' }]}
            />
          </Field>
          <Field label="Đơn vị góc">
            <Segment<Settings['angleFormat']>
              value={s.angleFormat}
              onChange={(v) => update({ angleFormat: v })}
              options={[{ value: 'deg', label: 'Độ (45,5°)' }, { value: 'dms', label: "Độ-phút-giây" }, { value: 'rad', label: 'Radian' }]}
            />
          </Field>
          <Text style={styles.example}>Ví dụ: {example}</Text>
        </Section>

        <Section title="Bắt điểm (Object Snap)">
          <SwitchRow label="Bắt điểm khi đo" value={s.snapEnabled} onChange={(v) => update({ snapEnabled: v })} />
          {s.snapEnabled && (
            <>
              <Field label="Các loại điểm">
                <View style={styles.chips}>
                  {(Object.keys(SNAP_LABEL) as SnapKind[]).map((k) => (
                    <Chip key={k} label={SNAP_LABEL[k]} active={s.snapModes[k]} onPress={() => toggleSnap(k)} />
                  ))}
                </View>
              </Field>
              <Field label="Vùng bắt (độ nhạy)">
                <Segment<Settings['snapRadius']>
                  value={s.snapRadius}
                  onChange={(v) => update({ snapRadius: v })}
                  options={[{ value: 'small', label: 'Nhỏ' }, { value: 'medium', label: 'Vừa' }, { value: 'large', label: 'Lớn' }]}
                />
              </Field>
              <SwitchRow
                label="Bỏ qua nét ghi kích thước"
                hint="Không bắt vào mũi tên, đường gióng của kích thước"
                value={s.snapIgnoreDims}
                onChange={(v) => update({ snapIgnoreDims: v })}
              />
            </>
          )}
        </Section>

        <Section title="Hiển thị bản vẽ">
          <Field label="Màu nền">
            <View style={styles.chips}>
              {([['dark', 'Xám tối'], ['black', 'Đen'], ['white', 'Trắng']] as const).map(([k, label]) => (
                <Pressable
                  key={k}
                  onPress={() => update({ background: k })}
                  style={[styles.bgOpt, s.background === k && styles.bgOptOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: s.background === k }}
                >
                  <View style={[styles.swatch, { backgroundColor: BACKGROUNDS[k] }]} />
                  <Text style={styles.chipText}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </Field>
          <Field label="Độ dày nét">
            <Segment<Settings['lineWeight']>
              value={s.lineWeight}
              onChange={(v) => update({ lineWeight: v })}
              options={[{ value: 'thin', label: 'Mảnh' }, { value: 'normal', label: 'Vừa' }, { value: 'thick', label: 'Đậm' }]}
            />
          </Field>
          <SwitchRow label="Vẽ đơn sắc" hint="Mọi nét một màu, dễ nhìn khi đo ngoài trời" value={s.monochrome} onChange={(v) => update({ monochrome: v })} />
          <SwitchRow label="Hiện chữ" value={s.showText} onChange={(v) => update({ showText: v })} />
          <SwitchRow label="Hiện kích thước ghi" value={s.showDims} onChange={(v) => update({ showDims: v })} />
        </Section>

        <Section title="File & bộ nhớ">
          <SwitchRow
            label="Lưu danh sách file gần đây"
            hint="Giữ bản sao để mở lại nhanh, không cần chuyển DWG lại"
            value={s.keepRecent}
            onChange={(v) => update({ keepRecent: v })}
          />
          <View style={styles.rowBetween}>
            <Text style={styles.muted}>{recentInfo}</Text>
            <Pressable
              onPress={() =>
                Alert.alert('Xoá lịch sử?', 'Xoá danh sách file gần đây và các bản sao đã lưu trên máy.', [
                  { text: 'Huỷ', style: 'cancel' },
                  { text: 'Xoá', style: 'destructive', onPress: async () => { await clearRecent(); refreshRecent(); } },
                ])
              }
              style={styles.textBtn}
            >
              <Text style={[styles.textBtnText, { color: theme.danger }]}>Xoá lịch sử</Text>
            </Pressable>
          </View>
          <View style={styles.divider} />
          <Text style={styles.label}>Bộ đọc DWG</Text>
          <Text style={styles.muted}>
            {engine === 'ready'
              ? 'Đã sẵn sàng — mở DWG được cả khi không có mạng.'
              : 'Tải trước bộ đọc (~8 MB) để lần đầu mở DWG không cần chờ hay cần mạng.'}
          </Text>
          {engine === 'error' && <Text style={styles.error}>{engineMsg}</Text>}
          {engine !== 'ready' && (
            <Pressable onPress={preload} disabled={engine === 'loading'} style={styles.outlineBtn} accessibilityRole="button">
              {engine === 'loading' ? <ActivityIndicator color={theme.accent} /> : <Text style={styles.outlineText}>Tải sẵn bộ đọc DWG</Text>}
            </Pressable>
          )}
        </Section>

        <Section title="Khác">
          <Pressable
            onPress={() =>
              Alert.alert('Khôi phục mặc định?', 'Mọi cài đặt sẽ trở về như lúc mới cài app.', [
                { text: 'Huỷ', style: 'cancel' },
                { text: 'Khôi phục', onPress: reset },
              ])
            }
            style={styles.outlineBtn}
            accessibilityRole="button"
          >
            <Text style={styles.outlineText}>Khôi phục cài đặt mặc định</Text>
          </Pressable>
          <View style={styles.divider} />
          <Text style={styles.label}>Giới thiệu</Text>
          <Text style={styles.muted}>CADo phiên bản {appJson.expo.version}</Text>
          <Text style={styles.muted}>
            CADo là phần mềm mã nguồn mở theo giấy phép GNU AGPL-3.0. Bạn được tự do dùng, sửa và chia sẻ lại theo cùng giấy phép.
          </Text>
          <Pressable onPress={() => Linking.openURL(SOURCE_URL)} style={styles.outlineBtn} accessibilityRole="link">
            <Text style={styles.outlineText}>Mã nguồn: github.com/vuiview-coder/cado</Text>
          </Pressable>
          <Text style={styles.muted}>
            Đọc DWG bằng LibreDWG (GNU, GPL-3.0) qua thư viện libredwg-web. AutoCAD, DWG là nhãn hiệu của Autodesk.
          </Text>
        </Section>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.rowBetween}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.border, true: theme.accent }}
        thumbColor="#FFFFFF"
        accessibilityLabel={label}
      />
    </View>
  );
}

function Segment<T>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: Opt<T>[] }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Chip key={String(o.value)} label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && { color: '#14171C' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  title: { color: theme.text, fontSize: 24, fontWeight: '800' },
  doneBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: theme.accent },
  doneText: { color: '#14171C', fontWeight: '800', fontSize: 15 },
  sectionTitle: { color: theme.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginLeft: 4 },
  card: { backgroundColor: theme.panel, borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 14, gap: 16 },
  label: { color: theme.text, fontSize: 14, fontWeight: '600' },
  rowLabel: { color: theme.text, fontSize: 15 },
  hint: { color: theme.muted, fontSize: 12, marginTop: 2, lineHeight: 17 },
  muted: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  example: { color: theme.accent2, fontSize: 13 },
  error: { color: '#FF9A9A', fontSize: 13, lineHeight: 19 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 20, backgroundColor: theme.card },
  chipOn: { backgroundColor: theme.accent },
  chipText: { color: theme.text, fontSize: 13, fontWeight: '600' },
  bgOpt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44, borderRadius: 12, backgroundColor: theme.card, borderWidth: 2, borderColor: 'transparent' },
  bgOptOn: { borderColor: theme.accent },
  swatch: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: '#4A5260' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: theme.border },
  outlineBtn: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card },
  outlineText: { color: theme.text, fontSize: 15, fontWeight: '600' },
  textBtn: { paddingHorizontal: 8, paddingVertical: 10 },
  textBtnText: { fontSize: 14, fontWeight: '600' },
});
