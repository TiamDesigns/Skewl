const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { startTabletServer } = require('../scripts/tablet-server.cjs');
const { initAutoUpdater } = require('./updater.cjs');

let mainWindow = null;
let tabletServerState = null;
let updaterController = null;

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

function buildAppMenu() {
  const template = [
    {
      label: 'Skewl',
      submenu: [
        {
          label: 'All Courses Hub',
          accelerator: 'CmdOrCtrl+H',
          click: () => sendMenuAction('go-home'),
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
      label: 'ELG 2138',
      submenu: [
        { label: '1. Elements, PSC & Tellegen', accelerator: 'CmdOrCtrl+1', click: () => sendMenuAction('select-module', 'mod1') },
        { label: '2. Ohm, KCL/KVL, Dividers & Metering', accelerator: 'CmdOrCtrl+2', click: () => sendMenuAction('select-module', 'mod2') },
        { label: '3. Nodal & Mesh + Supernode/Supermesh Lasso', accelerator: 'CmdOrCtrl+3', click: () => sendMenuAction('select-module', 'mod3') },
        { label: '4. Theorems, Thévenin & Max Power', accelerator: 'CmdOrCtrl+4', click: () => sendMenuAction('select-module', 'mod4') },
        { type: 'separator' },
        { label: '5. Energy Storage & Initial Conditions (0⁻, 0⁺, ∞)', accelerator: 'CmdOrCtrl+5', click: () => sendMenuAction('select-module', 'mod5') },
        { label: '6. First-Order RL/RC Complete Response', accelerator: 'CmdOrCtrl+6', click: () => sendMenuAction('select-module', 'mod6') },
        { label: '7. Sinusoidal RLC Steady-State Response', accelerator: 'CmdOrCtrl+7', click: () => sendMenuAction('select-module', 'mod7') },
        { label: '8. AC Steady-State Power Analysis (I & II)', accelerator: 'CmdOrCtrl+8', click: () => sendMenuAction('select-module', 'mod8') },
      ],
    },
    {
      label: 'CEG 3136',
      submenu: [
        { label: '1. Data Representation, Fixed/Float & Bit Ops', click: () => sendMenuAction('select-ceg-module', 'arch1') },
        { label: '2. STM32 Memory Map & GPIO Drivers', click: () => sendMenuAction('select-ceg-module', 'arch2') },
        { label: '3. ARM Cortex-M4 ISA, Flags & Addressing', click: () => sendMenuAction('select-ceg-module', 'arch3') },
        { label: '4. Branches, IT Blocks, Loops, Stack & AAPCS', click: () => sendMenuAction('select-ceg-module', 'arch4') },
        { type: 'separator' },
        { label: '5. Interrupts, NVIC, EXTI & DMA', click: () => sendMenuAction('select-ceg-module', 'arch5') },
        { label: '6. SysTick, Timers, PWM & Input Capture', click: () => sendMenuAction('select-ceg-module', 'arch6') },
        { label: '7. Analog Conversion: ADC & DAC', click: () => sendMenuAction('select-ceg-module', 'arch7') },
        { label: '8. Serial Protocols: UART, SPI, I2C & USB', click: () => sendMenuAction('select-ceg-module', 'arch8') },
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
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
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

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  updaterController = initAutoUpdater({ getMainWindow: () => mainWindow, isSmokeTest });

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
