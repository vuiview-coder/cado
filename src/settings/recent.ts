import { Directory, File, Paths } from 'expo-file-system';

export interface RecentItem {
  id: string;
  name: string;
  openedAt: number; // ms
  size: number; // byte của bản DXF đã lưu
  fromDwg: boolean;
}

const MAX_ITEMS = 12;
const MAX_FILE_BYTES = 40 * 1024 * 1024; // file quá lớn thì không lưu bản sao

const dir = () => new Directory(Paths.document, 'recent');
const indexFile = () => new File(dir(), 'index.json');
const dxfFile = (id: string) => new File(dir(), `${id}.dxf`);

function ensureDir() {
  const d = dir();
  if (!d.exists) d.create();
}

export async function listRecent(): Promise<RecentItem[]> {
  try {
    const f = indexFile();
    if (!f.exists) return [];
    const items = JSON.parse(await f.text()) as RecentItem[];
    return Array.isArray(items) ? items.filter((it) => dxfFile(it.id).exists) : [];
  } catch {
    return [];
  }
}

function writeIndex(items: RecentItem[]) {
  ensureDir();
  const f = indexFile();
  if (!f.exists) f.create();
  f.write(JSON.stringify(items));
}

/** Lưu bản sao DXF của file vừa mở. Cùng tên thì thay bản cũ. */
export async function addRecent(name: string, dxf: string, fromDwg: boolean): Promise<void> {
  if (dxf.length > MAX_FILE_BYTES) return;
  ensureDir();
  const items = await listRecent();
  const old = items.find((it) => it.name === name);
  const id = old?.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const f = dxfFile(id);
  if (f.exists) f.delete();
  f.create();
  f.write(dxf);
  const next: RecentItem[] = [
    { id, name, openedAt: Date.now(), size: dxf.length, fromDwg },
    ...items.filter((it) => it.id !== id),
  ];
  for (const it of next.slice(MAX_ITEMS)) {
    try { dxfFile(it.id).delete(); } catch {}
  }
  writeIndex(next.slice(0, MAX_ITEMS));
}

export async function readRecent(id: string): Promise<string> {
  return dxfFile(id).text();
}

export async function removeRecent(id: string): Promise<void> {
  try { dxfFile(id).delete(); } catch {}
  writeIndex((await listRecent()).filter((it) => it.id !== id));
}

export async function clearRecent(): Promise<void> {
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {}
}

/** Tổng dung lượng bộ nhớ đang dùng cho file gần đây (byte). */
export async function recentBytes(): Promise<number> {
  return (await listRecent()).reduce((s, it) => s + it.size, 0);
}

export function timeAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} ngày trước`;
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export function fmtBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}
