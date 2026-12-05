import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { File, Paths } from 'expo-file-system';
import { SnapKind } from '../dxf/types';
import { DisplayUnit } from '../utils/units';

export type { SnapKind };
export type Background = 'dark' | 'black' | 'white';
export type AngleFormat = 'deg' | 'dms' | 'rad';
export type DecimalStyle = 'vn' | 'intl';

export interface Settings {
  // Đơn vị & độ chính xác
  defaultUnit: 'auto' | DisplayUnit; // 'auto' = theo đơn vị ghi trong file
  unitlessAs: DisplayUnit; // file không khai báo đơn vị thì coi 1 đơn vị = ?
  precision: number; // -1 = tự động; 0..6 chữ số thập phân
  decimalStyle: DecimalStyle;
  angleFormat: AngleFormat;
  // Bắt điểm
  snapEnabled: boolean;
  snapModes: Record<SnapKind, boolean>;
  snapRadius: 'small' | 'medium' | 'large';
  snapIgnoreDims: boolean;
  // Hiển thị
  background: Background;
  monochrome: boolean;
  lineWeight: 'thin' | 'normal' | 'thick';
  showText: boolean;
  showDims: boolean;
  // File
  keepRecent: boolean;
  // Cập nhật
  autoCheckUpdate: boolean; // tự kiểm tra bản mới trên GitHub khi mở app
  skippedVersion: string; // bản người dùng chọn "Bỏ qua"
}

export const DEFAULT_SETTINGS: Settings = {
  defaultUnit: 'auto',
  unitlessAs: 'mm',
  precision: -1,
  decimalStyle: 'vn',
  angleFormat: 'deg',
  snapEnabled: true,
  snapModes: { end: true, mid: true, center: true, quad: true, node: true },
  snapRadius: 'medium',
  snapIgnoreDims: true,
  background: 'dark',
  monochrome: false,
  lineWeight: 'normal',
  showText: true,
  showDims: true,
  keepRecent: true,
  autoCheckUpdate: true,
  skippedVersion: '',
};

export const SNAP_RADIUS_PX = { small: 12, medium: 22, large: 36 } as const;
export const LINE_WEIGHT_PX = { thin: 0.8, normal: 1.2, thick: 2 } as const;
export const BACKGROUNDS: Record<Background, string> = { dark: '#1B1F26', black: '#000000', white: '#FFFFFF' };

const settingsFile = () => new File(Paths.document, 'settings.json');

function merge(saved: Partial<Settings> | null): Settings {
  if (!saved || typeof saved !== 'object') return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    snapModes: { ...DEFAULT_SETTINGS.snapModes, ...(saved.snapModes || {}) },
  };
}

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

const SettingsContext = createContext<Ctx>({ settings: DEFAULT_SETTINGS, update: () => {}, reset: () => {} });

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    (async () => {
      try {
        const f = settingsFile();
        if (f.exists) setSettings(merge(JSON.parse(await f.text())));
      } catch {
        // file hỏng → dùng mặc định
      }
    })();
  }, []);

  const value = useMemo<Ctx>(() => {
    const persist = (s: Settings) => {
      try {
        const f = settingsFile();
        if (!f.exists) f.create();
        f.write(JSON.stringify(s));
      } catch {
        // không lưu được thì vẫn dùng trong phiên hiện tại
      }
    };
    return {
      settings,
      update: (patch) =>
        setSettings((prev) => {
          const next = { ...prev, ...patch };
          persist(next);
          return next;
        }),
      reset: () => {
        setSettings(DEFAULT_SETTINGS);
        persist(DEFAULT_SETTINGS);
      },
    };
  }, [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
