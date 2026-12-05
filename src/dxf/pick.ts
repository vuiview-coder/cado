import { distToSegment2D } from './geometry';
import { Drawing, Shape, SnapKind, SnapPt, Vec3 } from './types';

/** Tìm đối tượng gần điểm chạm nhất (trong bán kính tol, đơn vị bản vẽ). */
export function pickShape(d: Drawing, p: Vec3, tol: number, includeDims = true): Shape | null {
  let best: Shape | null = null;
  let bestD = Infinity;
  for (const s of d.shapes) {
    if (s.isDimension && !includeDims) continue;
    const b = s.bbox;
    if (p.x < b.minX - tol || p.x > b.maxX + tol || p.y < b.minY - tol || p.y > b.maxY + tol) continue;
    for (const path of s.paths) {
      if (path.length === 1) {
        const dd = Math.hypot(p.x - path[0].x, p.y - path[0].y);
        if (dd < bestD) { bestD = dd; best = s; }
        continue;
      }
      for (let i = 1; i < path.length; i++) {
        // ưu tiên nét vật thể hơn nét kích thước
        const dd = distToSegment2D(p.x, p.y, path[i - 1], path[i]) * (s.isDimension ? 1.5 : 1);
        if (dd < bestD) { bestD = dd; best = s; }
      }
    }
  }
  return bestD <= tol ? best : null;
}

export interface SnapOptions {
  enabled: boolean;
  modes: Record<SnapKind, boolean>;
  ignoreDims: boolean;
}

export const SNAP_LABEL: Record<SnapKind, string> = {
  end: 'Điểm cuối',
  mid: 'Trung điểm',
  center: 'Tâm',
  quad: 'Góc phần tư',
  node: 'Điểm nút',
};

/** Bắt dính vào điểm đặc trưng gần nhất theo các loại đang bật. */
export function snapPoint(d: Drawing, p: Vec3, tol: number, opt?: SnapOptions): { point: Vec3; snapped: SnapKind | null } {
  if (opt && !opt.enabled) return { point: p, snapped: null };
  let best: SnapPt | null = null;
  let bestD = tol;
  for (const s of d.shapes) {
    if (opt?.ignoreDims && s.isDimension) continue;
    const b = s.bbox;
    if (p.x < b.minX - tol || p.x > b.maxX + tol || p.y < b.minY - tol || p.y > b.maxY + tol) continue;
    for (const q of s.snap) {
      if (opt && !opt.modes[q.kind]) continue;
      const dd = Math.hypot(p.x - q.x, p.y - q.y);
      if (dd < bestD) { bestD = dd; best = q; }
    }
  }
  return best ? { point: { x: best.x, y: best.y, z: best.z }, snapped: best.kind } : { point: p, snapped: null };
}
