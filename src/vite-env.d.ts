/// <reference types="vite/client" />

interface DesktopMenuEvent {
  action:
    | 'go-home'
    | 'open-notebook'
    | 'open-scratchpad'
    | 'open-settings'
    | 'toggle-formulas'
    | 'open-tablet'
    | 'open-update-modal'
    | 'open-catalog'
    | 'select-course-module'
    | 'toggle-theme'
    | 'set-theme';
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

  type DesktopUpdatePlatform =
    | 'windows-nsis'
    | 'windows-portable'
    | 'desktop-dev'
    | 'android'
    | 'web';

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
    platform?: DesktopUpdatePlatform;
    canAutoInstall?: boolean;
    downloadUrl?: string | null;
    assetName?: string | null;
    source?: 'electron-updater' | 'github-api';
  }

  interface DesktopCourseMenuEntry {
    id: string;
    code: string;
    title: string;
    modules: Array<{ id: string; number: number; shortTitle: string }>;
  }

  interface DesktopCourseAPI {
    fetchCatalog: () => Promise<{
      catalog: import('./courses/coursePackTypes').CourseCatalog;
      fromCache: boolean;
    }>;
    listInstalled: () => Promise<import('./courses/coursePackTypes').InstalledCourseRecord[]>;
    readBundle: (
      courseId: string,
    ) => Promise<{
      manifest: import('./courses/coursePackTypes').CoursePackManifest;
      code: string;
    } | null>;
    install: (
      manifest: import('./courses/coursePackTypes').CoursePackManifest,
      catalogBaseUrl?: string,
    ) => Promise<{
      manifest: import('./courses/coursePackTypes').CoursePackManifest;
      code: string;
    }>;
    uninstall: (courseId: string) => Promise<{ ok: boolean }>;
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
    notifyOnline?: () => Promise<DesktopUpdateState>;
    downloadUpdate?: () => Promise<{ ok: boolean; openedBrowser?: boolean; state: DesktopUpdateState }>;
    installUpdate?: () => Promise<{ ok: boolean }>;
    openReleasePage?: () => Promise<{ ok: boolean; url: string }>;
    syncCourseMenu?: (courses: DesktopCourseMenuEntry[]) => Promise<{ ok: boolean }>;
    courses?: DesktopCourseAPI;
    onUpdateState?: (callback: (state: DesktopUpdateState) => void) => () => void;
    onMenuAction: (callback: (event: DesktopMenuEvent) => void) => () => void;
  }

  interface Window {
    desktopAPI?: DesktopAPI;
  }
}

export {};
