import {
  addPoint, apply, arcPoints, bboxOfPaths, bsplinePoints, bulgeSegment, dist, emptyBBox,
  IDENTITY, isValidBBox, Mat, mergeBBox, mul, ocsToWcs, pathLength, polygonArea, rotateZ,
  scale, translate, v,
} from './geometry';
import {
  DimensionItem, DimensionKind, Drawing, Shape, ShapeMeasure, SnapKind, SnapPt, TextItem, UnitInfo, Vec3,
} from './types';

/** Gắn loại cho điểm bắt dính. */
const S = (kind: SnapKind, ...pts: Vec3[]): SnapPt[] => pts.map((p) => ({ ...p, kind }));
const midpoint = (a: Vec3, b: Vec3): Vec3 => v((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);

export class DxfError extends Error {}

type Pair = [number, string];

interface Rec {
  type: string;
  pairs: Pair[];
  children?: Rec[]; // VERTEX của POLYLINE
}

interface Block {
  name: string;
  base: Vec3;
  entities: Rec[];
}

interface Layer {
  color: number;
  visible: boolean;
}

// ---------------------------------------------------------------------------
// Đọc cặp (mã nhóm, giá trị)
// ---------------------------------------------------------------------------

function readPairs(text: string): Pair[] {
  if (text.startsWith('AutoCAD Binary DXF')) {
    throw new DxfError('File DXF dạng nhị phân (binary) chưa được hỗ trợ. Hãy lưu lại dưới dạng DXF ASCII.');
  }
  const lines = text.split(/\r\n|\r|\n/);
  const pairs: Pair[] = [];
  let i = 0;
  while (i + 1 < lines.length) {
    const code = Number(lines[i].trim());
    if (lines[i].trim() === '' || !Number.isInteger(code)) {
      i += 1; // lệch dòng → bỏ qua 1 dòng để bắt lại nhịp
      continue;
    }
    pairs.push([code, lines[i + 1]]);
    i += 2;
  }
  if (pairs.length === 0) throw new DxfError('File rỗng hoặc không phải định dạng DXF.');
  return pairs;
}

/** Tách thành các SECTION, mỗi section là danh sách record bắt đầu bằng mã 0. */
function readSections(pairs: Pair[]): Map<string, Rec[]> {
  const sections = new Map<string, Rec[]>();
  let i = 0;
  while (i < pairs.length) {
    const [c, val] = pairs[i];
    if (c === 0 && val.trim() === 'SECTION') {
      const name = pairs[i + 1]?.[0] === 2 ? pairs[i + 1][1].trim() : '';
      i += 2;
      const recs: Rec[] = [];
      let cur: Rec | null = null;
      while (i < pairs.length) {
        const [code, value] = pairs[i];
        if (code === 0) {
          const t = value.trim();
          if (t === 'ENDSEC') break;
          cur = { type: t, pairs: [] };
          recs.push(cur);
        } else if (cur) {
          cur.pairs.push([code, value]);
        } else if (name === 'HEADER') {
          // HEADER không có mã 0 cho từng biến
          cur = { type: '$HEADER', pairs: [[code, value]] };
          recs.push(cur);
        }
        i++;
      }
      sections.set(name, recs);
    }
    i++;
  }
  return sections;
}

// tiện ích lấy giá trị theo mã nhóm
const str = (r: Rec, code: number, def = ''): string => {
  const p = r.pairs.find((q) => q[0] === code);
  return p ? p[1].trim() : def;
};
const num = (r: Rec, code: number, def = 0): number => {
  const p = r.pairs.find((q) => q[0] === code);
  if (!p) return def;
  const n = parseFloat(p[1]);
  return Number.isFinite(n) ? n : def;
};
const nums = (r: Rec, code: number): number[] =>
  r.pairs.filter((q) => q[0] === code).map((q) => parseFloat(q[1]));
const pt = (r: Rec, base: number, def: Vec3 = v()): Vec3 =>
  v(num(r, base, def.x), num(r, base + 10, def.y), num(r, base + 20, def.z));
const extrusion = (r: Rec): Vec3 => v(num(r, 210, 0), num(r, 220, 0), num(r, 230, 1));

/** Danh sách điểm theo thứ tự xuất hiện của mã x (vd 10/20/30). */
function pointList(r: Rec, xCode: number): Vec3[] {
  const out: Vec3[] = [];
  for (const [c, val] of r.pairs) {
    const n = parseFloat(val);
    if (c === xCode) out.push(v(n, 0, 0));
    else if (c === xCode + 10 && out.length) out[out.length - 1].y = n;
    else if (c === xCode + 20 && out.length) out[out.length - 1].z = n;
  }
  return out;
}

/** Gom VERTEX ... SEQEND vào POLYLINE (và ATTRIB vào INSERT thì bỏ qua). */
function groupEntities(recs: Rec[]): Rec[] {
  const out: Rec[] = [];
  let poly: Rec | null = null;
  let insertWithAttribs = false;
  for (const r of recs) {
    if (poly) {
      if (r.type === 'VERTEX') { poly.children!.push(r); continue; }
      poly = null;
      if (r.type === 'SEQEND') continue;
    }
    if (insertWithAttribs) {
      if (r.type === 'ATTRIB') continue;
      insertWithAttribs = false;
      if (r.type === 'SEQEND') continue;
    }
    if (r.type === 'POLYLINE') {
      poly = { ...r, children: [] };
      out.push(poly);
      continue;
    }
    if (r.type === 'INSERT' && num(r, 66, 0) === 1) insertWithAttribs = true;
    out.push(r);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Đơn vị
// ---------------------------------------------------------------------------

const UNITS: Record<number, [string, number]> = {
  1: ['inch', 25.4],
  2: ['feet', 304.8],
  3: ['mile', 1609344],
  4: ['mm', 1],
  5: ['cm', 10],
  6: ['m', 1000],
  7: ['km', 1e6],
  8: ['microinch', 25.4e-6],
  9: ['mil', 0.0254],
  10: ['yard', 914.4],
  11: ['angstrom', 1e-7],
  12: ['nm', 1e-6],
  13: ['micron', 1e-3],
  14: ['dm', 100],
};

function unitInfo(code: number): UnitInfo {
  const u = UNITS[code];
  return u ? { code, name: u[0], toMm: u[1] } : { code, name: 'Không khai báo', toMm: null };
}

// ---------------------------------------------------------------------------
// Chuyển đối tượng thành hình học
// ---------------------------------------------------------------------------

interface Ctx {
  blocks: Map<string, Block>;
  layers: Map<string, Layer>;
  shapes: Shape[];
  texts: TextItem[];
  dimensions: DimensionItem[];
  byType: Record<string, number>;
  unsupported: Record<string, number>;
  warnings: Set<string>;
  nextId: number;
}

function resolveColor(ctx: Ctx, r: Rec, layer: string, inherited: number): number {
  const c = num(r, 62, 256);
  if (c === 0) return inherited; // BYBLOCK
  if (c === 256) return Math.abs(ctx.layers.get(layer)?.color ?? 7) || 7; // BYLAYER
  return Math.abs(c) || 7;
}

function pushShape(
  ctx: Ctx, type: string, layer: string, color: number, m: Mat,
  localPaths: Vec3[][], localSnap: SnapPt[], measure: ShapeMeasure, fromBlock?: string, isDimension?: boolean,
): void {
  const paths = localPaths.map((p) => p.map((q) => apply(m, q))).filter((p) => p.length > 0);
  if (!paths.length) return;
  const snap = localSnap.map((q) => ({ ...apply(m, q), kind: q.kind }));
  // Nếu có phép co giãn (block scale), tính lại số đo từ hình đã biến đổi
  const scaled = Math.abs(Math.hypot(m[0], m[4], m[8]) - 1) > 1e-9 || Math.abs(Math.hypot(m[1], m[5], m[9]) - 1) > 1e-9;
  let ms = measure;
  if (scaled) {
    ms = { ...measure };
    if (ms.length !== undefined) ms.length = paths.reduce((s, p) => s + pathLength(p), 0);
    if (ms.area !== undefined) ms.area = polygonArea(paths[0]);
    const k = Math.sqrt(Math.abs(m[0] * m[5] - m[1] * m[4]));
    if (ms.radius !== undefined) ms.radius *= k;
    if (ms.diameter !== undefined) ms.diameter *= k;
  }
  ctx.shapes.push({
    id: ctx.nextId++, type, layer, color, paths, snap, measure: ms,
    bbox: bboxOfPaths(paths), fromBlock, isDimension,
  });
}

function processEntity(ctx: Ctx, r: Rec, parent: Mat, inheritedColor: number, depth: number, fromBlock?: string, isDim?: boolean): void {
  const layer = str(r, 8, '0');
  const lay = ctx.layers.get(layer);
  if (lay && !lay.visible) return;
  if (num(r, 60, 0) === 1) return; // đối tượng ẩn
  if (num(r, 67, 0) === 1 && depth === 0) return; // nằm ở Paper space → bỏ qua, chỉ lấy Model space

  const color = resolveColor(ctx, r, layer, inheritedColor);
  if (depth === 0) ctx.byType[r.type] = (ctx.byType[r.type] || 0) + 1;
  const ocs = mul(parent, ocsToWcs(extrusion(r)));
  const add = (paths: Vec3[][], snap: SnapPt[], m: ShapeMeasure, mat: Mat = ocs) =>
    pushShape(ctx, r.type, layer, color, mat, paths, snap, m, fromBlock, isDim);

  switch (r.type) {
    case 'LINE': {
      const a = pt(r, 10);
      const b = pt(r, 11);
      add([[a, b]], [...S('end', a, b), ...S('mid', midpoint(a, b))], { length: dist(a, b) }, parent);
      break;
    }
    case 'POINT': {
      const a = pt(r, 10);
      add([[a]], S('node', a), {}, parent);
      break;
    }
    case 'CIRCLE': {
      const c = pt(r, 10);
      const rad = num(r, 40);
      const pts = arcPoints(c.x, c.y, c.z, rad, 0, 2 * Math.PI);
      add([pts], [...S('center', c), ...S('quad', v(c.x + rad, c.y, c.z), v(c.x - rad, c.y, c.z), v(c.x, c.y + rad, c.z), v(c.x, c.y - rad, c.z))], {
        radius: rad, diameter: 2 * rad, length: 2 * Math.PI * rad, area: Math.PI * rad * rad, closed: true,
      });
      break;
    }
    case 'ARC': {
      const c = pt(r, 10);
      const rad = num(r, 40);
      const s = (num(r, 50) * Math.PI) / 180;
      let e = (num(r, 51) * Math.PI) / 180;
      while (e <= s) e += 2 * Math.PI;
      const pts = arcPoints(c.x, c.y, c.z, rad, s, e - s);
      const am = (s + e) / 2;
      add([pts], [...S('center', c), ...S('end', pts[0], pts[pts.length - 1]), ...S('mid', v(c.x + rad * Math.cos(am), c.y + rad * Math.sin(am), c.z))], {
        radius: rad, diameter: 2 * rad, length: rad * (e - s), angleDeg: ((e - s) * 180) / Math.PI,
      });
      break;
    }
    case 'ELLIPSE': {
      const c = pt(r, 10);
      const maj = pt(r, 11);
      const ratio = num(r, 40, 1);
      const n = extrusion(r);
      const sign = n.z < 0 ? -1 : 1;
      const min = v(-maj.y * ratio * sign, maj.x * ratio * sign, 0);
      const s = num(r, 41, 0);
      let e = num(r, 42, 2 * Math.PI);
      while (e <= s) e += 2 * Math.PI;
      const steps = Math.max(16, Math.ceil(((e - s) / (2 * Math.PI)) * 128));
      const pts: Vec3[] = [];
      for (let i = 0; i <= steps; i++) {
        const u = s + ((e - s) * i) / steps;
        pts.push(v(c.x + maj.x * Math.cos(u) + min.x * Math.sin(u), c.y + maj.y * Math.cos(u) + min.y * Math.sin(u), c.z));
      }
      const full = Math.abs(e - s - 2 * Math.PI) < 1e-6;
      const a = Math.hypot(maj.x, maj.y);
      add([pts], [...S('center', c), ...S(full ? 'quad' : 'end', pts[0], pts[pts.length - 1])], {
        length: pathLength(pts), closed: full, area: full ? Math.PI * a * a * ratio : undefined,
      }, parent);
      break;
    }
    case 'LWPOLYLINE': {
      const elev = num(r, 38, 0);
      const verts: { p: Vec3; bulge: number }[] = [];
      for (const [c, val] of r.pairs) {
        const n = parseFloat(val);
        if (c === 10) verts.push({ p: v(n, 0, elev), bulge: 0 });
        else if (c === 20 && verts.length) verts[verts.length - 1].p.y = n;
        else if (c === 42 && verts.length) verts[verts.length - 1].bulge = n;
      }
      polylineShape(add, verts, (num(r, 70) & 1) === 1);
      break;
    }
    case 'POLYLINE': {
      const flags = num(r, 70);
      const kids = r.children || [];
      if (flags & 64) {
        // Polyface mesh: các đỉnh trước, sau đó là các mặt (chỉ số 71..74)
        const verts = kids.filter((k) => (num(k, 70) & 64) !== 0).map((k) => pt(k, 10));
        const faces = kids.filter((k) => (num(k, 70) & 128) !== 0 && (num(k, 70) & 64) === 0);
        const paths: Vec3[][] = [];
        for (const f of faces) {
          const idx = [71, 72, 73, 74].map((c) => Math.abs(num(f, c, 0))).filter((i) => i > 0);
          const ring = idx.map((i) => verts[i - 1]).filter(Boolean);
          if (ring.length > 1) paths.push([...ring, ring[0]]);
        }
        add(paths.length ? paths : [verts], S('end', ...verts), {}, parent);
      } else {
        const is3d = (flags & 8) !== 0 || (flags & 16) !== 0;
        const elev = num(r, 30, 0);
        const verts = kids
          .filter((k) => (num(k, 70) & 16) === 0) // bỏ điểm điều khiển spline-fit
          .map((k) => ({ p: is3d ? pt(k, 10) : v(num(k, 10), num(k, 20), elev), bulge: num(k, 42, 0) }));
        polylineShape(is3d ? (p, s, m) => add(p, s, m, parent) : add, verts, (flags & 1) === 1);
      }
      break;
    }
    case 'SPLINE': {
      const ctrl = pointList(r, 10);
      const fit = pointList(r, 11);
      const knots = nums(r, 40);
      const weights = nums(r, 41);
      const deg = num(r, 71, 3);
      let pts = ctrl.length ? bsplinePoints(ctrl, knots, deg, weights) : null;
      if (!pts) pts = fit.length ? fit : ctrl;
      if (pts.length) {
        const closed = (num(r, 70) & 1) === 1;
        add([pts], [...S('end', pts[0], pts[pts.length - 1]), ...S('node', ...fit)], { length: pathLength(pts), closed }, parent);
      }
      break;
    }
    case '3DFACE': {
      const c = [pt(r, 10), pt(r, 11), pt(r, 12), pt(r, 13)];
      const ring = dist(c[2], c[3]) < 1e-12 ? c.slice(0, 3) : c;
      add([[...ring, ring[0]]], S('end', ...ring), { length: pathLength([...ring, ring[0]]), closed: true }, parent);
      break;
    }
    case 'SOLID':
    case 'TRACE': {
      const c = [pt(r, 10), pt(r, 11), pt(r, 13), pt(r, 12)];
      const ring = dist(c[1], c[2]) < 1e-12 ? [c[0], c[1], c[3]] : c;
      add([[...ring, ring[0]]], S('end', ...ring), { closed: true, area: polygonArea(ring) });
      break;
    }
    case 'TEXT':
    case 'MTEXT':
    case 'ATTDEF': {
      if (r.type === 'ATTDEF') break; // định nghĩa thuộc tính không hiển thị
      const raw = r.type === 'MTEXT'
        ? r.pairs.filter((q) => q[0] === 3 || q[0] === 1).map((q) => q[1]).join('')
        : str(r, 1);
      const text = cleanMText(raw);
      if (!text) break;
      // TEXT nằm trong OCS, MTEXT nằm trong WCS
      const local = pt(r, 10);
      const pos = r.type === 'TEXT' ? apply(ocs, local) : apply(parent, local);
      let rot = num(r, 50, 0);
      if (r.type === 'MTEXT' && r.pairs.some((q) => q[0] === 11)) {
        const dir = pt(r, 11);
        rot = (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
      }
      const k = Math.sqrt(Math.abs(parent[0] * parent[5] - parent[1] * parent[4])) || 1;
      rot += (Math.atan2(parent[4], parent[0]) * 180) / Math.PI;
      ctx.texts.push({ text, pos, height: num(r, 40, 2.5) * k, rotationDeg: rot, layer, color, isDimension: isDim });
      break;
    }
    case 'DIMENSION': {
      const dim = readDimension(r, layer);
      if (dim && depth === 0) ctx.dimensions.push({ ...dim, pos: apply(parent, dim.pos) });
      const blockName = str(r, 2);
      const blk = ctx.blocks.get(blockName);
      if (blk && depth < 16) {
        // Block của DIMENSION đã ở WCS (không cần đổi gốc toạ độ)
        for (const e of blk.entities) processEntity(ctx, e, parent, color, depth + 1, blockName, true);
      }
      break;
    }
    case 'INSERT': {
      const name = str(r, 2);
      const blk = ctx.blocks.get(name);
      if (!blk) break;
      if (depth >= 16) {
        ctx.warnings.add('Block lồng nhau quá sâu, một phần bản vẽ có thể bị thiếu.');
        break;
      }
      const ins = pt(r, 10);
      const sx = num(r, 41, 1);
      const sy = num(r, 42, 1);
      const sz = num(r, 43, 1);
      const rot = (num(r, 50, 0) * Math.PI) / 180;
      const cols = Math.max(1, num(r, 70, 1));
      const rows = Math.max(1, num(r, 71, 1));
      const cs = num(r, 44, 0);
      const rs = num(r, 45, 0);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const off = apply(rotateZ(rot), v(j * cs, i * rs, 0));
          const local = mul(
            translate(ins.x + off.x, ins.y + off.y, ins.z),
            mul(rotateZ(rot), mul(scale(sx, sy, sz), translate(-blk.base.x, -blk.base.y, -blk.base.z))),
          );
          const m = mul(ocs, local);
          for (const e of blk.entities) processEntity(ctx, e, m, color, depth + 1, name, isDim);
        }
      }
      break;
    }
    case 'VIEWPORT':
    case 'ATTRIB':
    case 'SEQEND':
    case 'HATCH': // mẫu tô: bỏ qua để bản vẽ gọn và nhanh
      break;
    default:
      if (depth === 0) ctx.unsupported[r.type] = (ctx.unsupported[r.type] || 0) + 1;
  }
}

function polylineShape(
  add: (paths: Vec3[][], snap: SnapPt[], m: ShapeMeasure) => void,
  verts: { p: Vec3; bulge: number }[],
  closed: boolean,
): void {
  if (!verts.length) return;
  const pts: Vec3[] = [verts[0].p];
  let length = 0;
  const mids: Vec3[] = [];
  const segs = closed ? verts.length : verts.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const seg = bulgeSegment(a.p, b.p, a.bulge);
    pts.push(...seg.pts);
    length += seg.length;
    // trung điểm của đoạn (với đoạn cong: điểm giữa cung)
    mids.push(a.bulge ? seg.pts[Math.floor((seg.pts.length - 1) / 2)] : midpoint(a.p, b.p));
  }
  add([pts], [...S('end', ...verts.map((q) => q.p)), ...S('mid', ...mids)], {
    length, closed, area: closed ? polygonArea(pts) : undefined,
  });
}

function readDimension(r: Rec, layer: string): Omit<DimensionItem, 'pos'> & { pos: Vec3 } | null {
  const t = num(r, 70, 0) & 0x0f;
  const kinds: Record<number, DimensionKind> = {
    0: 'Tuyến tính', 1: 'Thẳng hàng', 2: 'Góc', 3: 'Đường kính', 4: 'Bán kính', 5: 'Góc', 6: 'Toạ độ',
  };
  const kind = kinds[t] ?? 'Khác';
  const isAngle = t === 2 || t === 5;
  let value = num(r, 42, NaN);
  if (!Number.isFinite(value)) {
    // file cũ không lưu giá trị đo → tính lại từ các điểm định nghĩa
    const p13 = pt(r, 13);
    const p14 = pt(r, 14);
    if (t === 0) {
      const a = (num(r, 50, 0) * Math.PI) / 180;
      value = Math.abs((p14.x - p13.x) * Math.cos(a) + (p14.y - p13.y) * Math.sin(a));
    } else if (t === 1) value = dist(p13, p14);
    else if (t === 3) value = dist(pt(r, 10), pt(r, 15));
    else if (t === 4) value = dist(pt(r, 10), pt(r, 15));
    else return null;
  }
  if (isAngle) value = (value * 180) / Math.PI;
  const override = str(r, 1);
  return {
    kind, value, isAngle, layer,
    overrideText: override && override !== '<>' ? cleanMText(override) : undefined,
    pos: pt(r, 11),
  };
}

/** Bỏ các mã định dạng của MTEXT (\P, {\fArial;...}, %%c ...). */
export function cleanMText(s: string): string {
  return s
    .replace(/\\P/g, ' ')
    .replace(/\\[ACcFfHhLlOoQqTtWwKkpS][^;\\{}]*;?/g, '')
    .replace(/[{}]/g, '')
    .replace(/%%[cC]/g, 'Ø')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/\\~/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Danh sách layer thực sự có đối tượng, sắp theo tên. */
function collectLayers(ctx: Ctx) {
  const counts = new Map<string, number>();
  for (const s of ctx.shapes) counts.set(s.layer, (counts.get(s.layer) || 0) + 1);
  for (const t of ctx.texts) counts.set(t.layer, (counts.get(t.layer) || 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count, color: Math.abs(ctx.layers.get(name)?.color ?? 7) || 7 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
}

/** Bản vẽ chỉ gồm các layer đang hiện; khung bao tính lại theo phần còn lại. */
export function filterLayers(d: Drawing, hidden: ReadonlySet<string>): Drawing {
  if (!hidden.size) return d;
  const shapes = d.shapes.filter((s) => !hidden.has(s.layer));
  const texts = d.texts.filter((t) => !hidden.has(t.layer));
  const dimensions = d.dimensions.filter((x) => !hidden.has(x.layer));
  const bbox = emptyBBox();
  for (const s of shapes) if (!s.isDimension) mergeBBox(bbox, s.bbox);
  if (!isValidBBox(bbox)) for (const s of shapes) mergeBBox(bbox, s.bbox);
  return { ...d, shapes, texts, dimensions, bbox: isValidBBox(bbox) ? bbox : null };
}

// ---------------------------------------------------------------------------
// Hàm chính
// ---------------------------------------------------------------------------

export function parseDxf(text: string): Drawing {
  const pairs = readPairs(text.replace(/^﻿/, ''));
  const sections = readSections(pairs);
  if (!sections.has('ENTITIES')) {
    throw new DxfError('Không tìm thấy phần ENTITIES — file có thể không phải DXF hoặc bị hỏng.');
  }

  // HEADER
  const header = new Map<string, Rec>();
  let curVar: Rec | null = null;
  for (const r of sections.get('HEADER') || []) {
    for (const p of r.pairs) {
      if (p[0] === 9) {
        curVar = { type: p[1].trim(), pairs: [] };
        header.set(curVar.type, curVar);
      } else if (curVar) curVar.pairs.push(p);
    }
  }
  const insUnits = header.has('$INSUNITS') ? num(header.get('$INSUNITS')!, 70, 0) : 0;
  const version = header.has('$ACADVER') ? str(header.get('$ACADVER')!, 1) : '';

  // TABLES → LAYER
  const layers = new Map<string, Layer>();
  for (const r of sections.get('TABLES') || []) {
    if (r.type !== 'LAYER') continue;
    const color = num(r, 62, 7);
    const flags = num(r, 70, 0);
    layers.set(str(r, 2), { color: Math.abs(color) || 7, visible: color >= 0 && (flags & 1) === 0 });
  }

  // BLOCKS
  const blocks = new Map<string, Block>();
  let cur: Block | null = null;
  let buf: Rec[] = [];
  for (const r of sections.get('BLOCKS') || []) {
    if (r.type === 'BLOCK') {
      cur = { name: str(r, 2), base: pt(r, 10), entities: [] };
      buf = [];
    } else if (r.type === 'ENDBLK') {
      if (cur) {
        cur.entities = groupEntities(buf);
        blocks.set(cur.name, cur);
      }
      cur = null;
    } else if (cur) buf.push(r);
  }

  const ctx: Ctx = {
    blocks, layers, shapes: [], texts: [], dimensions: [], byType: {}, unsupported: {},
    warnings: new Set(), nextId: 1,
  };

  const entities = groupEntities(sections.get('ENTITIES')!);
  for (const e of entities) processEntity(ctx, e, IDENTITY, 7, 0);

  // Khung bao toàn bản vẽ: không tính nét ký hiệu kích thước để ra kích thước vật thể thật
  const bbox = emptyBBox();
  for (const s of ctx.shapes) if (!s.isDimension) mergeBBox(bbox, s.bbox);
  if (!isValidBBox(bbox)) {
    for (const s of ctx.shapes) mergeBBox(bbox, s.bbox);
    for (const t of ctx.texts) addPoint(bbox, t.pos);
  }

  if (ctx.unsupported['3DSOLID'] || ctx.unsupported['BODY'] || ctx.unsupported['REGION']) {
    ctx.warnings.add('Bản vẽ có khối 3D (3DSOLID/BODY/REGION) — dạng này được mã hoá riêng nên app chưa hiển thị và chưa tính vào chiều cao.');
  }
  if (ctx.unsupported['PROXY_ENTITY'] || ctx.unsupported['ACAD_PROXY_ENTITY']) {
    ctx.warnings.add('Có đối tượng proxy (từ plugin AutoCAD) không đọc được.');
  }

  return {
    shapes: ctx.shapes,
    layers: collectLayers(ctx),
    texts: ctx.texts,
    dimensions: ctx.dimensions,
    bbox: isValidBBox(bbox) ? bbox : null,
    units: unitInfo(insUnits),
    version,
    stats: { total: entities.length, byType: ctx.byType, unsupported: ctx.unsupported },
    warnings: [...ctx.warnings],
  };
}
