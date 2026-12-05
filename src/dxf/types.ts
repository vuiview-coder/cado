export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

/** Loại điểm bắt dính, giống Object Snap của AutoCAD. */
export type SnapKind = 'end' | 'mid' | 'center' | 'quad' | 'node';

export interface SnapPt extends Vec3 {
  kind: SnapKind;
}

/** Số đo của một đối tượng (theo đơn vị bản vẽ). */
export interface ShapeMeasure {
  length?: number; // chiều dài nét (đường thẳng, polyline, cung...)
  radius?: number;
  diameter?: number;
  area?: number; // chỉ với hình kín
  closed?: boolean;
  angleDeg?: number; // góc quét của cung
}

/** Một đối tượng đã được "trải phẳng" thành các polyline ở hệ toạ độ thế giới (WCS). */
export interface Shape {
  id: number;
  type: string; // LINE, ARC, CIRCLE, LWPOLYLINE...
  layer: string;
  color: number; // mã màu ACI đã giải (1..255)
  paths: Vec3[][]; // mỗi path là một dãy điểm nối liền
  snap: SnapPt[]; // các điểm bắt dính (đầu mút, trung điểm, tâm...)
  measure: ShapeMeasure;
  bbox: BBox;
  fromBlock?: string; // tên block nếu nằm trong INSERT
  isDimension?: boolean; // nét thuộc ký hiệu ghi kích thước
}

export interface TextItem {
  text: string;
  pos: Vec3;
  height: number;
  rotationDeg: number;
  layer: string;
  color: number;
  isDimension?: boolean; // chữ thuộc ký hiệu ghi kích thước
}

export type DimensionKind =
  | 'Tuyến tính'
  | 'Thẳng hàng'
  | 'Góc'
  | 'Đường kính'
  | 'Bán kính'
  | 'Toạ độ'
  | 'Khác';

export interface DimensionItem {
  kind: DimensionKind;
  /** Giá trị đo thực (đơn vị bản vẽ; với góc là độ). */
  value: number;
  isAngle: boolean;
  /** Chữ ghi đè (nếu người vẽ sửa chữ kích thước). */
  overrideText?: string;
  layer: string;
  pos: Vec3;
}

export interface UnitInfo {
  code: number; // $INSUNITS
  name: string;
  toMm: number | null; // hệ số đổi ra mm; null nếu bản vẽ không khai báo đơn vị
}

export interface LayerInfo {
  name: string;
  color: number; // mã ACI
  count: number; // số đối tượng (kể cả trong block)
}

export interface Drawing {
  shapes: Shape[];
  layers: LayerInfo[];
  texts: TextItem[];
  dimensions: DimensionItem[];
  bbox: BBox | null;
  units: UnitInfo;
  version: string;
  stats: {
    total: number;
    byType: Record<string, number>;
    unsupported: Record<string, number>;
  };
  warnings: string[];
}
