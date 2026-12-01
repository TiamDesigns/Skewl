const fs = require('node:fs');
const path = require('node:path');
const { app, ipcMain, net, powerMonitor, shell } = require('electron');
const { autoUpdater } = require('electron-updater');

const REPO_OWNER = 'TiamDesigns';
const REPO_NAME = 'Skewl';
const GITHUB_API_LATEST_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const DEFAULT_RELEASE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const ALLOWED_RELEASE_PREFIX = `https://github.com/${REPO_OWNER}/${REPO_NAME}/`;

const STARTUP_DELAY_MS = 3500;
const PERIODIC_INTERVAL_MS = 2 * 60 * 60 * 1000;
const MIN_AUTO_CHECK_GAP_MS = 15 * 60 * 1000;
const RETRY_DELAYS_MS = [30 * 1000, 120 * 1000, 300 * 1000];
const FETCH_TIMEOUT_MS = 12000;

function parseSemver(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  if (!cleaned) return null;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || null,
  };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

function isNewerVersion(candidate, current) {
  const pc = parseSemver(candidate);
  const pcur = parseSemver(current);
  if (!pc || !pcur) return false;
  if (pc.prerelease !== null) return false;
  return compareSemver(candidate, current) > 0;
}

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
  if (/AbortError|aborted|timeout/i.test(raw)) {
    return 'GitHub update check timed out. Check your connection and try again.';
  }
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|net::ERR_|fetch failed/i.test(raw)) {
    return 'Could not reach GitHub. Check your internet connection and try again.';
  }
  if (/\b404\b|No published versions|Cannot find latest\.yml/i.test(raw)) {
    return 'No published GitHub release metadata was found yet.';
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

function pickDesktopAsset(assets, isPortable, fallbackUrl) {
  const list = Array.isArray(assets) ? assets : [];
  const preferredSuffix = isPortable ? '-portable.exe' : '-setup.exe';
  for (const asset of list) {
    const name = typeof asset?.name === 'string' ? asset.name : '';
    const url = typeof asset?.browser_download_url === 'string' ? asset.browser_download_url : '';
    if (!name || !url.startsWith(ALLOWED_RELEASE_PREFIX)) continue;
    if (name.toLowerCase().endsWith(preferredSuffix)) {
      return { downloadUrl: url, assetName: name };
    }
  }
  return { downloadUrl: sanitizeReleaseUrl(fallbackUrl), assetName: null };
}

function initAutoUpdater({ getMainWindow, isSmokeTest }) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
  const hasAppUpdateYml =
    app.isPackaged &&
    typeof process.resourcesPath === 'string' &&
    fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
  const canUseElectronUpdater = app.isPackaged && !isPortable && hasAppUpdateYml;
  const platform = isPortable
    ? 'windows-portable'
    : app.isPackaged
      ? 'windows-nsis'
      : 'desktop-dev';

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
    isPortable,
    lastCheckedAt: null,
    silent: false,
    platform,
    canAutoInstall: canUseElectronUpdater,
    downloadUrl: null,
    assetName: null,
    source: canUseElectronUpdater ? 'electron-updater' : 'github-api',
  };

  let startupCheckScheduled = false;
  let startupTimer = null;
  let periodicTimer = null;
  let retryTimer = null;
  let resumeTimer = null;
  let retryCount = 0;
  let checkingViaElectronUpdater = false;
  let resumeListener = null;

  function getState() {
    return { ...state };
  }

  function broadcast() {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('desktop:update-state', getState());
    }
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleSilentRetry() {
    if (!app.isPackaged || isSmokeTest) return;
    if (retryCount >= RETRY_DELAYS_MS.length) return;
    const delayMs = RETRY_DELAYS_MS[retryCount];
    retryCount += 1;
    clearRetryTimer();
    retryTimer = setTimeout(() => {
      retryTimer = null;
      checkForUpdates({ silent: true, auto: false }).catch(() => {});
    }, delayMs);
  }

  async function fetchWithTimeout(url, accept) {
    const fetchFn =
      net && typeof net.fetch === 'function' ? net.fetch.bind(net) : globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      throw new Error('Network fetch is unavailable.');
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      return await fetchFn(url, {
        headers: {
          Accept: accept,
          'User-Agent': `Skewl/${state.currentVersion}`,
        },
        cache: 'no-store',
        signal: controller?.signal,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchLatestReleaseFromGithub() {
    const apiRes = await fetchWithTimeout(GITHUB_API_LATEST_URL, 'application/vnd.github+json');

    // Fall back to github.com/releases/latest JSON on anonymous REST API rate limits (403/429).
    if (apiRes.status === 403 || apiRes.status === 429) {
      const webRes = await fetchWithTimeout(DEFAULT_RELEASE_URL, 'application/json');
      if (!webRes.ok) {
        throw new Error(`GitHub release check failed (HTTP ${webRes.status})`);
      }
      const webJson = await webRes.json();
      const tag = String(webJson?.tag_name || '').trim();
      const parsed = parseSemver(tag);
      const releaseUrl = tag
        ? sanitizeReleaseUrl(`${ALLOWED_RELEASE_PREFIX}releases/tag/${tag}`)
        : DEFAULT_RELEASE_URL;
      if (!parsed) {
        return {
          status: 'not-available',
          availableVersion: null,
          releaseNotes: null,
          releaseUrl,
          downloadUrl: null,
          assetName: null,
        };
      }
      const cleanVer = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
      if (!isNewerVersion(cleanVer, state.currentVersion)) {
        return {
          status: 'not-available',
          availableVersion: null,
          releaseNotes: null,
          releaseUrl,
          downloadUrl: null,
          assetName: null,
        };
      }
      const assetName = `Skewl-${cleanVer}-${isPortable ? 'Portable' : 'Setup'}.exe`;
      const downloadUrl = sanitizeReleaseUrl(
        `${ALLOWED_RELEASE_PREFIX}releases/download/${tag}/${assetName}`,
      );
      return {
        status: 'available',
        availableVersion: cleanVer,
        releaseNotes: null,
        releaseUrl,
        downloadUrl,
        assetName,
      };
    }

    if (!apiRes.ok) {
      throw new Error(`GitHub API returned HTTP ${apiRes.status}`);
    }

    const data = await apiRes.json();
    if (data?.draft || data?.prerelease) {
      return {
        status: 'not-available',
        availableVersion: null,
        releaseNotes: null,
        releaseUrl: DEFAULT_RELEASE_URL,
        downloadUrl: null,
        assetName: null,
      };
    }

    const tag = String(data?.tag_name || '').trim();
    const parsed = parseSemver(tag);
    const releaseUrl = sanitizeReleaseUrl(
      data?.html_url || (tag ? `${ALLOWED_RELEASE_PREFIX}releases/tag/${tag}` : DEFAULT_RELEASE_URL),
    );
    if (!parsed) {
      return {
        status: 'not-available',
        availableVersion: null,
        releaseNotes: null,
        releaseUrl,
        downloadUrl: null,
        assetName: null,
      };
    }

    const cleanVer = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
    if (!isNewerVersion(cleanVer, state.currentVersion)) {
      return {
        status: 'not-available',
        availableVersion: null,
        releaseNotes: null,
        releaseUrl,
        downloadUrl: null,
        assetName: null,
      };
    }

    const picked = pickDesktopAsset(data?.assets, isPortable, releaseUrl);
    return {
      status: 'available',
      availableVersion: cleanVer,
      releaseNotes: normalizeReleaseNotes(data?.body),
      releaseUrl,
      downloadUrl: picked.downloadUrl,
      assetName: picked.assetName,
    };
  }

  autoUpdater.on('checking-for-update', () => {
    state.status = 'checking';
    state.error = null;
    broadcast();
  });

  autoUpdater.on('update-available', (info) => {
    const version = info?.version ? String(info.version) : null;
    retryCount = 0;
    clearRetryTimer();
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
    state.canAutoInstall = canUseElectronUpdater;
    state.downloadUrl = null;
    state.assetName = null;
    state.source = 'electron-updater';
    broadcast();
  });

  autoUpdater.on('update-not-available', () => {
    retryCount = 0;
    clearRetryTimer();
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
    state.canAutoInstall = canUseElectronUpdater;
    state.downloadUrl = null;
    state.assetName = null;
    state.source = 'electron-updater';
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
    state.canAutoInstall = true;
    broadcast();
  });

  autoUpdater.on('error', (err) => {
    if (checkingViaElectronUpdater) {
      // Let checkForUpdates handle fallback to GitHub Releases API before exposing an error.
      return;
    }
    state.status = 'error';
    state.error = formatUpdateError(err);
    state.lastCheckedAt = Date.now();
    broadcast();
  });

  async function applyGithubFallback() {
    const res = await fetchLatestReleaseFromGithub();
    retryCount = 0;
    clearRetryTimer();
    state.status = res.status;
    state.availableVersion = res.availableVersion;
    state.releaseNotes = res.releaseNotes;
    state.releaseUrl = res.releaseUrl;
    state.downloadUrl = res.downloadUrl;
    state.assetName = res.assetName;
    state.percent = 0;
    state.transferredBytes = 0;
    state.totalBytes = 0;
    state.bytesPerSecond = 0;
    state.error = null;
    state.lastCheckedAt = Date.now();
    state.canAutoInstall = false;
    state.source = 'github-api';
    broadcast();
  }

  async function checkForUpdates({ silent = false, auto = false } = {}) {
    if (state.status === 'checking' || state.status === 'downloading' || state.status === 'downloaded') {
      if (!silent && state.silent) {
        state.silent = false;
        broadcast();
      }
      return getState();
    }

    if (
      auto &&
      state.status !== 'error' &&
      state.lastCheckedAt &&
      Date.now() - state.lastCheckedAt < MIN_AUTO_CHECK_GAP_MS
    ) {
      return getState();
    }

    if (!silent) {
      retryCount = 0;
      clearRetryTimer();
    }

    state.silent = Boolean(silent);
    state.status = 'checking';
    state.error = null;
    broadcast();

    if (canUseElectronUpdater) {
      checkingViaElectronUpdater = true;
      try {
        await autoUpdater.checkForUpdates();
        checkingViaElectronUpdater = false;
        return getState();
      } catch (primaryErr) {
        checkingViaElectronUpdater = false;
        try {
          await applyGithubFallback();
          return getState();
        } catch (fallbackErr) {
          state.status = 'error';
          state.error = formatUpdateError(fallbackErr || primaryErr);
          state.lastCheckedAt = Date.now();
          broadcast();
          if (state.silent) scheduleSilentRetry();
          return getState();
        }
      }
    }

    try {
      await applyGithubFallback();
    } catch (err) {
      state.status = 'error';
      state.error = formatUpdateError(err);
      state.lastCheckedAt = Date.now();
      broadcast();
      if (state.silent) scheduleSilentRetry();
    }

    return getState();
  }

  function scheduleStartupCheck() {
    if (!app.isPackaged || isSmokeTest || startupCheckScheduled) return;
    startupCheckScheduled = true;

    startupTimer = setTimeout(() => {
      startupTimer = null;
      checkForUpdates({ silent: true, auto: false }).catch(() => {});
    }, STARTUP_DELAY_MS);

    periodicTimer = setInterval(() => {
      checkForUpdates({ silent: true, auto: true }).catch(() => {});
    }, PERIODIC_INTERVAL_MS);

    resumeListener = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        checkForUpdates({ silent: true, auto: true }).catch(() => {});
      }, 8000);
    };
    powerMonitor.on('resume', resumeListener);
  }

  function onWindowFocus() {
    if (!app.isPackaged || isSmokeTest) return;
    if (state.status === 'checking' || state.status === 'downloading' || state.status === 'downloaded') {
      return;
    }
    const elapsed = state.lastCheckedAt ? Date.now() - state.lastCheckedAt : Infinity;
    if (state.status === 'error' || elapsed >= MIN_AUTO_CHECK_GAP_MS) {
      checkForUpdates({ silent: true, auto: true }).catch(() => {});
    }
  }

  function onNetworkOnline() {
    if (!app.isPackaged || isSmokeTest) return Promise.resolve(getState());
    if (state.status === 'checking' || state.status === 'downloading' || state.status === 'downloaded') {
      return Promise.resolve(getState());
    }
    const elapsed = state.lastCheckedAt ? Date.now() - state.lastCheckedAt : Infinity;
    if (state.status === 'error' || elapsed >= MIN_AUTO_CHECK_GAP_MS) {
      return checkForUpdates({ silent: true, auto: state.status !== 'error' });
    }
    return Promise.resolve(getState());
  }

  function clearTimers() {
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
    if (resumeTimer) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    clearRetryTimer();
    if (resumeListener) {
      powerMonitor.removeListener('resume', resumeListener);
      resumeListener = null;
    }
  }

  ipcMain.handle('desktop:get-update-state', () => getState());
  ipcMain.handle('desktop:check-for-updates', () => checkForUpdates({ silent: false, auto: false }));
  ipcMain.handle('desktop:updater-online', () => onNetworkOnline());

  ipcMain.handle('desktop:download-update', async () => {
    if (!canUseElectronUpdater || !state.canAutoInstall) {
      const url = sanitizeReleaseUrl(state.downloadUrl || state.releaseUrl);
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
    onWindowFocus,
    onNetworkOnline,
    clearTimers,
  };
}

module.exports = { initAutoUpdater };
