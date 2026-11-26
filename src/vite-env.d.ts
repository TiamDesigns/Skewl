/// <reference types="vite/client" />

interface DesktopMenuEvent {
  action:
    | 'go-home'
    | 'open-settings'
    | 'toggle-formulas'
    | 'open-tablet'
    | 'toggle-theme'
    | 'set-theme'
    | 'select-module';
  payload?: string;
}

interface DesktopAPI {
  isDesktop: boolean;
  platform: string;
  startTabletServer?: () => Promise<{
    port: number;
    urls: string[];
    apkUrls?: string[];
    hasApk?: boolean;
    apkPath?: string | null;
    apkFilename?: string;
  }>;
  revealApkInFolder?: () => Promise<{ exists: boolean; apkPath: string | null; sizeBytes: number }>;
  onMenuAction: (callback: (event: DesktopMenuEvent) => void) => () => void;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}

export {};
