import { MAX_SECTION_LIVES } from '../engine/progression';
import { STUDY_PLANNER_STORAGE_KEY } from '../engine/studyPlanner';
import type { ModuleProgress } from '../engine/types';
import type { CoursePackManifest } from './coursePackTypes';

export const UNINSTALLED_COURSES_KEY = 'skewl_uninstalled_courses_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

export function hasMeaningfulModuleProgress(mod: unknown): boolean {
  if (!mod || typeof mod !== 'object') return false;
  const record = mod as Record<string, unknown>;

  if (typeof record.attemptsCount === 'number' && record.attemptsCount > 0) return true;
  if (typeof record.solvedCount === 'number' && record.solvedCount > 0) return true;
  if (typeof record.streak === 'number' && record.streak > 0) return true;
  if (typeof record.bestStreak === 'number' && record.bestStreak > 0) return true;
  if (record.badgeEarned === true) return true;

  if (record.subStreaks && typeof record.subStreaks === 'object') {
    for (const val of Object.values(record.subStreaks as Record<string, unknown>)) {
      if (typeof val === 'number' && val > 0) return true;
    }
  }

  if (record.subBestStreaks && typeof record.subBestStreaks === 'object') {
    for (const val of Object.values(record.subBestStreaks as Record<string, unknown>)) {
      if (typeof val === 'number' && val > 0) return true;
    }
  }

  if (record.subCompleted && typeof record.subCompleted === 'object') {
    for (const val of Object.values(record.subCompleted as Record<string, unknown>)) {
      if (val === true) return true;
    }
  }

  if (record.subLives && typeof record.subLives === 'object') {
    for (const val of Object.values(record.subLives as Record<string, unknown>)) {
      if (typeof val === 'number' && val < MAX_SECTION_LIVES) return true;
    }
  }

  return false;
}

export function hasSavedCourseProgress(
  manifest: Pick<CoursePackManifest, 'id' | 'storageProgressKey' | 'examHistoryKey'>,
  storage?: StorageLike | null,
): boolean {
  const store = getStorage(storage);
  if (!store) return false;

  if (manifest.storageProgressKey) {
    try {
      const raw = store.getItem(manifest.storageProgressKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          if (Object.values(parsed as Record<string, unknown>).some(hasMeaningfulModuleProgress)) {
            return true;
          }
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  if (manifest.examHistoryKey) {
    try {
      const raw = store.getItem(manifest.examHistoryKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return true;
        }
      }
    } catch {
      // ignore
    }
  }

  try {
    const plannerRaw = store.getItem(STUDY_PLANNER_STORAGE_KEY);
    if (plannerRaw) {
      const planner = JSON.parse(plannerRaw) as {
        goals?: Array<{ courseId?: string }>;
        exams?: Array<{ courseId?: string }>;
        planSessions?: Array<{ courseId?: string }>;
      };
      if (
        planner?.goals?.some((g) => g?.courseId === manifest.id) ||
        planner?.exams?.some((ex) => ex?.courseId === manifest.id) ||
        planner?.planSessions?.some((s) => s?.courseId === manifest.id)
      ) {
        return true;
      }
    }
  } catch {
    // ignore
  }

  return false;
}

export function loadManuallyUninstalledCourseIds(storage?: StorageLike | null): string[] {
  const store = getStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(UNINSTALLED_COURSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markCourseManuallyUninstalled(courseId: string, storage?: StorageLike | null): string[] {
  const store = getStorage(storage);
  const current = loadManuallyUninstalledCourseIds(store);
  const next = current.includes(courseId) ? current : [...current, courseId];
  if (store) {
    try {
      store.setItem(UNINSTALLED_COURSES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function clearCourseManuallyUninstalled(courseId: string, storage?: StorageLike | null): string[] {
  const store = getStorage(storage);
    const current = loadManuallyUninstalledCourseIds(store);
  const next = current.filter((id) => id !== courseId);
  if (store && next.length !== current.length) {
    try {
      store.setItem(UNINSTALLED_COURSES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function detectCoursesToAutoInstall(
  catalogCourses: CoursePackManifest[],
  installedIds: Iterable<string>,
  manuallyUninstalledIds: Iterable<string>,
  storage?: StorageLike | null,
): CoursePackManifest[] {
  const installedSet = new Set(installedIds);
  const blockedSet = new Set(manuallyUninstalledIds);

  return catalogCourses.filter(
    (manifest) =>
      !installedSet.has(manifest.id) &&
      !blockedSet.has(manifest.id) &&
      hasSavedCourseProgress(manifest, storage),
  );
}

export function loadCourseProgressFromStorage(
  manifest: Pick<CoursePackManifest, 'storageProgressKey'>,
  createInitialProgress: () => Record<string, ModuleProgress>,
  storage?: StorageLike | null,
): Record<string, ModuleProgress> {
  const initial = createInitialProgress();
  const store = getStorage(storage);
  if (!store || !manifest.storageProgressKey) return initial;

  try {
    const raw = store.getItem(manifest.storageProgressKey);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Record<string, ModuleProgress>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return initial;
    const merged: Record<string, ModuleProgress> = { ...initial };
    for (const [key, val] of Object.entries(parsed)) {
      if (val && typeof val === 'object') {
        merged[key] = {
          ...(initial[key] ?? {
            solvedCount: 0,
            attemptsCount: 0,
            streak: 0,
            bestStreak: 0,
            badgeEarned: false,
            subStreaks: {},
            subBestStreaks: {},
            subLives: {},
          }),
          ...val,
        };
      }
    }
    return merged;
  } catch {
    return initial;
  }
}

export function saveCourseProgressToStorage(
  manifest: Pick<CoursePackManifest, 'storageProgressKey'>,
  progress: Record<string, ModuleProgress>,
  storage?: StorageLike | null,
): void {
  const store = getStorage(storage);
  if (!store || !manifest.storageProgressKey) return;
  try {
    store.setItem(manifest.storageProgressKey, JSON.stringify(progress));
  } catch {
    // ignore
  }
}
