import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { BBox, Drawing, Shape, Vec3 } from '../dxf/types';
import { aciToHex, theme } from '../utils/colors';

/** Trạng thái khung nhìn, toạ độ tính theo gốc "origin" (tâm bản vẽ) để tránh sai số số thực khi toạ độ lớn. */
interface View2D {
  cx: number;
  cy: number;
  wpp: number; // số đơn vị bản vẽ trên 1 pixel màn hình
}

interface Props {
  drawing: Drawing;
  selected: Shape | null;
  measurePoints: Vec3[];
  showText: boolean;
  showDims: boolean;
  background: string; // mã màu nền
  monochrome: boolean; // vẽ mọi nét một màu
  lineWeight: number; // độ dày nét tính bằng pixel
  fitSignal: number; // tăng giá trị để "vừa màn hình"
  frame?: BBox | null; // khung cố định để căn giữa (bản vẽ đầy đủ) — ẩn layer không làm nhảy khung nhìn
  onTap: (world: Vec3, worldPerPixel: number) => void;
}

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

function pathData(paths: Vec3[][], ox: number, oy: number): string {
  let d = '';
  for (const p of paths) {
    if (p.length < 2) continue;
    d += `M${r4(p[0].x - ox)} ${r4(-(p[0].y - oy))}`;
    for (let i = 1; i < p.length; i++) d += `L${r4(p[i].x - ox)} ${r4(-(p[i].y - oy))}`;
  }
  return d;
}

export default function DrawingCanvas({
  drawing, selected, measurePoints, showText, showDims, background, monochrome, lineWeight, fitSignal, frame, onTap,
}: Props) {
  const onWhite = background.toUpperCase() === '#FFFFFF';
  const mono = onWhite ? '#111111' : '#E8ECF2';
  const colorOf = (aci: number) => (monochrome ? mono : aciToHex(aci, onWhite));
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View2D>({ cx: 0, cy: 0, wpp: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;

  const bbox = frame !== undefined ? frame : drawing.bbox;
  const origin = useMemo(
    () => (bbox ? { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 } : { x: 0, y: 0 }),
    [bbox],
  );

  // Gộp tất cả nét cùng màu thành 1 Path → vẽ nhanh kể cả khi bản vẽ có hàng nghìn đối tượng
  const layers = useMemo(() => {
    const byColor = new Map<string, Vec3[][]>();
    const points: Vec3[] = [];
    for (const s of drawing.shapes) {
      if (s.isDimension && !showDims) continue;
      const key = colorOf(s.color);
      const list = byColor.get(key) ?? [];
      for (const p of s.paths) {
        if (p.length === 1) points.push(p[0]);
        else list.push(p);
      }
      byColor.set(key, list);
    }
    return {
      paths: [...byColor.entries()].map(([color, ps]) => ({ color, d: pathData(ps, origin.x, origin.y) })),
      points,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing, origin, showDims, monochrome, onWhite]);

  const selectedD = useMemo(
    () => (selected ? pathData(selected.paths, origin.x, origin.y) : ''),
    [selected, origin],
  );

  const fit = () => {
    const { w, h } = sizeRef.current;
    if (!w || !h) return;
    if (!bbox) {
      setView({ cx: 0, cy: 0, wpp: 1 });
      return;
    }
    const bw = Math.max(bbox.maxX - bbox.minX, 1e-6);
    const bh = Math.max(bbox.maxY - bbox.minY, 1e-6);
    setView({ cx: 0, cy: 0, wpp: Math.max(bw / (w * 0.88), bh / (h * 0.85)) });
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(fit, [fitSignal, bbox, size.w, size.h]);

  const clampWpp = (wpp: number) => {
    const span = bbox ? Math.max(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY, 1e-6) : 1;
    return Math.min(Math.max(wpp, span / 1e7), span / 10);
  };

  const gesture = useMemo(() => {
    let pinchStart = { view: viewRef.current, fx: 0, fy: 0 };
    let panStart = viewRef.current;

    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onStart((e) => {
        const v0 = viewRef.current;
        const { w, h } = sizeRef.current;
        pinchStart = {
          view: v0,
          fx: v0.cx + (e.focalX - w / 2) * v0.wpp,
          fy: v0.cy - (e.focalY - h / 2) * v0.wpp,
        };
      })
      .onUpdate((e) => {
        const { w, h } = sizeRef.current;
        const wpp = clampWpp(pinchStart.view.wpp / e.scale);
        setView({
          wpp,
          cx: pinchStart.fx - (e.focalX - w / 2) * wpp,
          cy: pinchStart.fy + (e.focalY - h / 2) * wpp,
        });
      });

    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .onStart(() => {
        panStart = viewRef.current;
      })
      .onUpdate((e) => {
        setView({
          wpp: panStart.wpp,
          cx: panStart.cx - e.translationX * panStart.wpp,
          cy: panStart.cy + e.translationY * panStart.wpp,
        });
      });

    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(12)
      .onEnd((e, success) => {
        if (!success) return;
        const v0 = viewRef.current;
        const { w, h } = sizeRef.current;
        const world: Vec3 = {
          x: origin.x + v0.cx + (e.x - w / 2) * v0.wpp,
          y: origin.y + v0.cy - (e.y - h / 2) * v0.wpp,
          z: 0,
        };
        onTapRef.current(world, v0.wpp);
      });

    return Gesture.Race(Gesture.Simultaneous(pinch, pan), tap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, bbox]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
  };

  const { w, h } = size;
  const px = view.wpp; // 1 pixel tính theo đơn vị bản vẽ
  const viewBox = `${view.cx - (w / 2) * px} ${-view.cy - (h / 2) * px} ${w * px} ${h * px}`;
  const toSvg = (p: Vec3) => ({ x: p.x - origin.x, y: -(p.y - origin.y) });
  const selPoint = selected?.paths.length === 1 && selected.paths[0].length === 1 ? toSvg(selected.paths[0][0]) : null;

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.wrap, { backgroundColor: background }]} onLayout={onLayout} collapsable={false}>
        {w > 0 && h > 0 && (
          <Svg width={w} height={h} viewBox={viewBox}>
            {layers.paths.map((l) => (
              <Path key={l.color} d={l.d} stroke={l.color} strokeWidth={px * lineWeight} fill="none" strokeLinejoin="round" />
            ))}
            {layers.points.map((p, i) => {
              const q = toSvg(p);
              return <Circle key={`pt${i}`} cx={q.x} cy={q.y} r={px * 1.8} fill={onWhite ? '#555555' : theme.muted} />;
            })}
            {showText &&
              drawing.texts.slice(0, 800).map((t, i) => {
                if (t.isDimension && !showDims) return null;
                if (t.height / px < 4) return null; // chữ quá nhỏ ở mức zoom này → ẩn cho đỡ rối
                const q = toSvg(t.pos);
                return (
                  <SvgText
                    key={`t${i}`}
                    x={q.x}
                    y={q.y}
                    fontSize={t.height}
                    fill={colorOf(t.color)}
                    opacity={0.85}
                    rotation={-t.rotationDeg}
                    origin={`${q.x}, ${q.y}`}
                  >
                    {t.text}
                  </SvgText>
                );
              })}
            {selected && (
              <G>
                <Path d={selectedD} stroke={theme.accent} strokeWidth={px * 3.5} fill="none" strokeLinejoin="round" />
                {selPoint && <Circle cx={selPoint.x} cy={selPoint.y} r={px * 6} fill={theme.accent} />}
              </G>
            )}
            {measurePoints.length === 2 && (
              <Line
                x1={toSvg(measurePoints[0]).x}
                y1={toSvg(measurePoints[0]).y}
                x2={toSvg(measurePoints[1]).x}
                y2={toSvg(measurePoints[1]).y}
                stroke={theme.accent2}
                strokeWidth={px * 2.5}
                strokeDasharray={`${px * 8} ${px * 5}`}
              />
            )}
            {measurePoints.map((p, i) => {
              const q = toSvg(p);
              return (
                <G key={`m${i}`}>
                  <Circle cx={q.x} cy={q.y} r={px * 7} fill="none" stroke={theme.accent2} strokeWidth={px * 2} />
                  <Circle cx={q.x} cy={q.y} r={px * 2.5} fill={theme.accent2} />
                </G>
              );
            })}
          </Svg>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden' },
});
