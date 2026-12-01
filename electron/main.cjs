const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { startTabletServer } = require('../scripts/tablet-server.cjs');
const { initAutoUpdater } = require('./updater.cjs');
const { initCourseStore } = require('./courseStore.cjs');

let mainWindow = null;
let tabletServerState = null;
let updaterController = null;
let installedMenuCourses = [];

const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);
const isSmokeTest = process.argv.includes('--smoke-test');

function getIconPath() {
  const candidates = [
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../build/icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function sendMenuAction(action, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:menu-action', { action, payload });
  }
}

function buildAppMenu(courses = installedMenuCourses) {
  installedMenuCourses = Array.isArray(courses) ? courses : [];
  const template = [
    {
      label: 'Skewl',
      submenu: [
        {
          label: 'All Courses Hub',
          accelerator: 'CmdOrCtrl+H',
          click: () => sendMenuAction('go-home'),
        },
        {
          label: 'Master Notebook',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendMenuAction('open-notebook'),
        },
        {
          label: 'Standalone Scratchpad',
          accelerator: 'F2',
          click: () => sendMenuAction('open-scratchpad'),
        },
        { type: 'separator' },
        {
          label: 'Formula Reference Sheet',
          accelerator: 'F1',
          click: () => sendMenuAction('toggle-formulas'),
        },
        {
          label: 'Settings & Themes...',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendMenuAction('open-settings'),
        },
        {
          label: 'Install on Android Tablet...',
          click: () => sendMenuAction('open-tablet'),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Courses',
      submenu: [
        {
          label: 'All Courses Hub',
          accelerator: 'CmdOrCtrl+H',
          click: () => sendMenuAction('go-home'),
        },
        {
          label: 'Browse GitHub Course Catalog...',
          click: () => sendMenuAction('open-catalog'),
        },
        { type: 'separator' },
        ...(installedMenuCourses.length === 0
          ? [{ label: 'No courses installed yet', enabled: false }]
          : installedMenuCourses.map((course) => ({
              label: `${course.code} · ${course.title}`,
              submenu: (course.modules || []).map((mod) => ({
                label: `${mod.number}. ${mod.shortTitle}`,
                click: () =>
                  sendMenuAction(
                    'select-course-module',
                    JSON.stringify({ courseId: course.id, moduleId: mod.id }),
                  ),
              })),
            }))),
      ],
    },
    {
      label: 'Themes',
      submenu: [
        { label: 'Bathhouse Ducks (Earthy Wood & Green Onsen)', click: () => sendMenuAction('set-theme', 'bathhouse-ducks') },
        { label: 'Bathhouse Dusk (Dark)', click: () => sendMenuAction('set-theme', 'bathhouse-dusk') },
        { label: 'Midnight Blueprint (Dark)', click: () => sendMenuAction('set-theme', 'midnight-blueprint') },
        { label: 'Oscilloscope Lab (Dark)', click: () => sendMenuAction('set-theme', 'oscilloscope') },
        { type: 'separator' },
        { label: 'Matcha Onsen (Light)', click: () => sendMenuAction('set-theme', 'matcha-onsen') },
        { label: 'Solar Studio (Light)', click: () => sendMenuAction('set-theme', 'solar-studio') },
        { label: 'Sakura Paper (Light)', click: () => sendMenuAction('set-theme', 'sakura-paper') },
        { type: 'separator' },
        { label: 'Cycle Next Theme', accelerator: 'CmdOrCtrl+Shift+T', click: () => sendMenuAction('toggle-theme') },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo', registerAccelerator: process.platform === 'darwin' },
        { role: 'redo', registerAccelerator: process.platform === 'darwin' },
        { type: 'separator' },
        { role: 'cut', registerAccelerator: process.platform === 'darwin' },
        { role: 'copy', registerAccelerator: process.platform === 'darwin' },
        { role: 'paste', registerAccelerator: process.platform === 'darwin' },
        { role: 'selectAll', registerAccelerator: process.platform === 'darwin' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Reference Compendium (F1)',
          click: () => sendMenuAction('toggle-formulas'),
        },
        {
          label: 'Check for Updates...',
          click: () => {
            sendMenuAction('open-update-modal');
            updaterController?.checkForUpdates({ silent: false });
          },
        },
        {
          label: 'About Skewl',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Skewl',
              message: 'Skewl · Interactive Course Studio',
              detail:
                `Version ${app.getVersion()}\n\nMulti-course desktop learning studio featuring ELG 2138 Circuit Theory I, CEG 3136 Computer Architecture II (ARM Cortex-M & Embedded C), interactive scratchpads, and custom course workspaces.`,
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const icon = getIconPath();

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 960,
    minHeight: 680,
    title: 'Skewl · Interactive Course Studio',
    backgroundColor: '#231D18',
    icon,
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!isSmokeTest) {
      mainWindow.show();
    }
  });

  if (isSmokeTest) {
    const errors = [];
    mainWindow.webContents.on('console-message', (event) => {
      if (event.level === 'error') errors.push(event.message);
    });
    mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
      errors.push(`did-fail-load ${code}: ${desc}`);
    });
    mainWindow.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 700));
      try {
        const info = await mainWindow.webContents.executeJavaScript(`({
          title: document.title,
          rootChildren: document.getElementById('root')?.children.length ?? 0,
          hasDesktopAPI: Boolean(window.desktopAPI?.isDesktop),
          svgCount: document.querySelectorAll('svg').length,
          theme: document.documentElement.getAttribute('data-theme')
        })`);
        console.log('SMOKE_RESULT:', JSON.stringify({ ...info, errors }));
        app.exit(info.rootChildren > 0 && info.hasDesktopAPI && errors.length === 0 ? 0 : 1);
      } catch (err) {
        console.error('SMOKE_ERROR:', err);
        app.exit(1);
      }
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (isDev) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  if (app.isPackaged && !isSmokeTest) {
    mainWindow.webContents.once('did-finish-load', () => {
      updaterController?.scheduleStartupCheck();
    });
  }

  mainWindow.on('focus', () => {
    updaterController?.onWindowFocus?.();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  updaterController = initAutoUpdater({ getMainWindow: () => mainWindow, isSmokeTest });
  initCourseStore();

  ipcMain.handle('desktop:sync-course-menu', (_event, courses) => {
    buildAppMenu(courses);
    return { ok: true };
  });

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  const distDir = path.join(__dirname, '../dist');
  const { getLanIPv4Addresses, findAndroidApkPath, APK_FILENAME } = require('../scripts/tablet-server.cjs');

  ipcMain.handle('desktop:start-tablet-server', async () => {
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      throw new Error('Built dist/index.html not found. Run "npm run build" first.');
    }
    if (!tabletServerState) {
      tabletServerState = await startTabletServer(distDir, 4173);
    }
    const ips = getLanIPv4Addresses();
    const urls =
      ips.length > 0
        ? ips.map((ip) => `http://${ip}:${tabletServerState.port}`)
        : [`http://localhost:${tabletServerState.port}`];
    const apkPath = findAndroidApkPath();
    const hasApk = Boolean(apkPath);
    const apkFilename = apkPath ? path.basename(apkPath) : APK_FILENAME;
    const apkUrls = hasApk ? urls.map((u) => `${u}/${apkFilename}`) : [];
    return { port: tabletServerState.port, urls, apkUrls, hasApk, apkPath, apkFilename };
  });

  ipcMain.handle('desktop:reveal-apk', () => {
    const apkPath = findAndroidApkPath();
    if (!apkPath) {
      return { exists: false, apkPath: null, sizeBytes: 0 };
    }
    shell.showItemInFolder(apkPath);
    const stat = fs.statSync(apkPath);
    return { exists: true, apkPath, sizeBytes: stat.size };
  });

  app.whenReady().then(() => {
    buildAppMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('will-quit', () => {
    updaterController?.clearTimers();
    if (tabletServerState?.server) {
      tabletServerState.server.close();
      tabletServerState = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
