import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DwgEngineHost } from './src/dwg/DwgEngine';
import { DxfError, parseDxf } from './src/dxf/parser';
import { Drawing } from './src/dxf/types';
import { SAMPLE_DXF, SAMPLE_NAME } from './src/sample';
import HomeScreen from './src/screens/HomeScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ViewerScreen from './src/screens/ViewerScreen';
import { addRecent, listRecent, readRecent, RecentItem, removeRecent } from './src/settings/recent';
import { SettingsProvider, useSettings } from './src/settings/settings';
import { LoadStage, pickCadFile, STAGE_LABEL } from './src/utils/openFile';
import { checkForUpdate, promptUpdate } from './src/utils/update';

interface Opened {
  drawing: Drawing;
  name: string;
  dxf: string;
  convertedFromDwg: boolean;
}

function Main() {
  const { settings, update } = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Kiểm tra bản mới một lần sau khi mở app (đợi vài giây để cài đặt đã lưu được nạp xong)
  useEffect(() => {
    const t = setTimeout(async () => {
      const s = settingsRef.current;
      if (!s.autoCheckUpdate) return;
      try {
        const u = await checkForUpdate();
        if (u && u.version !== settingsRef.current.skippedVersion) {
          promptUpdate(u, (v) => update({ skippedVersion: v }));
        }
      } catch {
        // không có mạng: bỏ qua, lần sau kiểm tra lại
      }
    }, 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [recent, setRecent] = useState<RecentItem[]>([]);

  const refreshRecent = useCallback(async () => setRecent(settings.keepRecent ? await listRecent() : []), [settings.keepRecent]);
  useEffect(() => { refreshRecent(); }, [refreshRecent, opened, showSettings]);

  const load = (name: string, dxf: string, convertedFromDwg: boolean, remember: boolean) => {
    setLoading('Đang dựng bản vẽ…');
    // Nhường một nhịp cho giao diện hiện vòng xoay trước khi phân tích file lớn
    setTimeout(() => {
      try {
        const drawing = parseDxf(dxf);
        if (!drawing.shapes.length) throw new DxfError('Bản vẽ không có đối tượng nào trong Model space mà app đọc được.');
        setOpened({ drawing, name, dxf, convertedFromDwg });
        setError(null);
        if (remember && settings.keepRecent) addRecent(name, dxf, convertedFromDwg).catch(() => {});
      } catch (e) {
        setError(e instanceof DxfError ? e.message : `Không đọc được file: ${(e as Error).message}`);
      } finally {
        setLoading(null);
      }
    }, 30);
  };

  const openFile = async () => {
    setError(null);
    try {
      const f = await pickCadFile((s: LoadStage) => setLoading(STAGE_LABEL[s]));
      if (f) load(f.name, f.text, f.convertedFromDwg, true);
      else setLoading(null);
    } catch (e) {
      setLoading(null);
      setError((e as Error).message);
    }
  };

  const openRecent = async (it: RecentItem) => {
    setError(null);
    try {
      load(it.name, await readRecent(it.id), it.fromDwg, true);
    } catch {
      setError('Bản lưu của file này không còn. Hãy mở lại file gốc.');
      await removeRecent(it.id);
      refreshRecent();
    }
  };

  return (
    <>
      {opened ? (
        <ViewerScreen
          drawing={opened.drawing}
          fileName={opened.name}
          dxfText={opened.dxf}
          convertedFromDwg={opened.convertedFromDwg}
          onClose={() => setOpened(null)}
          onSettings={() => setShowSettings(true)}
        />
      ) : (
        <HomeScreen
          loading={loading}
          error={error}
          recent={recent}
          onOpen={openFile}
          onSample={() => load(SAMPLE_NAME, SAMPLE_DXF, false, false)}
          onOpenRecent={openRecent}
          onRemoveRecent={async (it) => { await removeRecent(it.id); refreshRecent(); }}
          onSettings={() => setShowSettings(true)}
        />
      )}
      <Modal visible={showSettings} animationType="slide" onRequestClose={() => setShowSettings(false)}>
        <SafeAreaProvider>
          <SettingsScreen onClose={() => setShowSettings(false)} />
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SettingsProvider>
          <StatusBar style="light" />
          <Main />
          {/* Bộ đọc DWG chạy ngầm, chỉ khởi động khi mở file .dwg hoặc khi tải sẵn trong Cài đặt */}
          <DwgEngineHost />
        </SettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
