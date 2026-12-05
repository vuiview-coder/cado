import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { convertDwg, DwgStage } from '../dwg/DwgEngine';
import { dwgToDxf } from '../dwg/dwgToDxf';

export interface PickedFile {
  name: string;
  text: string; // nội dung DXF (đã chuyển nếu file gốc là DWG)
  size: number;
  convertedFromDwg: boolean;
}

export type LoadStage = DwgStage | 'converting';

export const STAGE_LABEL: Record<LoadStage, string> = {
  engine: 'Đang khởi động bộ đọc DWG… (lần đầu tải ~8 MB)',
  sending: 'Đang nạp file DWG…',
  reading: 'Đang đọc bản vẽ DWG…',
  transfer: 'Đang nhận dữ liệu bản vẽ…',
  converting: 'Đang chuyển sang DXF…',
};

/** Mở trình chọn file, đọc DXF hoặc tự chuyển DWG → DXF. Trả về null nếu người dùng huỷ. */
export async function pickCadFile(onStage?: (s: LoadStage) => void): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    // DXF/DWG không có MIME type thống nhất trên Android/iOS nên cho chọn mọi file rồi kiểm tra
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const file = new File(asset.uri);
  const ext = asset.name.split('.').pop()?.toLowerCase();

  if (ext === 'dwg' || (ext !== 'dxf' && (await looksLikeDwg(file)))) {
    const b64 = await file.base64();
    const db = await convertDwg(b64, onStage);
    onStage?.('converting');
    await new Promise((r) => setTimeout(r, 0));
    const { dxf } = dwgToDxf(db);
    return { name: asset.name, text: dxf, size: asset.size ?? b64.length * 0.75, convertedFromDwg: true };
  }
  if (ext !== 'dxf') throw new Error(`"${asset.name}" không phải bản vẽ CAD. Hãy chọn file .dwg hoặc .dxf.`);
  const text = await file.text();
  return { name: asset.name, text, size: asset.size ?? text.length, convertedFromDwg: false };
}

/** File DWG luôn bắt đầu bằng "AC10xx" — dùng khi file bị mất đuôi (vd tải từ Zalo). */
async function looksLikeDwg(file: File): Promise<boolean> {
  try {
    const handle = file.open();
    const head = handle.readBytes(6);
    handle.close();
    return String.fromCharCode(...head).startsWith('AC10');
  } catch {
    return false;
  }
}

/** Lưu nội dung DXF ra file tạm rồi mở bảng chia sẻ (Lưu vào Tệp, Drive, Zalo, email…). */
export async function shareDxf(sourceName: string, dxf: string): Promise<void> {
  const name = sourceName.replace(/\.(dwg|dxf)$/i, '') + '.dxf';
  const out = new File(Paths.cache, name);
  if (out.exists) out.delete();
  out.create();
  out.write(dxf);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Thiết bị không hỗ trợ chia sẻ file.');
  await Sharing.shareAsync(out.uri, {
    mimeType: 'application/dxf',
    UTI: 'com.autodesk.dxf',
    dialogTitle: `Lưu ${name}`,
  });
}
