/**
 * Chuyển dữ liệu bản vẽ do LibreDWG (gói @mlightcad/libredwg-web) đọc từ file DWG
 * thành văn bản DXF ASCII. Nhờ vậy app dùng chung một bộ đọc DXF cho cả hai định dạng,
 * và người dùng có thể lưu/chia sẻ file DXF đã chuyển.
 *
 * Kiểu dữ liệu ở đây khai báo "lỏng" (chỉ các trường app cần) theo DwgDatabase của libredwg-web 0.9.x.
 * Góc trong dữ liệu LibreDWG tính bằng radian; DXF dùng độ (trừ tham số ELLIPSE).
 */

interface P { x?: number; y?: number; z?: number }
type Any = Record<string, any>;

export interface DwgDatabaseLike {
  header?: Any;
  tables?: {
    LAYER?: { entries?: Any[] };
    BLOCK_RECORD?: { entries?: Any[] };
  };
  entities?: Any[];
}

export interface DwgConvertResult {
  dxf: string;
  entityCount: number;
  skipped: Record<string, number>;
}

const DEG = 180 / Math.PI;

class Writer {
  private out: string[] = [];
  g(code: number, value: string | number | undefined | null): void {
    if (value === undefined || value === null) return;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return;
      value = Number.isInteger(value) ? String(value) : String(Math.round(value * 1e10) / 1e10);
    }
    this.out.push(String(code), String(value).replace(/\r?\n/g, '\\P'));
  }
  pt(base: number, p: P | undefined, z?: number): void {
    if (!p) return;
    this.g(base, p.x ?? 0);
    this.g(base + 10, p.y ?? 0);
    this.g(base + 20, p.z ?? z ?? 0);
  }
  ext(p: P | undefined): void {
    if (!p) return;
    const x = p.x ?? 0, y = p.y ?? 0, z = p.z ?? 1;
    if (Math.abs(x) < 1e-12 && Math.abs(y) < 1e-12 && z > 0) return; // mặc định (0,0,1)
    this.g(210, x); this.g(220, y); this.g(230, z);
  }
  text(): string {
    return this.out.join('\n') + '\n';
  }
}

const isModelOrPaper = (name: string) => /^\*(model|paper)_space/i.test(name || '');

function common(w: Writer, type: string, e: Any): void {
  w.g(0, type);
  w.g(8, e.layer || '0');
  const c = e.colorIndex;
  if (typeof c === 'number' && c !== 256 && c >= 0 && c <= 257) w.g(62, c === 257 ? 256 : c);
  if (e.isInPaperSpace) w.g(67, 1);
}

/** Ghi một đối tượng. Trả về false nếu loại này chưa hỗ trợ. */
function writeEntity(w: Writer, e: Any): boolean {
  switch (e.type) {
    case 'LINE':
      common(w, 'LINE', e);
      w.pt(10, e.startPoint); w.pt(11, e.endPoint);
      return true;
    case 'POINT':
      common(w, 'POINT', e);
      w.pt(10, e.position);
      return true;
    case 'CIRCLE':
      common(w, 'CIRCLE', e);
      w.pt(10, e.center); w.g(40, e.radius); w.ext(e.extrusionDirection);
      return true;
    case 'ARC':
      common(w, 'ARC', e);
      w.pt(10, e.center); w.g(40, e.radius);
      w.g(50, (e.startAngle ?? 0) * DEG); w.g(51, (e.endAngle ?? 0) * DEG);
      w.ext(e.extrusionDirection);
      return true;
    case 'ELLIPSE':
      common(w, 'ELLIPSE', e);
      w.pt(10, e.center); w.pt(11, e.majorAxisEndPoint);
      w.g(40, e.axisRatio ?? 1); w.g(41, e.startAngle ?? 0); w.g(42, e.endAngle ?? 2 * Math.PI);
      w.ext(e.extrusionDirection);
      return true;
    case 'LWPOLYLINE': {
      common(w, 'LWPOLYLINE', e);
      const vs: Any[] = e.vertices || [];
      w.g(90, vs.length); w.g(70, e.flag ?? 0); w.g(38, e.elevation ?? 0);
      for (const v of vs) {
        w.g(10, v.x ?? 0); w.g(20, v.y ?? 0);
        if (v.bulge) w.g(42, v.bulge);
      }
      w.ext(e.extrusionDirection);
      return true;
    }
    case 'POLYLINE2D':
    case 'POLYLINE3D':
    case 'POLYLINE_2D':
    case 'POLYLINE_3D':
    case 'POLYLINE_PFACE':
    case 'POLYLINE_MESH': {
      const is3d = /3D|MESH/i.test(e.type);
      const isFace = /PFACE/i.test(e.type);
      let flag = e.flag ?? 0;
      if (is3d && !(flag & 16)) flag |= 8;
      if (isFace) flag |= 64;
      common(w, 'POLYLINE', e);
      w.g(66, 1); w.g(70, flag);
      w.g(10, 0); w.g(20, 0); w.g(30, is3d ? 0 : e.elevation ?? 0);
      w.ext(e.extrusionDirection);
      for (const v of (e.vertices || []) as Any[]) {
        w.g(0, 'VERTEX'); w.g(8, e.layer || '0');
        w.g(10, v.x ?? 0); w.g(20, v.y ?? 0); w.g(30, v.z ?? (is3d ? 0 : e.elevation ?? 0));
        if (v.bulge) w.g(42, v.bulge);
        let vf = v.flag ?? 0;
        if (is3d && !(flag & 64) && !(vf & 32)) vf |= 32;
        w.g(70, vf);
        if (flag & 64) {
          [v.polyfaceIndex0, v.polyfaceIndex1, v.polyfaceIndex2, v.polyfaceIndex3].forEach((ix, i) => {
            if (ix) w.g(71 + i, ix);
          });
        }
      }
      w.g(0, 'SEQEND'); w.g(8, e.layer || '0');
      return true;
    }
    case 'SPLINE': {
      common(w, 'SPLINE', e);
      w.g(70, e.flag ?? 0); w.g(71, e.degree ?? 3);
      const knots: number[] = e.knots || [];
      const cps: P[] = e.controlPoints || [];
      const fps: P[] = e.fitPoints || [];
      w.g(72, knots.length); w.g(73, cps.length); w.g(74, fps.length);
      for (const k of knots) w.g(40, k);
      if (Array.isArray(e.weights) && e.weights.length === cps.length) for (const k of e.weights) w.g(41, k);
      for (const p of cps) w.pt(10, p);
      for (const p of fps) w.pt(11, p);
      return true;
    }
    case '3DFACE':
      common(w, '3DFACE', e);
      w.pt(10, e.corner1); w.pt(11, e.corner2); w.pt(12, e.corner3); w.pt(13, e.corner4 ?? e.corner3);
      return true;
    case 'SOLID':
    case 'TRACE':
      common(w, e.type, e);
      w.pt(10, e.corner1); w.pt(11, e.corner2); w.pt(12, e.corner3); w.pt(13, e.corner4 ?? e.corner3);
      w.ext(e.extrusionDirection);
      return true;
    case 'TEXT':
    case 'ATTRIB': {
      if (e.type === 'ATTRIB') return true; // thuộc tính block: bỏ qua giống bộ đọc DXF
      common(w, 'TEXT', e);
      w.pt(10, e.startPoint, e.elevation);
      w.g(40, e.textHeight ?? 2.5); w.g(1, e.text ?? '');
      w.g(50, (e.rotation ?? 0) * DEG);
      w.ext(e.extrusionDirection);
      return true;
    }
    case 'MTEXT': {
      common(w, 'MTEXT', e);
      w.pt(10, e.insertionPoint); w.g(40, e.textHeight ?? 2.5);
      const t: string = e.text ?? '';
      for (let i = 0; i + 250 < t.length; i += 250) w.g(3, t.slice(i, i + 250));
      w.g(1, t.slice(Math.floor(Math.max(0, t.length - 1) / 250) * 250));
      const d: P | undefined = e.direction;
      if (d && (Math.abs(d.x ?? 0) > 1e-12 || Math.abs(d.y ?? 0) > 1e-12)) w.pt(11, d);
      else w.g(50, (e.rotation ?? 0) * DEG);
      return true;
    }
    case 'INSERT':
      common(w, 'INSERT', e);
      w.g(2, e.name);
      w.pt(10, e.insertionPoint);
      w.g(41, e.xScale ?? 1); w.g(42, e.yScale ?? 1); w.g(43, e.zScale ?? 1);
      w.g(50, (e.rotation ?? 0) * DEG);
      if ((e.columnCount ?? 1) > 1) { w.g(70, e.columnCount); w.g(44, e.columnSpacing ?? 0); }
      if ((e.rowCount ?? 1) > 1) { w.g(71, e.rowCount); w.g(45, e.rowSpacing ?? 0); }
      w.ext(e.extrusionDirection);
      return true;
    case 'DIMENSION': {
      common(w, 'DIMENSION', e);
      w.g(2, e.name);
      w.pt(10, e.definitionPoint); w.pt(11, e.textPoint);
      w.g(70, e.dimensionType ?? 0);
      if (e.text) w.g(1, e.text);
      w.pt(13, e.subDefinitionPoint1); w.pt(14, e.subDefinitionPoint2);
      w.pt(15, e.centerPoint ?? e.arcPoint);
      if (typeof e.measurement === 'number') w.g(42, e.measurement);
      w.g(50, (e.rotationAngle ?? 0) * DEG);
      w.ext(e.extrusionDirection);
      return true;
    }
    default:
      return false;
  }
}

export function dwgToDxf(db: DwgDatabaseLike): DwgConvertResult {
  const w = new Writer();
  const skipped: Record<string, number> = {};
  let entityCount = 0;

  const writeOrSkip = (e: Any) => {
    if (!e || typeof e !== 'object') return;
    if (!writeEntity(w, e)) {
      const t = String(e.type || 'UNKNOWN');
      skipped[t] = (skipped[t] || 0) + 1;
      // vẫn ghi tên loại để bộ đọc DXF đếm và cảnh báo (vd 3DSOLID)
      w.g(0, t.toUpperCase().replace(/[^A-Z0-9_]/g, '_')); w.g(8, e.layer || '0');
    }
  };

  // HEADER
  const h = db.header || {};
  w.g(0, 'SECTION'); w.g(2, 'HEADER');
  w.g(9, '$ACADVER'); w.g(1, h.ACADVER || 'AC1015');
  if (typeof h.INSUNITS === 'number') { w.g(9, '$INSUNITS'); w.g(70, h.INSUNITS); }
  if (typeof h.MEASUREMENT === 'number') { w.g(9, '$MEASUREMENT'); w.g(70, h.MEASUREMENT); }
  w.g(0, 'ENDSEC');

  // TABLES: LAYER
  w.g(0, 'SECTION'); w.g(2, 'TABLES');
  w.g(0, 'TABLE'); w.g(2, 'LAYER');
  for (const l of db.tables?.LAYER?.entries || []) {
    const c = Math.abs(l.colorIndex ?? 7) || 7;
    w.g(0, 'LAYER'); w.g(2, l.name ?? '0');
    w.g(70, l.frozen ? 1 : 0);
    w.g(62, l.off ? -c : c);
  }
  w.g(0, 'ENDTAB');
  w.g(0, 'ENDSEC');

  // BLOCKS
  w.g(0, 'SECTION'); w.g(2, 'BLOCKS');
  for (const b of db.tables?.BLOCK_RECORD?.entries || []) {
    if (!b?.name || isModelOrPaper(b.name)) continue;
    w.g(0, 'BLOCK'); w.g(8, '0'); w.g(2, b.name); w.g(70, b.flags ?? 0);
    w.pt(10, b.basePoint);
    for (const e of b.entities || []) writeOrSkip(e);
    w.g(0, 'ENDBLK');
  }
  w.g(0, 'ENDSEC');

  // ENTITIES (Model space)
  w.g(0, 'SECTION'); w.g(2, 'ENTITIES');
  for (const e of db.entities || []) {
    if (e?.isInPaperSpace) continue;
    entityCount++;
    writeOrSkip(e);
  }
  w.g(0, 'ENDSEC');
  w.g(0, 'EOF');

  return { dxf: w.text(), entityCount, skipped };
}
