/** Màu nét trên nền trắng: giống AutoCAD, màu 7 thành đen và các màu quá sáng được làm đậm hơn. */
const ON_WHITE: Record<number, string> = {
  1: '#D92020', 2: '#B39200', 3: '#1E9E3A', 4: '#008C9E', 5: '#2246D8', 6: '#B0189E',
  7: '#111111', 8: '#6B6B6B', 9: '#8A8A8A',
};

/** Đổi mã màu AutoCAD (ACI 1..255) sang mã hex theo màu nền. */
export function aciToHex(aci: number, onWhite = false): string {
  if (onWhite) {
    if (ON_WHITE[aci]) return ON_WHITE[aci];
    if (aci >= 250) return '#555555';
  }
  return aciDark(aci);
}

function aciDark(aci: number): string {
  const base: Record<number, string> = {
    1: '#FF4040', 2: '#FFFF40', 3: '#40FF40', 4: '#40FFFF', 5: '#5B8CFF', 6: '#FF40FF',
    7: '#F2F2F2', 8: '#8C8C8C', 9: '#C8C8C8',
  };
  if (base[aci]) return base[aci];
  if (aci >= 250 && aci <= 255) {
    const g = Math.round(80 + ((aci - 250) / 5) * 175);
    return rgb(g, g, g);
  }
  if (aci >= 10 && aci <= 249) {
    const hue = Math.floor((aci - 10) / 10) * 15;
    const sub = (aci - 10) % 10;
    const val = [1, 0.8, 0.65, 0.5, 0.4][Math.floor(sub / 2)];
    const sat = sub % 2 === 0 ? 1 : 0.5;
    return hsv(hue, sat, Math.max(val, 0.55));
  }
  return '#F2F2F2';
}

function hsv(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return rgb(Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255));
}

function rgb(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const theme = {
  bg: '#14171C',
  canvas: '#1B1F26',
  panel: '#20252D',
  card: '#2A303A',
  border: '#343B47',
  text: '#E8ECF2',
  muted: '#9AA4B2',
  accent: '#FF9F1C',
  accent2: '#3DDC97',
  danger: '#FF5D5D',
};
