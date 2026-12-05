/**
 * "Bộ máy" đọc DWG chạy ngầm.
 *
 * Hermes (bộ chạy JavaScript của React Native) không chạy được WebAssembly, nên app mở một
 * WebView ẩn 1x1 pixel. Bên trong nó chạy LibreDWG (GNU, đã dịch sang WebAssembly bởi gói
 * @mlightcad/libredwg-web). App gửi file DWG vào, nhận lại dữ liệu bản vẽ dạng JSON, rồi
 * dwgToDxf() chuyển sang DXF. Người dùng không thấy WebView này.
 *
 * WebView chỉ được tạo khi mở file DWG đầu tiên (không tốn tài nguyên nếu chỉ dùng DXF).
 * Lần đầu cần Internet để tải bộ đọc (~8 MB); sau đó WebView lưu vào bộ nhớ đệm.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { DwgDatabaseLike } from './dwgToDxf';

const LIB_VERSION = '0.9.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@${LIB_VERSION}/`;
const CHUNK = 256 * 1024; // gửi base64 theo từng phần 256 KB để không làm nghẽn cầu nối
const READY_TIMEOUT_MS = 90_000;
const CONVERT_TIMEOUT_MS = 180_000;

export type DwgStage = 'engine' | 'sending' | 'reading' | 'transfer';

const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<script type="module">
const send = (m) => window.ReactNativeWebView.postMessage(JSON.stringify(m));
let lib = null, mod = null, chunks = [];
const strip = (k, v) => (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) ? undefined : v;
window.__dwg = {
  async warm(id) {
    try {
      if (!lib) lib = await mod.LibreDwg.create('${CDN}wasm/');
      send({ id, type: 'warm' });
    } catch (e) {
      send({ id, type: 'error', message: String((e && e.message) || e) });
    }
  },
  begin() { chunks = []; },
  chunk(s) { chunks.push(s); },
  async end(id) {
    try {
      if (!lib) {
        send({ id, type: 'progress', stage: 'engine' });
        lib = await mod.LibreDwg.create('${CDN}wasm/');
      }
      send({ id, type: 'progress', stage: 'reading' });
      const bin = atob(chunks.join('')); chunks = [];
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const dwg = lib.dwg_read_data(bytes.buffer, mod.Dwg_File_Type.DWG);
      if (!dwg) throw new Error('LibreDWG không đọc được file (có thể file hỏng hoặc phiên bản quá mới).');
      const db = lib.convert(dwg);
      try { lib.dwg_free(dwg); } catch (e) {}
      delete db.thumbnailImage;
      send({ id, type: 'progress', stage: 'transfer' });
      send({ id, type: 'done', json: JSON.stringify(db, strip) });
    } catch (e) {
      send({ id, type: 'error', message: String((e && e.message) || e) });
    }
  },
};
import('${CDN}dist/libredwg-web.js')
  .then((m) => { mod = m; send({ type: 'ready' }); })
  .catch((e) => send({ type: 'fatal', message: String((e && e.message) || e) }));
</script></body></html>`;

// ---------------------------------------------------------------------------
// Cầu nối giữa hàm convertDwg() và component đang được gắn trong cây giao diện
// ---------------------------------------------------------------------------

interface Pending {
  resolve: (db: DwgDatabaseLike) => void;
  reject: (e: Error) => void;
  onStage?: (s: DwgStage) => void;
  timer: ReturnType<typeof setTimeout>;
}

let activate: (() => void) | null = null;
let inject: ((js: string) => void) | null = null;
let readyWaiters: { resolve: () => void; reject: (e: Error) => void }[] = [];
let isReady = false;
let nextId = 1;
const pending = new Map<number, Pending>();

const OFFLINE_MSG =
  'Không tải được bộ đọc DWG. Lần đầu mở file DWG cần kết nối Internet để tải bộ đọc (~8 MB); ' +
  'các lần sau dùng được khi không có mạng.';

function waitReady(): Promise<void> {
  if (isReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      readyWaiters = readyWaiters.filter((w) => w.resolve !== done);
      reject(new Error(OFFLINE_MSG));
    }, READY_TIMEOUT_MS);
    const done = () => { clearTimeout(timer); resolve(); };
    readyWaiters.push({ resolve: done, reject: (e) => { clearTimeout(timer); reject(e); } });
    activate?.();
  });
}

/** Tải sẵn bộ đọc DWG (để lần sau mở DWG không cần mạng). */
export async function preloadDwgEngine(): Promise<void> {
  if (!activate) throw new Error('Bộ đọc DWG chưa sẵn sàng.');
  await waitReady();
  const id = nextId++;
  await new Promise<DwgDatabaseLike>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(OFFLINE_MSG));
    }, READY_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    inject!(`window.__dwg.warm(${id});true;`);
  });
  warmed = true;
}

let warmed = false;
/** Đã tải xong bộ đọc trong phiên này chưa. */
export const isDwgEngineWarm = () => warmed;

/** Đọc file DWG (dạng base64) và trả về dữ liệu bản vẽ của LibreDWG. */
export async function convertDwg(base64: string, onStage?: (s: DwgStage) => void): Promise<DwgDatabaseLike> {
  if (!activate) throw new Error('Bộ đọc DWG chưa sẵn sàng (thiếu <DwgEngineHost /> trong App).');
  onStage?.('engine');
  await waitReady();
  const id = nextId++;
  return new Promise<DwgDatabaseLike>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Đọc file DWG quá lâu. File có thể quá lớn hoặc bị hỏng.'));
    }, CONVERT_TIMEOUT_MS);
    pending.set(id, { resolve, reject, onStage, timer });
    onStage?.('sending');
    inject!(`window.__dwg.begin(${id});true;`);
    for (let i = 0; i < base64.length; i += CHUNK) {
      inject!(`window.__dwg.chunk(${JSON.stringify(base64.slice(i, i + CHUNK))});true;`);
    }
    inject!(`window.__dwg.end(${id});true;`);
  });
}

function failAll(message: string) {
  isReady = false;
  readyWaiters.forEach((w) => w.reject(new Error(message)));
  readyWaiters = [];
  pending.forEach((p) => { clearTimeout(p.timer); p.reject(new Error(message)); });
  pending.clear();
}

/** Gắn một lần ở gốc App. Không hiển thị gì. */
export function DwgEngineHost() {
  const [active, setActive] = useState(false);
  const ref = useRef<WebView>(null);

  useEffect(() => {
    activate = () => setActive(true);
    inject = (js) => ref.current?.injectJavaScript(js);
    return () => {
      activate = null;
      inject = null;
    };
  }, []);

  const onMessage = (e: WebViewMessageEvent) => {
    let m: any;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === 'ready') {
      isReady = true;
      readyWaiters.forEach((w) => w.resolve());
      readyWaiters = [];
      return;
    }
    if (m.type === 'fatal') {
      failAll(OFFLINE_MSG);
      setActive(false); // gỡ WebView; lần mở DWG sau sẽ tạo lại và thử tải lại
      return;
    }
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') p.onStage?.(m.stage);
    else if (m.type === 'warm') {
      clearTimeout(p.timer);
      pending.delete(m.id);
      p.resolve({});
    } else if (m.type === 'done' || m.type === 'error') {
      clearTimeout(p.timer);
      pending.delete(m.id);
      if (m.type === 'error') p.reject(new Error(`Không đọc được file DWG: ${m.message}`));
      else {
        warmed = true;
        try { p.resolve(JSON.parse(m.json)); } catch (err) { p.reject(err as Error); }
      }
    }
  };

  const crashed = () => {
    failAll('Bộ đọc DWG bị hệ thống dừng (có thể do thiếu bộ nhớ với file lớn). Hãy thử lại.');
    setActive(false);
  };

  if (!active) return null;
  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        ref={ref}
        source={{ html: HTML, baseUrl: 'https://cdn.jsdelivr.net/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        cacheEnabled
        cacheMode="LOAD_CACHE_ELSE_NETWORK"
        onMessage={onMessage}
        onError={() => { failAll(OFFLINE_MSG); setActive(false); }}
        onContentProcessDidTerminate={crashed}
        onRenderProcessGone={crashed}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 },
});
