/** So sánh hai số phiên bản dạng "1.2.3" (chấp nhận tiền tố "v"). Trả về >0 nếu a mới hơn b. */
export function compareVersions(a: string, b: string): number {
  const parse = (s: string) =>
    s.trim().replace(/^v/i, '').split(/[.\-+]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
