const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { app, ipcMain } = require('electron');

const BASE_URL = 'https://raw.githubusercontent.com/TiamDesigns/Skewl/course-packs';
const CATALOG_URL = `${BASE_URL}/catalog.json`;
const COURSE_ID_RE = /^[a-z0-9-]+$/;

function validateCourseId(courseId) {
  if (typeof courseId !== 'string' || !COURSE_ID_RE.test(courseId)) {
    throw new Error(`Invalid course ID: ${String(courseId)}`);
  }
  return courseId;
}

function writeAtomicUtf8(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function initCourseStore() {
  const coursesRoot = path.join(app.getPath('userData'), 'courses');
  const installedIndexPath = path.join(coursesRoot, 'installed.json');
  const catalogCachePath = path.join(coursesRoot, 'catalog-cache.json');

  function getBundlePath(courseId) {
    validateCourseId(courseId);
    return path.join(coursesRoot, courseId, 'bundle.js');
  }

  function readInstalledMap() {
    try {
      if (!fs.existsSync(installedIndexPath)) return {};
      const parsed = JSON.parse(fs.readFileSync(installedIndexPath, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeInstalledMap(map) {
    writeAtomicUtf8(installedIndexPath, JSON.stringify(map, null, 2));
  }

  ipcMain.handle('desktop:courses-fetch-catalog', async () => {
    try {
      const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching GitHub course catalog`);
      }
      const catalog = await res.json();
      if (!catalog || !Array.isArray(catalog.courses)) {
        throw new Error('Invalid GitHub course catalog payload.');
      }
      writeAtomicUtf8(catalogCachePath, JSON.stringify(catalog, null, 2));
      return { catalog, fromCache: false };
    } catch (err) {
      if (fs.existsSync(catalogCachePath)) {
        try {
          const cached = JSON.parse(fs.readFileSync(catalogCachePath, 'utf8'));
          if (cached && Array.isArray(cached.courses)) {
            return { catalog: cached, fromCache: true };
          }
        } catch {
          // ignore corrupted cache
        }
      }
      throw new Error(err?.message || 'Failed to fetch GitHub course catalog.');
    }
  });

  ipcMain.handle('desktop:courses-list-installed', () => {
    const map = readInstalledMap();
    const list = [];
    for (const rec of Object.values(map)) {
      const id = rec?.manifest?.id;
      if (!id || !COURSE_ID_RE.test(id)) continue;
      if (fs.existsSync(getBundlePath(id))) {
        list.push(rec);
      }
    }
    return list;
  });

  ipcMain.handle('desktop:courses-read-bundle', (_event, courseId) => {
    validateCourseId(courseId);
    const map = readInstalledMap();
    const rec = map[courseId];
    const bundlePath = getBundlePath(courseId);
    if (!rec?.manifest || !fs.existsSync(bundlePath)) {
      return null;
    }
    const code = fs.readFileSync(bundlePath, 'utf8');
    return { manifest: rec.manifest, code };
  });

  ipcMain.handle('desktop:courses-install', async (_event, manifest, catalogBaseUrl) => {
    if (!manifest || typeof manifest !== 'object') {
      throw new Error('Invalid course manifest.');
    }
    const courseId = validateCourseId(manifest.id);
    const base = String(catalogBaseUrl || BASE_URL).replace(/\/+$/, '');
    const cleanFile = String(manifest.bundleFile || `packs/${courseId}.js`).replace(/^\/+/, '');
    const bundleUrl = `${base}/${cleanFile}`;

    if (!bundleUrl.startsWith(`${BASE_URL}/`)) {
      throw new Error(`Untrusted course pack URL: ${bundleUrl}`);
    }

    const res = await fetch(`${bundleUrl}?t=${Date.now()}`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading ${manifest.code || courseId}`);
    }
    const code = await res.text();
    if (!code || code.length < 32) {
      throw new Error(`Downloaded course bundle for ${manifest.code || courseId} was empty.`);
    }

    const actualHash = crypto.createHash('sha256').update(code, 'utf8').digest('hex');
    if (manifest.sha256 && actualHash.toLowerCase() !== String(manifest.sha256).toLowerCase()) {
      throw new Error(`Integrity check failed for ${manifest.code || courseId} (SHA-256 mismatch).`);
    }

    writeAtomicUtf8(getBundlePath(courseId), code);
    const map = readInstalledMap();
    map[courseId] = {
      manifest,
      installedAt: Date.now(),
      sha256: actualHash,
    };
    writeInstalledMap(map);

    return { manifest, code };
  });

  ipcMain.handle('desktop:courses-uninstall', (_event, courseId) => {
    validateCourseId(courseId);
    const courseDir = path.join(coursesRoot, courseId);
    if (fs.existsSync(courseDir)) {
      fs.rmSync(courseDir, { recursive: true, force: true });
    }
    const map = readInstalledMap();
    if (courseId in map) {
      delete map[courseId];
      writeInstalledMap(map);
    }
    return { ok: true };
  });
}

module.exports = { initCourseStore };
