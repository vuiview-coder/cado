import { Alert, Linking } from 'react-native';
import appJson from '../../app.json';
import { compareVersions } from './version';

/** Kho GitHub chứa mã nguồn và các bản APK (mục Releases). */
export const GITHUB_REPO = 'vuiview-coder/cado';
export const SOURCE_URL = `https://github.com/${GITHUB_REPO}`;
/** Link mở ra khi bấm vào chữ "Vui" trong "Developed by Vui". */
export const DEVELOPER_NAME = 'Vui';
export const DEVELOPER_URL = 'https://www.facebook.com/lyvui1998';

export const APP_VERSION: string = appJson.expo.version;

export interface UpdateInfo {
  version: string; // vd "1.0.1"
  notes: string; // ghi chú phát hành
  pageUrl: string; // trang release trên GitHub
  apkUrl?: string; // link tải thẳng file .apk nếu có đính kèm
}

/**
 * Hỏi GitHub bản phát hành mới nhất. Trả về thông tin nếu mới hơn bản đang cài, ngược lại null.
 * Ném lỗi khi không có mạng hoặc GitHub không trả lời.
 */
export async function checkForUpdate(timeoutMs = 8000): Promise<UpdateInfo | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: ctrl.signal,
    });
    if (res.status === 404) return null; // chưa có bản phát hành nào
    if (!res.ok) throw new Error(`GitHub trả lỗi ${res.status}`);
    const r = await res.json();
    const version = String(r.tag_name || r.name || '').replace(/^v/i, '');
    if (!version || compareVersions(version, APP_VERSION) <= 0) return null;
    const apk = (r.assets || []).find((a: any) => /\.apk$/i.test(a?.name || ''));
    return {
      version,
      notes: String(r.body || '').trim(),
      pageUrl: r.html_url || `${SOURCE_URL}/releases/latest`,
      apkUrl: apk?.browser_download_url,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Hiện hộp thoại báo có bản mới. */
export function promptUpdate(u: UpdateInfo, onSkip?: (version: string) => void): void {
  const notes = u.notes ? `\n\n${u.notes.slice(0, 400)}${u.notes.length > 400 ? '…' : ''}` : '';
  const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
    { text: 'Để sau', style: 'cancel' },
  ];
  if (onSkip) buttons.push({ text: 'Bỏ qua bản này', onPress: () => onSkip(u.version) });
  buttons.push({ text: 'Tải ngay', onPress: () => Linking.openURL(u.apkUrl || u.pageUrl) });
  Alert.alert(`Có CADo ${u.version}`, `Bạn đang dùng bản ${APP_VERSION}.${notes}`, buttons);
}
