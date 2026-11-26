const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  platform: process.platform,
  startTabletServer: () => ipcRenderer.invoke('desktop:start-tablet-server'),
  revealApkInFolder: () => ipcRenderer.invoke('desktop:reveal-apk'),
  onMenuAction: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('desktop:menu-action', listener);
    return () => {
      ipcRenderer.removeListener('desktop:menu-action', listener);
    };
  },
});
