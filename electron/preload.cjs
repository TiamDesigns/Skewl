const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  platform: process.platform,
  startTabletServer: () => ipcRenderer.invoke('desktop:start-tablet-server'),
  revealApkInFolder: () => ipcRenderer.invoke('desktop:reveal-apk'),
  getUpdateState: () => ipcRenderer.invoke('desktop:get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  openReleasePage: () => ipcRenderer.invoke('desktop:open-release-page'),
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
