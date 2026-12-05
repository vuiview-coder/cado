// Test bộ đọc DXF. Chạy: npm test
import * as fs from 'fs';
import * as path from 'path';
import { parseDxf, DxfError, filterLayers } from '../src/dxf/parser';
import { dwgToDxf } from '../src/dwg/dwgToDxf';
import { snapPoint } from '../src/dxf/pick';
import { fmtAngle, fmtNum } from '../src/utils/units';
import { compareVersions } from '../src/utils/version';

let failed = 0;
function check(name: string, actual: number, expected: number, tol = 1e-3) {
  const ok = Math.abs(actual - expected) <= tol;
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}: ${actual.toFixed(4)} (mong đợi ${expected})`);
}
function truthy(name: string, cond: boolean) {
  if (!cond) failed++;
  console.log(`${cond ? '✓' : '✗'} ${name}`);
}

// ---- 1. Tấm thép 2D -------------------------------------------------------
const plate = parseDxf(fs.readFileSync(path.join(__dirname, '../../test/tam-thep.dxf'), 'utf8'));
const b = plate.bbox!;
check('Tấm thép: chiều dài X', b.maxX - b.minX, 300);
check('Tấm thép: chiều rộng Y', b.maxY - b.minY, 200);
check('Tấm thép: chiều cao Z', b.maxZ - b.minZ, 0);
truthy('Đơn vị là mm', plate.units.name === 'mm' && plate.units.toMm === 1);

const outline = plate.shapes.find((s) => s.type === 'LWPOLYLINE')!;
const expPerim = 2 * (270 + 170) + 2 * Math.PI * 15;
check('Chu vi viền bo góc R15', outline.measure.length!, expPerim);
check('Diện tích viền bo góc', outline.measure.area!, 300 * 200 - (4 - Math.PI) * 225, 0.5);

const holes = plate.shapes.filter((s) => s.type === 'CIRCLE' && s.fromBlock === 'LO_D20');
check('Số lỗ từ INSERT mảng 2x2', holes.length, 4);
check('Đường kính lỗ', holes[0].measure.diameter!, 20);
const centers = holes.map((h) => `${Math.round((h.bbox.minX + h.bbox.maxX) / 2)},${Math.round((h.bbox.minY + h.bbox.maxY) / 2)}`).sort();
truthy(`Tâm lỗ đúng vị trí (${centers.join(' ')})`, centers.join(' ') === '270,170 270,30 30,170 30,30');

const arcs = plate.shapes.filter((s) => s.type === 'ARC');
check('Cung rãnh: chiều dài', arcs[0].measure.length!, Math.PI * 10);
truthy('Layer tắt bị ẩn', !plate.shapes.some((s) => s.layer === 'AN'));

const dims = plate.dimensions;
check('Số kích thước ghi', dims.length, 3);
check('Kích thước dài (mã 42)', dims[0].value, 300);
check('Kích thước rộng (tính từ điểm định nghĩa)', dims[1].value, 200);
truthy(`Kích thước đường kính có chữ ghi đè "${dims[2].overrideText}"`, dims[2].kind === 'Đường kính' && dims[2].overrideText === '4xØ<>');
truthy('Nét kích thước được đánh dấu', plate.shapes.some((s) => s.isDimension));
const mt = plate.texts.find((t) => t.text.includes('SS400'));
truthy(`MTEXT bỏ mã định dạng: "${mt?.text}"`, mt?.text === 'VAT LIEU: SS400');

// ---- 2. Khối hộp 3D + block xoay/co giãn + ellipse + spline ---------------
const lines: string[] = [];
const g = (c: number, val: string | number) => lines.push(String(c), String(val));
g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 6); g(0, 'ENDSEC');
g(0, 'SECTION'); g(2, 'BLOCKS');
g(0, 'BLOCK'); g(2, 'VUONG'); g(10, 5); g(20, 5); g(30, 0);
g(0, 'LWPOLYLINE'); g(8, '0'); g(70, 1); for (const [x, y] of [[0, 0], [10, 0], [10, 10], [0, 10]]) { g(10, x); g(20, y); }
g(0, 'ENDBLK'); g(0, 'ENDSEC');
g(0, 'SECTION'); g(2, 'ENTITIES');
// Hộp 2 x 1 x 0.5 m bằng 3DFACE (mặt đáy + mặt trên)
for (const z of [0, 0.5]) {
  g(0, '3DFACE'); g(8, 'HOP');
  [[0, 0], [2, 0], [2, 1], [0, 1]].forEach(([x, y], i) => { g(10 + i, x); g(20 + i, y); g(30 + i, z); });
}
// Block vuông 10x10, gốc ở tâm, chèn tại (10,10), xoay 45°, scale 0.1 → cạnh 1
g(0, 'INSERT'); g(8, '0'); g(2, 'VUONG'); g(10, 10); g(20, 10); g(30, 0); g(41, 0.1); g(42, 0.1); g(50, 45);
g(0, 'ELLIPSE'); g(8, '0'); g(10, -5); g(20, 0); g(30, 0); g(11, 2); g(21, 0); g(31, 0); g(40, 0.5); g(41, 0); g(42, 2 * Math.PI);
// Spline bậc 2 kẹp đầu, 3 điểm điều khiển
g(0, 'SPLINE'); g(8, '0'); g(71, 2); for (const k of [0, 0, 0, 1, 1, 1]) g(40, k);
for (const [x, y] of [[0, -5], [1, -3], [2, -5]]) { g(10, x); g(20, y); g(30, 0); }
// Đường tròn bị lật (extrusion 0,0,-1) tại OCS x=3 → WCS x=-3
g(0, 'CIRCLE'); g(8, '0'); g(10, 3); g(20, 3); g(30, 0); g(40, 1); g(210, 0); g(220, 0); g(230, -1);
g(0, 'ENDSEC'); g(0, 'EOF');
const d3 = parseDxf(lines.join('\n'));
const box = d3.shapes.filter((s) => s.type === '3DFACE');
const bb = box.reduce((a, s) => ({ minZ: Math.min(a.minZ, s.bbox.minZ), maxZ: Math.max(a.maxZ, s.bbox.maxZ) }), { minZ: Infinity, maxZ: -Infinity });
check('Hộp 3D: chiều cao Z', bb.maxZ - bb.minZ, 0.5);
truthy('Đơn vị là m', d3.units.name === 'm');
const sq = d3.shapes.find((s) => s.fromBlock === 'VUONG')!;
check('Block xoay 45° scale 0.1: chu vi', sq.measure.length!, 4);
check('Block xoay 45°: diện tích', sq.measure.area!, 1);
check('Block xoay 45°: bề rộng khung bao (= đường chéo)', sq.bbox.maxX - sq.bbox.minX, Math.SQRT2);
check('Block: tâm X', (sq.bbox.maxX + sq.bbox.minX) / 2, 10);
const el = d3.shapes.find((s) => s.type === 'ELLIPSE')!;
check('Ellipse: diện tích πab', el.measure.area!, Math.PI * 2 * 1);
check('Ellipse: bề cao khung bao', el.bbox.maxY - el.bbox.minY, 2, 1e-2);
const sp = d3.shapes.find((s) => s.type === 'SPLINE')!;
check('Spline: điểm cao nhất (bậc 2 → y = -4)', sp.bbox.maxY, -4, 1e-3);
const fc = d3.shapes.find((s) => s.type === 'CIRCLE')!;
check('Circle lật OCS: tâm X', (fc.bbox.maxX + fc.bbox.minX) / 2, -3);

// ---- 3. DWG (dữ liệu dạng LibreDWG) → DXF → đo ---------------------------
const P = (x: number, y: number, z = 0) => ({ x, y, z });
const R = Math.PI / 180;
const fakeDb = {
  header: { INSUNITS: 4, ACADVER: 'AC1032' },
  tables: {
    LAYER: { entries: [
      { name: '0', colorIndex: 7, off: false, frozen: false },
      { name: 'TUONG', colorIndex: 1, off: false, frozen: false },
      { name: 'TAT', colorIndex: 3, off: true, frozen: false },
    ] },
    BLOCK_RECORD: { entries: [
      { name: '*Model_Space', basePoint: P(0, 0), entities: [] },
      { name: 'COT', basePoint: P(0, 0), entities: [
        { type: 'LWPOLYLINE', layer: '0', flag: 1, elevation: 0, vertices: [
          { x: -100, y: -100, bulge: 0 }, { x: 100, y: -100, bulge: 0 }, { x: 100, y: 100, bulge: 0 }, { x: -100, y: 100, bulge: 0 }] },
      ] },
    ] },
  },
  entities: [
    { type: 'LINE', layer: 'TUONG', colorIndex: 256, startPoint: P(0, 0), endPoint: P(6000, 0) },
    { type: 'LINE', layer: 'TUONG', startPoint: P(6000, 0), endPoint: P(6000, 4000) },
    { type: 'ARC', layer: 'TUONG', center: P(3000, 4000), radius: 3000, startAngle: 0, endAngle: 180 * R, extrusionDirection: P(0, 0, 1) },
    { type: 'CIRCLE', layer: '0', center: P(3000, 2000), radius: 250 },
    { type: 'INSERT', layer: '0', name: 'COT', insertionPoint: P(0, 0), xScale: 1, yScale: 1, zScale: 1, rotation: 0,
      columnCount: 2, rowCount: 1, columnSpacing: 6000, rowSpacing: 0, extrusionDirection: P(0, 0, 1), attribs: [] },
    { type: 'POLYLINE3D', layer: '0', flag: 8, vertices: [{ x: 0, y: 0, z: 0, flag: 32 }, { x: 0, y: 0, z: 3200, flag: 32 }] },
    { type: 'TEXT', layer: '0', text: 'PHONG KHACH', startPoint: P(2000, 1000), textHeight: 250, rotation: 90 * R },
    { type: 'MTEXT', layer: '0', text: 'DONG 1\nDONG 2', insertionPoint: P(100, 3000), textHeight: 200, direction: P(1, 0, 0), rotation: 0 },
    { type: 'DIMENSION', layer: '0', name: '*D5', definitionPoint: P(6000, -500), textPoint: P(3000, -500), dimensionType: 32,
      measurement: 6000, subDefinitionPoint1: P(0, 0), subDefinitionPoint2: P(6000, 0), rotationAngle: 0 },
    { type: 'LINE', layer: 'TAT', startPoint: P(-99999, 0), endPoint: P(99999, 0) },
    { type: '3DSOLID', layer: '0' },
    { type: 'HATCH', layer: '0' },
    { type: 'LINE', layer: '0', isInPaperSpace: true, startPoint: P(0, 0), endPoint: P(1e6, 1e6) },
  ],
};
const conv = dwgToDxf(fakeDb);
const dw = parseDxf(conv.dxf);
const wb = dw.bbox!;
check('DWG: chiều dài X (gồm cột 200 ở 2 đầu)', wb.maxX - wb.minX, 6200);
check('DWG: chiều rộng Y (tới đỉnh cung R3000)', wb.maxY - wb.minY, 100 + 7000, 0.01);
check('DWG: chiều cao Z (polyline 3D)', wb.maxZ - wb.minZ, 3200);
truthy('DWG: đơn vị mm', dw.units.name === 'mm');
const dArc = dw.shapes.find((s) => s.type === 'ARC')!;
check('DWG: cung 180° (radian → độ)', dArc.measure.angleDeg!, 180);
check('DWG: số cột từ INSERT mảng', dw.shapes.filter((s) => s.fromBlock === 'COT').length, 2);
check('DWG: kích thước ghi 6000', dw.dimensions[0]?.value ?? NaN, 6000);
truthy('DWG: layer tắt bị ẩn', !dw.shapes.some((s) => s.layer === 'TAT'));
truthy('DWG: bỏ Paper space', conv.entityCount === 12);
truthy('DWG: cảnh báo 3DSOLID', dw.warnings.some((w) => w.includes('3DSOLID')));
check('DWG: chữ xoay 90°', dw.texts.find((t) => t.text === 'PHONG KHACH')?.rotationDeg ?? NaN, 90);
truthy('DWG: MTEXT xuống dòng', dw.texts.some((t) => t.text === 'DONG 1 DONG 2'));
truthy(`DWG: báo loại chưa hỗ trợ (${Object.keys(conv.skipped).join(', ')})`, conv.skipped['3DSOLID'] === 1 && conv.skipped['HATCH'] === 1);

// ---- 4. Bắt điểm theo loại + định dạng số --------------------------------
const allOn = { end: true, mid: true, center: true, quad: true, node: true };
const sp1 = snapPoint(plate, { x: 31, y: 29, z: 0 }, 5, { enabled: true, modes: allOn, ignoreDims: true });
truthy(`Bắt tâm lỗ (${sp1.snapped} @ ${sp1.point.x},${sp1.point.y})`, sp1.snapped === 'center' && sp1.point.x === 30 && sp1.point.y === 30);
const sp2 = snapPoint(plate, { x: 150, y: 91, z: 0 }, 5, { enabled: true, modes: allOn, ignoreDims: true });
truthy(`Bắt trung điểm cạnh rãnh (${sp2.snapped})`, sp2.snapped === 'mid' && sp2.point.x === 150 && sp2.point.y === 90);
const sp3 = snapPoint(plate, { x: 31, y: 29, z: 0 }, 5, { enabled: true, modes: { ...allOn, center: false }, ignoreDims: true });
truthy('Tắt bắt tâm thì không bắt tâm', sp3.snapped !== 'center');
const sp4 = snapPoint(plate, { x: 31, y: 29, z: 0 }, 5, { enabled: false, modes: allOn, ignoreDims: true });
truthy('Tắt bắt điểm hoàn toàn', sp4.snapped === null);
truthy(`Số kiểu VN: ${fmtNum(1234.5, { precision: 2, decimalStyle: 'vn', angleFormat: 'deg' })}`, fmtNum(1234.5, { precision: 2, decimalStyle: 'vn', angleFormat: 'deg' }) === '1.234,50');
truthy(`Số kiểu quốc tế: ${fmtNum(-1234.5, { precision: 1, decimalStyle: 'intl', angleFormat: 'deg' })}`, fmtNum(-1234.5, { precision: 1, decimalStyle: 'intl', angleFormat: 'deg' }) === '-1,234.5');
truthy(`Góc độ-phút-giây: ${fmtAngle(45.5125, { precision: -1, decimalStyle: 'vn', angleFormat: 'dms' })}`, fmtAngle(45.5125, { precision: -1, decimalStyle: 'vn', angleFormat: 'dms' }) === `45°30'45"`);
truthy(`Góc radian: ${fmtAngle(180, { precision: -1, decimalStyle: 'intl', angleFormat: 'rad' })}`, fmtAngle(180, { precision: -1, decimalStyle: 'intl', angleFormat: 'rad' }) === '3.1416 rad');

// ---- 5. Layer -----------------------------------------------------------
truthy(`Danh sách layer: ${plate.layers.map((l) => `${l.name}(${l.count})`).join(', ')}`,
  plate.layers.some((l) => l.name === 'LO' && l.count === 4) && !plate.layers.some((l) => l.name === 'AN'));
const onlyHoles = filterLayers(plate, new Set(['VIEN', 'DIM', 'TAM', '0']));
check('Ẩn viền → khung bao chỉ còn các lỗ (X)', onlyHoles.bbox!.maxX - onlyHoles.bbox!.minX, 260);
check('Ẩn layer DIM → mất kích thước ghi', onlyHoles.dimensions.length, 0);

// ---- 6. So sánh phiên bản (kiểm tra cập nhật) ---------------------------
truthy('v1.0.1 mới hơn 1.0.0', compareVersions('v1.0.1', '1.0.0') > 0);
truthy('1.0.10 mới hơn 1.0.9', compareVersions('1.0.10', '1.0.9') > 0);
truthy('1.0.0 bằng v1.0.0', compareVersions('1.0.0', 'v1.0.0') === 0);
truthy('0.9.9 cũ hơn 1.0.0', compareVersions('0.9.9', '1.0.0') < 0);

// ---- 7. File lỗi ------------------------------------------------------------
let threw = false;
try { parseDxf('xin chao'); } catch (e) { threw = e instanceof DxfError; }
truthy('File không phải DXF báo lỗi rõ ràng', threw);

console.log(failed ? `\n${failed} kiểm tra THẤT BẠI` : '\nTất cả kiểm tra đều đạt');
process.exit(failed ? 1 : 0);
