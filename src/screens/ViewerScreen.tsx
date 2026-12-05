import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DrawingCanvas from '../components/DrawingCanvas';
import { GearIcon } from '../components/Icons';
import InfoPanel, { Tab } from '../components/InfoPanel';
import LayerSheet from '../components/LayerSheet';
import { filterLayers } from '../dxf/parser';
import { pickShape, SNAP_LABEL, snapPoint } from '../dxf/pick';
import { Drawing, Shape, SnapKind, Vec3 } from '../dxf/types';
import { BACKGROUNDS, LINE_WEIGHT_PX, SNAP_RADIUS_PX, useSettings } from '../settings/settings';
import { theme } from '../utils/colors';
import { shareDxf } from '../utils/openFile';
import { DisplayUnit, makeFormatter, MM_PER } from '../utils/units';

type Mode = 'select' | 'measure';

interface Props {
  drawing: Drawing;
  fileName: string;
  dxfText: string;
  convertedFromDwg: boolean;
  onClose: () => void;
  onSettings: () => void;
}

/** Đơn vị hiển thị khi mở file: theo cài đặt, hoặc theo đơn vị ghi trong file. */
function initialUnit(d: Drawing, pref: 'auto' | DisplayUnit, unitlessAs: DisplayUnit): DisplayUnit {
  if (pref !== 'auto') return pref;
  const n = d.units.name;
  if (n === 'mm' || n === 'cm' || n === 'm') return n;
  if (n === 'inch' || n === 'feet') return 'inch';
  return d.units.toMm ? 'mm' : unitlessAs;
}

export default function ViewerScreen({ drawing, fileName, dxfText, convertedFromDwg, onClose, onSettings }: Props) {
  const insets = useSafeAreaInsets();
  const { settings } = useSettings();
  const [mode, setMode] = useState<Mode>('select');
  const [selected, setSelected] = useState<Shape | null>(null);
  const [measurePts, setMeasurePts] = useState<Vec3[]>([]);
  const [lastSnap, setLastSnap] = useState<SnapKind | null>(null);
  const [tab, setTab] = useState<Tab>('overall');
  const [unit, setUnit] = useState<DisplayUnit>(() => initialUnit(drawing, settings.defaultUnit, settings.unitlessAs));
  const [srcUnit, setSrcUnit] = useState<DisplayUnit>(settings.unitlessAs);
  const [fitSignal, setFitSignal] = useState(0);
  const [showText, setShowText] = useState(settings.showText);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [showLayers, setShowLayers] = useState(false);

  // Bản vẽ sau khi ẩn layer: dùng cho vẽ, chọn, bắt điểm và kích thước tổng thể
  const view = useMemo(() => filterLayers(drawing, hidden), [drawing, hidden]);
  useEffect(() => {
    setSelected((s) => (s && hidden.has(s.layer) ? null : s));
    setMeasurePts([]);
  }, [hidden]);

  // Khi đổi cài đặt trong lúc đang xem → áp dụng ngay
  useEffect(() => setShowText(settings.showText), [settings.showText]);
  useEffect(() => setSrcUnit(settings.unitlessAs), [settings.unitlessAs]);
  useEffect(() => {
    if (settings.defaultUnit !== 'auto') setUnit(settings.defaultUnit);
  }, [settings.defaultUnit]);

  const srcToMm = drawing.units.toMm ?? MM_PER[srcUnit];
  const fmt = useMemo(
    () => makeFormatter(srcToMm, unit, settings),
    [srcToMm, unit, settings],
  );

  const onTap = useCallback(
    (world: Vec3, wpp: number) => {
      const tol = SNAP_RADIUS_PX[settings.snapRadius] * wpp;
      if (mode === 'select') {
        const s = pickShape(view, world, Math.max(tol, 14 * wpp), settings.showDims);
        setSelected(s);
        if (s) setTab('object');
      } else {
        const { point, snapped } = snapPoint(view, world, tol, {
          enabled: settings.snapEnabled,
          modes: settings.snapModes,
          ignoreDims: settings.snapIgnoreDims || !settings.showDims,
        });
        setLastSnap(snapped);
        setMeasurePts((pts) => (pts.length >= 2 ? [point] : [...pts, point]));
      }
    },
    [mode, view, settings],
  );

  const saveDxf = async () => {
    try {
      await shareDxf(fileName, dxfText);
    } catch (e) {
      Alert.alert('Không lưu được', (e as Error).message);
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setMeasurePts([]);
    if (m === 'measure') setSelected(null);
  };

  const snapText = lastSnap ? ` · bắt ${SNAP_LABEL[lastSnap].toLowerCase()}` : '';
  let hint = settings.snapEnabled
    ? 'Chạm điểm thứ nhất (tự bắt điểm cuối, trung điểm, tâm…)'
    : 'Chạm điểm thứ nhất (đang tắt bắt điểm)';
  if (measurePts.length === 1) hint = `Đã chọn điểm 1${snapText} — chạm điểm thứ hai`;

  let result: { d: string; dx: string; dy: string; dz?: string; ang: string } | null = null;
  if (measurePts.length === 2) {
    const [a, b] = measurePts;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    result = {
      d: fmt.len(Math.hypot(dx, dy, dz)),
      dx: fmt.len(Math.abs(dx)),
      dy: fmt.len(Math.abs(dy)),
      dz: Math.abs(dz) > 1e-9 ? fmt.len(Math.abs(dz)) : undefined,
      ang: fmt.angle(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360),
    };
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={8} accessibilityLabel="Quay lại">
          <Text style={styles.iconText}>‹</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.fileName} numberOfLines={1}>{fileName}</Text>
          {convertedFromDwg && <Text style={styles.badge}>Đã tự chuyển DWG → DXF</Text>}
        </View>
        {convertedFromDwg && (
          <Pressable onPress={saveDxf} style={styles.smallBtn}>
            <Text style={styles.smallBtnText}>Lưu DXF</Text>
          </Pressable>
        )}
        <Pressable onPress={onSettings} style={styles.iconBtn} hitSlop={8} accessibilityLabel="Cài đặt">
          <GearIcon size={22} color={theme.text} />
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <DrawingCanvas
          drawing={view}
          frame={drawing.bbox}
          selected={selected}
          measurePoints={measurePts}
          showText={showText}
          showDims={settings.showDims}
          background={BACKGROUNDS[settings.background]}
          monochrome={settings.monochrome}
          lineWeight={LINE_WEIGHT_PX[settings.lineWeight]}
          fitSignal={fitSignal}
          onTap={onTap}
        />

        {/* Công cụ bên phải */}
        <View style={styles.toolCol}>
          <ToolBtn label="Layer" badge={hidden.size ? String(drawing.layers.length - hidden.size) : undefined} onPress={() => setShowLayers(true)} />
          <ToolBtn label="Chữ" active={showText} onPress={() => setShowText((v) => !v)} />
          <ToolBtn label="Vừa khung" onPress={() => setFitSignal((n) => n + 1)} />
        </View>

        <View style={styles.modeBar}>
          <ModeBtn label="Chọn" active={mode === 'select'} onPress={() => switchMode('select')} />
          <ModeBtn label="Đo 2 điểm" active={mode === 'measure'} onPress={() => switchMode('measure')} />
        </View>

        {mode === 'measure' && (
          <View style={styles.measureCard}>
            {result ? (
              <>
                <Text style={styles.measureMain}>{result.d}</Text>
                <Text style={styles.measureSub}>
                  ΔX {result.dx}   ΔY {result.dy}{result.dz ? `   ΔZ ${result.dz}` : ''}   Góc {result.ang}
                </Text>
                <Text style={styles.measureHint}>Chạm tiếp để đo lại{snapText}</Text>
              </>
            ) : (
              <Text style={styles.measureHint}>{hint}</Text>
            )}
          </View>
        )}
      </View>

      <View style={{ paddingBottom: insets.bottom, backgroundColor: theme.panel }}>
        <InfoPanel
          drawing={view}
          layerNote={hidden.size ? `Theo ${drawing.layers.length - hidden.size}/${drawing.layers.length} layer đang hiện.` : undefined}
          tab={tab}
          onTab={setTab}
          selected={selected}
          unit={unit}
          onUnit={setUnit}
          srcUnit={srcUnit}
          onSrcUnit={setSrcUnit}
          fmt={fmt}
        />
      </View>

      <LayerSheet
        visible={showLayers}
        layers={drawing.layers}
        hidden={hidden}
        onChange={setHidden}
        onClose={() => setShowLayers(false)}
      />
    </View>
  );
}

function ToolBtn({ label, active, badge, onPress }: { label: string; active?: boolean; badge?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.toolBtn, active && styles.toolBtnOn]}
      accessibilityRole="button"
      accessibilityState={active !== undefined ? { selected: active } : undefined}
    >
      <Text style={[styles.toolText, active && { color: '#111' }]}>{label}</Text>
      {badge && (
        <View style={styles.badgeDot}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

function ModeBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.modeBtn, active && styles.modeBtnOn]} accessibilityState={{ selected: active }}>
      <Text style={[styles.modeText, active && { color: '#111' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 6 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: theme.text, fontSize: 32, lineHeight: 34 },
  fileName: { color: theme.text, fontSize: 16, fontWeight: '600' },
  badge: { color: theme.accent2, fontSize: 11, marginTop: 1 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: theme.card },
  smallBtnOn: { backgroundColor: theme.accent2 },
  smallBtnText: { color: theme.text, fontSize: 13, fontWeight: '600' },
  toolCol: { position: 'absolute', top: 10, right: 10, gap: 8, alignItems: 'flex-end' },
  toolBtn: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', backgroundColor: 'rgba(42,48,58,0.92)' },
  toolBtnOn: { backgroundColor: theme.accent2 },
  toolText: { color: theme.text, fontWeight: '700', fontSize: 13 },
  badgeDot: { position: 'absolute', top: -6, left: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#14171C', fontSize: 11, fontWeight: '800' },
  modeBar: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 8 },
  modeBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(42,48,58,0.92)' },
  modeBtnOn: { backgroundColor: theme.accent },
  modeText: { color: theme.text, fontWeight: '700', fontSize: 13 },
  measureCard: {
    position: 'absolute', left: 10, right: 10, bottom: 10, padding: 12, borderRadius: 12,
    backgroundColor: 'rgba(32,37,45,0.95)', borderWidth: 1, borderColor: theme.accent2,
  },
  measureMain: { color: theme.accent2, fontSize: 24, fontWeight: '800' },
  measureSub: { color: theme.text, fontSize: 13, marginTop: 4 },
  measureHint: { color: theme.muted, fontSize: 13, marginTop: 2 },
});
