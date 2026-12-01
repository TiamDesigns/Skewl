const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  platform: process.platform,
  startTabletServer: () => ipcRenderer.invoke('desktop:start-tablet-server'),
  revealApkInFolder: () => ipcRenderer.invoke('desktop:reveal-apk'),
  getUpdateState: () => ipcRenderer.invoke('desktop:get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  notifyOnline: () => ipcRenderer.invoke('desktop:updater-online'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  openReleasePage: () => ipcRenderer.invoke('desktop:open-release-page'),
  syncCourseMenu: (courses) => ipcRenderer.invoke('desktop:sync-course-menu', courses),
  courses: {
    fetchCatalog: () => ipcRenderer.invoke('desktop:courses-fetch-catalog'),
    listInstalled: () => ipcRenderer.invoke('desktop:courses-list-installed'),
    readBundle: (courseId) => ipcRenderer.invoke('desktop:courses-read-bundle', courseId),
    install: (manifest, catalogBaseUrl) =>
      ipcRenderer.invoke('desktop:courses-install', manifest, catalogBaseUrl),
    uninstall: (courseId) => ipcRenderer.invoke('desktop:courses-uninstall', courseId),
  },
  onUpdateState: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('desktop:update-state', listener);
    return () => {
      ipcRenderer.removeListener('desktop:update-state', listener);
    };
  },
  onMenuAction: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('desktop:menu-action', listener);
    return () => {
      ipcRenderer.removeListener('desktop:menu-action', listener);
    };
  },
});
