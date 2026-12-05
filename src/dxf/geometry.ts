import { BBox, Vec3 } from './types';

export const v = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

export function pathLength(pts: Vec3[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** Diện tích đa giác kín (công thức Shoelace, trên mặt phẳng XY). */
export function polygonArea(pts: Vec3[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function emptyBBox(): BBox {
  return {
    minX: Infinity, minY: Infinity, minZ: Infinity,
    maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity,
  };
}

export function addPoint(b: BBox, p: Vec3): void {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) return;
  if (p.x < b.minX) b.minX = p.x;
  if (p.y < b.minY) b.minY = p.y;
  if (p.z < b.minZ) b.minZ = p.z;
  if (p.x > b.maxX) b.maxX = p.x;
  if (p.y > b.maxY) b.maxY = p.y;
  if (p.z > b.maxZ) b.maxZ = p.z;
}

export function mergeBBox(into: BBox, b: BBox): void {
  if (!isValidBBox(b)) return;
  addPoint(into, v(b.minX, b.minY, b.minZ));
  addPoint(into, v(b.maxX, b.maxY, b.maxZ));
}

export function isValidBBox(b: BBox): boolean {
  return b.minX <= b.maxX && b.minY <= b.maxY && b.minZ <= b.maxZ;
}

export function bboxOfPaths(paths: Vec3[][]): BBox {
  const b = emptyBBox();
  for (const p of paths) for (const q of p) addPoint(b, q);
  return b;
}

// ---------------------------------------------------------------------------
// Ma trận affine 3D (dạng 3x4) để biến đổi toạ độ block / OCS
// ---------------------------------------------------------------------------

/** [m00 m01 m02 tx, m10 m11 m12 ty, m20 m21 m22 tz] */
export type Mat = [number, number, number, number, number, number, number, number, number, number, number, number];

export const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function apply(m: Mat, p: Vec3): Vec3 {
  return {
    x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3],
    y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7],
    z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11],
  };
}

/** Kết hợp: kết quả = a ∘ b (áp b trước rồi tới a). */
export function mul(a: Mat, b: Mat): Mat {
  const r = new Array(12).fill(0) as Mat;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += a[i * 4 + k] * b[k * 4 + j];
      if (j === 3) s += a[i * 4 + 3];
      r[i * 4 + j] = s;
    }
  }
  return r;
}

export const translate = (x: number, y: number, z: number): Mat => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const scale = (x: number, y: number, z: number): Mat => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export function rotateZ(rad: number): Mat {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
}

/** Ma trận đổi Hệ toạ độ đối tượng (OCS) → WCS theo "Arbitrary Axis Algorithm" của AutoCAD. */
export function ocsToWcs(n: Vec3): Mat {
  const len = Math.hypot(n.x, n.y, n.z) || 1;
  const N = v(n.x / len, n.y / len, n.z / len);
  if (Math.abs(N.x) < 1e-12 && Math.abs(N.y) < 1e-12 && N.z > 0) return IDENTITY;
  const cross = (a: Vec3, b: Vec3) => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const norm = (a: Vec3) => {
    const l = Math.hypot(a.x, a.y, a.z) || 1;
    return v(a.x / l, a.y / l, a.z / l);
  };
  const Ax = Math.abs(N.x) < 1 / 64 && Math.abs(N.y) < 1 / 64 ? norm(cross(v(0, 1, 0), N)) : norm(cross(v(0, 0, 1), N));
  const Ay = norm(cross(N, Ax));
  return [Ax.x, Ay.x, N.x, 0, Ax.y, Ay.y, N.y, 0, Ax.z, Ay.z, N.z, 0];
}

// ---------------------------------------------------------------------------
// Rời rạc hoá đường cong
// ---------------------------------------------------------------------------

export function arcPoints(cx: number, cy: number, z: number, r: number, startRad: number, sweepRad: number): Vec3[] {
  const n = Math.max(4, Math.ceil((Math.abs(sweepRad) / (2 * Math.PI)) * 96));
  const pts: Vec3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = startRad + (sweepRad * i) / n;
    pts.push(v(cx + r * Math.cos(a), cy + r * Math.sin(a), z));
  }
  return pts;
}

/** Đoạn cong của polyline theo hệ số bulge. Trả về các điểm (không gồm điểm đầu) + bán kính + độ dài cung. */
export function bulgeSegment(p1: Vec3, p2: Vec3, bulge: number): { pts: Vec3[]; length: number; radius: number } {
  const c = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (Math.abs(bulge) < 1e-12 || c === 0) return { pts: [p2], length: c, radius: 0 };
  const theta = 4 * Math.atan(bulge);
  const k = (1 - bulge * bulge) / (4 * bulge);
  const cx = (p1.x + p2.x) / 2 - (p2.y - p1.y) * k;
  const cy = (p1.y + p2.y) / 2 + (p2.x - p1.x) * k;
  const r = (c * (1 + bulge * bulge)) / (4 * Math.abs(bulge));
  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const pts = arcPoints(cx, cy, p1.z, r, a1, theta).slice(1);
  pts[pts.length - 1] = p2;
  return { pts, length: Math.abs(r * theta), radius: r };
}

/** Đánh giá đường B-spline (có thể là NURBS) bằng thuật toán de Boor. */
export function bsplinePoints(ctrl: Vec3[], knots: number[], degree: number, weights: number[]): Vec3[] | null {
  const n = ctrl.length;
  const p = degree;
  if (n < 2 || p < 1 || knots.length !== n + p + 1) return null;
  const w = weights.length === n ? weights : new Array(n).fill(1);
  const lo = knots[p];
  const hi = knots[n];
  if (!(hi > lo)) return null;
  const samples = Math.min(400, Math.max(32, n * 12));
  const out: Vec3[] = [];
  for (let s = 0; s <= samples; s++) {
    let t = lo + ((hi - lo) * s) / samples;
    if (s === samples) t = hi - (hi - lo) * 1e-9;
    let k = p;
    while (k < n - 1 && knots[k + 1] <= t) k++;
    const d: { x: number; y: number; z: number; w: number }[] = [];
    for (let j = 0; j <= p; j++) {
      const c = ctrl[j + k - p];
      const wj = w[j + k - p];
      d.push({ x: c.x * wj, y: c.y * wj, z: c.z * wj, w: wj });
    }
    for (let r = 1; r <= p; r++) {
      for (let j = p; j >= r; j--) {
        const i = j + k - p;
        const den = knots[i + p - r + 1] - knots[i];
        const a = den === 0 ? 0 : (t - knots[i]) / den;
        d[j] = {
          x: (1 - a) * d[j - 1].x + a * d[j].x,
          y: (1 - a) * d[j - 1].y + a * d[j].y,
          z: (1 - a) * d[j - 1].z + a * d[j].z,
          w: (1 - a) * d[j - 1].w + a * d[j].w,
        };
      }
    }
    const r = d[p];
    out.push(v(r.x / r.w, r.y / r.w, r.z / r.w));
  }
  return out;
}

/** Khoảng cách từ điểm tới đoạn thẳng trên mặt phẳng XY. */
export function distToSegment2D(px: number, py: number, a: Vec3, b: Vec3): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((px - a.x) * dx + (py - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}
