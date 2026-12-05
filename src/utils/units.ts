export type DisplayUnit = 'mm' | 'cm' | 'm' | 'inch';

export const DISPLAY_UNITS: DisplayUnit[] = ['mm', 'cm', 'm', 'inch'];

export const MM_PER: Record<DisplayUnit, number> = { mm: 1, cm: 10, m: 1000, inch: 25.4 };

export interface NumberFormat {
  precision: number; // -1 = tự động theo độ lớn
  decimalStyle: 'vn' | 'intl'; // vn: 1.234,5   intl: 1,234.5
  angleFormat: 'deg' | 'dms' | 'rad';
}

export const DEFAULT_FORMAT: NumberFormat = { precision: -1, decimalStyle: 'vn', angleFormat: 'deg' };

export const convert = (value: number, srcToMm: number, unit: DisplayUnit): number => (value * srcToMm) / MM_PER[unit];

function autoDigits(x: number): number {
  const a = Math.abs(x);
  return a === 0 ? 0 : a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : 4;
}

export function fmtNum(x: number, f: NumberFormat = DEFAULT_FORMAT): string {
  const digits = f.precision < 0 ? autoDigits(x) : f.precision;
  const [intRaw, dec] = x.toFixed(digits).split('.');
  const neg = intRaw.startsWith('-');
  const int = neg ? intRaw.slice(1) : intRaw;
  const thou = f.decimalStyle === 'vn' ? '.' : ',';
  const point = f.decimalStyle === 'vn' ? ',' : '.';
  const intFmt = int.replace(/\B(?=(\d{3})+(?!\d))/g, thou);
  // chế độ tự động bỏ số 0 thừa; chế độ cố định giữ đúng số chữ số
  const decOut = dec ? (f.precision < 0 ? dec.replace(/0+$/, '') : dec) : '';
  const s = decOut ? `${intFmt}${point}${decOut}` : intFmt;
  return neg && /[1-9]/.test(s) ? `-${s}` : s;
}

export function fmtLen(value: number | undefined, srcToMm: number, unit: DisplayUnit, f: NumberFormat = DEFAULT_FORMAT): string {
  if (value === undefined || !Number.isFinite(value)) return '—';
  return `${fmtNum(convert(value, srcToMm, unit), f)} ${unit}`;
}

export function fmtArea(value: number | undefined, srcToMm: number, unit: DisplayUnit, f: NumberFormat = DEFAULT_FORMAT): string {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const k = srcToMm / MM_PER[unit];
  return `${fmtNum(value * k * k, f)} ${unit}²`;
}

/** Góc đầu vào tính bằng độ. */
export function fmtAngle(deg: number, f: NumberFormat = DEFAULT_FORMAT): string {
  if (!Number.isFinite(deg)) return '—';
  if (f.angleFormat === 'rad') return `${fmtNum((deg * Math.PI) / 180, { ...f, precision: f.precision < 0 ? 4 : f.precision })} rad`;
  if (f.angleFormat === 'dms') {
    const sign = deg < 0 ? '-' : '';
    let total = Math.round(Math.abs(deg) * 3600);
    const d = Math.floor(total / 3600);
    total -= d * 3600;
    const m = Math.floor(total / 60);
    const s = total - m * 60;
    return `${sign}${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"`;
  }
  return `${fmtNum(deg, f)}°`;
}

/** Bộ định dạng gói sẵn đơn vị nguồn, đơn vị hiển thị và kiểu số. */
export function makeFormatter(srcToMm: number, unit: DisplayUnit, f: NumberFormat) {
  return {
    len: (v?: number) => fmtLen(v, srcToMm, unit, f),
    area: (v?: number) => fmtArea(v, srcToMm, unit, f),
    num: (v: number) => fmtNum(convert(v, srcToMm, unit), f),
    angle: (deg: number) => fmtAngle(deg, f),
  };
}
export type Formatter = ReturnType<typeof makeFormatter>;
