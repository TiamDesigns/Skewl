const { app, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');

const REPO_OWNER = 'TiamDesigns';
const REPO_NAME = 'Skewl';
const DEFAULT_RELEASE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const ALLOWED_RELEASE_PREFIX = `https://github.com/${REPO_OWNER}/${REPO_NAME}/`;

function normalizeReleaseNotes(raw) {
  if (!raw) return null;

  let text = '';
  if (Array.isArray(raw)) {
    text = raw
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (entry && typeof entry === 'object') {
          const note = entry.note ? String(entry.note) : '';
          return entry.version && note ? `v${entry.version}\n${note}` : note;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  } else {
    text = String(raw);
  }

  const cleaned = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return cleaned || null;
}

function formatUpdateError(err) {
  const raw = String(err?.message || err || 'Unknown update error');
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|net::ERR_/i.test(raw)) {
    return 'Could not reach GitHub. Check your internet connection and try again.';
  }
  if (/\b404\b|No published versions|Cannot find latest\.yml/i.test(raw)) {
    return 'No published GitHub release metadata (latest.yml) was found yet.';
  }
  const firstLine = raw.split(/\r?\n/)[0].trim();
  return firstLine.length > 220 ? `${firstLine.slice(0, 217)}...` : firstLine;
}

function sanitizeReleaseUrl(url) {
  if (typeof url === 'string' && url.startsWith(ALLOWED_RELEASE_PREFIX)) {
    return url;
  }
  return DEFAULT_RELEASE_URL;
}

function initAutoUpdater({ getMainWindow, isSmokeTest }) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  const state = {
    status: 'idle',
    currentVersion: app.getVersion(),
    availableVersion: null,
    releaseNotes: null,
    releaseUrl: DEFAULT_RELEASE_URL,
    percent: 0,
    transferredBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    error: null,
    isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_FILE),
    lastCheckedAt: null,
    silent: false,
  };

  let startupCheckScheduled = false;
  let startupTimer = null;

  function getState() {
    return { ...state };
  }

  function broadcast() {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('desktop:update-state', getState());
    }
  }

  autoUpdater.on('checking-for-update', () => {
    state.status = 'checking';
    state.error = null;
    broadcast();
  });

  autoUpdater.on('update-available', (info) => {
    const version = info?.version ? String(info.version) : null;
    state.status = 'available';
    state.availableVersion = version;
    state.releaseNotes = normalizeReleaseNotes(info?.releaseNotes);
    state.releaseUrl = version
      ? `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/tag/v${version}`
      : DEFAULT_RELEASE_URL;
    state.percent = 0;
    state.transferredBytes = 0;
    state.totalBytes = 0;
    state.bytesPerSecond = 0;
    state.error = null;
    state.lastCheckedAt = Date.now();
    broadcast();
  });

  autoUpdater.on('update-not-available', () => {
    state.status = 'not-available';
    state.availableVersion = null;
    state.releaseNotes = null;
    state.releaseUrl = DEFAULT_RELEASE_URL;
    state.percent = 0;
    state.transferredBytes = 0;
    state.totalBytes = 0;
    state.bytesPerSecond = 0;
    state.error = null;
    state.lastCheckedAt = Date.now();
    broadcast();
  });

  autoUpdater.on('download-progress', (progress) => {
    state.status = 'downloading';
    state.percent = Number(progress?.percent || 0);
    state.transferredBytes = Number(progress?.transferred || 0);
    state.totalBytes = Number(progress?.total || 0);
    state.bytesPerSecond = Number(progress?.bytesPerSecond || 0);
    state.error = null;
    broadcast();
  });

  autoUpdater.on('update-downloaded', (info) => {
    state.status = 'downloaded';
    state.availableVersion = info?.version ? String(info.version) : state.availableVersion;
    state.releaseNotes = normalizeReleaseNotes(info?.releaseNotes) ?? state.releaseNotes;
    state.percent = 100;
    state.error = null;
    broadcast();
  });

  autoUpdater.on('error', (err) => {
    state.status = 'error';
    state.error = formatUpdateError(err);
    state.lastCheckedAt = Date.now();
    broadcast();
  });

  async function checkForUpdates({ silent = false } = {}) {
    if (!app.isPackaged) {
      state.status = 'unsupported';
      state.silent = Boolean(silent);
      state.error = 'Update checks are available in the installed desktop app.';
      state.lastCheckedAt = Date.now();
      broadcast();
      return getState();
    }

    if (state.status === 'checking' || state.status === 'downloading') {
      if (!silent && state.silent) {
        state.silent = false;
        broadcast();
      }
      return getState();
    }

    state.silent = Boolean(silent);
    state.status = 'checking';
    state.error = null;
    broadcast();

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      state.status = 'error';
      state.error = formatUpdateError(err);
      state.lastCheckedAt = Date.now();
      broadcast();
    }

    return getState();
  }

  function scheduleStartupCheck() {
    if (!app.isPackaged || isSmokeTest || startupCheckScheduled) return;
    startupCheckScheduled = true;
    startupTimer = setTimeout(() => {
      startupTimer = null;
      checkForUpdates({ silent: true }).catch(() => {});
    }, 3500);
  }

  function clearTimers() {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
  }

  ipcMain.handle('desktop:get-update-state', () => getState());
  ipcMain.handle('desktop:check-for-updates', () => checkForUpdates({ silent: false }));

  ipcMain.handle('desktop:download-update', async () => {
    if (!app.isPackaged) {
      return { ok: false, state: getState() };
    }
    if (state.isPortable) {
      const url = sanitizeReleaseUrl(state.releaseUrl);
      await shell.openExternal(url);
      return { ok: false, openedBrowser: true, state: getState() };
    }
    if (state.status === 'downloading' || state.status === 'downloaded') {
      return { ok: true, state: getState() };
    }

    state.silent = false;
    state.status = 'downloading';
    state.percent = 0;
    state.transferredBytes = 0;
    state.totalBytes = 0;
    state.bytesPerSecond = 0;
    state.error = null;
    broadcast();

    try {
      await autoUpdater.downloadUpdate();
      return { ok: true, state: getState() };
    } catch (err) {
      state.status = 'error';
      state.error = formatUpdateError(err);
      broadcast();
      return { ok: false, state: getState() };
    }
  });

  ipcMain.handle('desktop:install-update', () => {
    if (state.status === 'downloaded') {
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('desktop:open-release-page', async () => {
    const url = sanitizeReleaseUrl(state.releaseUrl);
    await shell.openExternal(url);
    return { ok: true, url };
  });

  return {
    checkForUpdates,
    getState,
    scheduleStartupCheck,
    clearTimers,
  };
}

module.exports = { initAutoUpdater };
