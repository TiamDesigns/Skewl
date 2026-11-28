/// <reference types="vite/client" />

interface DesktopMenuEvent {
  action:
    | 'go-home'
    | 'open-settings'
    | 'toggle-formulas'
    | 'open-tablet'
    | 'open-update-modal'
    | 'toggle-theme'
    | 'set-theme'
    | 'select-module'
    | 'select-ceg-module';
  payload?: string;
}

declare global {
  const __APP_VERSION__: string;

  type DesktopUpdateStatus =
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error'
    | 'unsupported';

  interface DesktopUpdateState {
    status: DesktopUpdateStatus;
    currentVersion: string;
    availableVersion: string | null;
    releaseNotes: string | null;
    releaseUrl: string;
    percent: number;
    transferredBytes: number;
    totalBytes: number;
    bytesPerSecond: number;
    error: string | null;
    isPortable: boolean;
    lastCheckedAt: number | null;
    silent: boolean;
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
    getUpdateState?: () => Promise<DesktopUpdateState>;
    checkForUpdates?: () => Promise<DesktopUpdateState>;
    downloadUpdate?: () => Promise<{ ok: boolean; openedBrowser?: boolean; state: DesktopUpdateState }>;
    installUpdate?: () => Promise<{ ok: boolean }>;
    openReleasePage?: () => Promise<{ ok: boolean; url: string }>;
    onUpdateState?: (callback: (state: DesktopUpdateState) => void) => () => void;
    onMenuAction: (callback: (event: DesktopMenuEvent) => void) => () => void;
  }

  interface Window {
    desktopAPI?: DesktopAPI;
  }
}

export {};
