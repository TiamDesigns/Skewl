import type {
  CourseCatalog,
  CoursePackManifest,
  InstalledCourseRecord,
} from './coursePackTypes';

export const COURSE_PACKS_BASE_URL =
  'https://raw.githubusercontent.com/TiamDesigns/Skewl/course-packs';
export const CATALOG_URL = `${COURSE_PACKS_BASE_URL}/catalog.json`;
export const CATALOG_CACHE_KEY = 'skewl_course_catalog_cache_v1';

const IDB_NAME = 'skewl_course_packs_db';
const IDB_STORE = 'packs';
const IDB_VERSION = 1;

interface StoredPackEntry {
  id: string;
  manifest: CoursePackManifest;
  code: string;
  installedAt: number;
  sha256: string;
}

function openPacksDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open course storage DB.'));
  });
}

async function idbGetAll(): Promise<StoredPackEntry[]> {
  const db = await openPacksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).getAll();
    req.onsuccess = () => resolve((req.result as StoredPackEntry[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to read installed courses.'));
  });
}

async function idbGet(id: string): Promise<StoredPackEntry | null> {
  const db = await openPacksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve((req.result as StoredPackEntry | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read course pack.'));
  });
}

async function idbPut(entry: StoredPackEntry): Promise<void> {
  const db = await openPacksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save course pack.'));
  });
}

async function idbDelete(id: string): Promise<void> {
  const db = await openPacksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to remove course pack.'));
  });
}

async function sha256HexUtf8(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function resolveBundleUrl(catalogBaseUrl: string | undefined, bundleFile: string): string {
  const base = (catalogBaseUrl || COURSE_PACKS_BASE_URL).replace(/\/+$/, '');
  const cleanFile = bundleFile.replace(/^\/+/, '');
  return `${base}/${cleanFile}`;
}

export async function fetchCourseCatalog(): Promise<{
  catalog: CourseCatalog;
  fromCache: boolean;
}> {
  const desktopCourses = typeof window !== 'undefined' ? window.desktopAPI?.courses : undefined;
  if (desktopCourses) {
    return desktopCourses.fetchCatalog();
  }

  try {
    const res = await fetch(`${CATALOG_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching course catalog`);
    }
    const catalog = (await res.json()) as CourseCatalog;
    if (!catalog || !Array.isArray(catalog.courses)) {
      throw new Error('Invalid course catalog payload.');
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(catalog));
      } catch {
        // ignore quota errors
      }
    }
    return { catalog, fromCache: false };
  } catch (err) {
    if (typeof localStorage !== 'undefined') {
      try {
        const cachedRaw = localStorage.getItem(CATALOG_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as CourseCatalog;
          if (cached && Array.isArray(cached.courses)) {
            return { catalog: cached, fromCache: true };
          }
        }
      } catch {
        // ignore cache error
      }
    }
    throw err instanceof Error ? err : new Error('Failed to load GitHub course catalog.');
  }
}

export async function listInstalledCourses(): Promise<InstalledCourseRecord[]> {
  const desktopCourses = typeof window !== 'undefined' ? window.desktopAPI?.courses : undefined;
  if (desktopCourses) {
    return desktopCourses.listInstalled();
  }
  const all = await idbGetAll();
  return all.map((entry) => ({
    manifest: entry.manifest,
    installedAt: entry.installedAt,
    sha256: entry.sha256,
  }));
}

export async function loadInstalledCourseBundle(
  courseId: string,
): Promise<{ manifest: CoursePackManifest; code: string } | null> {
  const desktopCourses = typeof window !== 'undefined' ? window.desktopAPI?.courses : undefined;
  if (desktopCourses) {
    return desktopCourses.readBundle(courseId);
  }
  const entry = await idbGet(courseId);
  return entry ? { manifest: entry.manifest, code: entry.code } : null;
}

export async function installCourseFromCatalog(
  manifest: CoursePackManifest,
  catalogBaseUrl?: string,
): Promise<{ manifest: CoursePackManifest; code: string }> {
  const desktopCourses = typeof window !== 'undefined' ? window.desktopAPI?.courses : undefined;
  if (desktopCourses) {
    return desktopCourses.install(manifest, catalogBaseUrl);
  }

  const bundleUrl = resolveBundleUrl(catalogBaseUrl, manifest.bundleFile);
  if (!bundleUrl.startsWith(`${COURSE_PACKS_BASE_URL}/`)) {
    throw new Error(`Untrusted course pack URL: ${bundleUrl}`);
  }

  const res = await fetch(`${bundleUrl}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${manifest.code}`);
  }
  const code = await res.text();
  if (!code || code.length < 32) {
    throw new Error(`Downloaded course pack for ${manifest.code} was empty.`);
  }

  const actualHash = await sha256HexUtf8(code);
  if (manifest.sha256 && actualHash && actualHash.toLowerCase() !== manifest.sha256.toLowerCase()) {
    throw new Error(`Integrity check failed for ${manifest.code} (SHA-256 mismatch).`);
  }

  await idbPut({
    id: manifest.id,
    manifest,
    code,
    installedAt: Date.now(),
    sha256: actualHash || manifest.sha256,
  });

  return { manifest, code };
}

export async function uninstallCoursePack(courseId: string): Promise<void> {
  const desktopCourses = typeof window !== 'undefined' ? window.desktopAPI?.courses : undefined;
  if (desktopCourses) {
    await desktopCourses.uninstall(courseId);
    return;
  }
  await idbDelete(courseId);
}
