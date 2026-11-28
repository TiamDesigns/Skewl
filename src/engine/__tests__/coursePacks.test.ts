import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  clearCourseManuallyUninstalled,
  detectCoursesToAutoInstall,
  hasMeaningfulModuleProgress,
  hasSavedCourseProgress,
  loadCourseProgressFromStorage,
  loadManuallyUninstalledCourseIds,
  markCourseManuallyUninstalled,
  saveCourseProgressToStorage,
  type StorageLike,
} from '../../courses/progressDetector';
import type { CoursePackManifest } from '../../courses/coursePackTypes';
import { INITIAL_PROGRESS } from '../curriculum';
import { INITIAL_CEG_PROGRESS } from '../ceg3136/curriculum';
import { STUDY_PLANNER_STORAGE_KEY } from '../studyPlanner';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const ELG_MANIFEST: CoursePackManifest = {
  id: 'elg-2138',
  code: 'ELG 2138',
  title: 'Circuit Theory I',
  subtitle: 'Dorf & Svoboda',
  description: 'Circuits',
  accentHex: '#e05a47',
  version: '1.6.0',
  bundleFile: 'packs/elg-2138.js',
  sha256: '',
  sizeBytes: 1000,
  storageProgressKey: 'skewl_elg2138_progress_v3',
  examHistoryKey: 'skewl_exam_history_v1',
  scratchpadMode: 'circuit',
  calculatorDefaultTab: 'scientific',
  examSubtitle: 'Midterm & Final',
  compendiumTitle: 'Formula Compendium',
  compendiumSubtitle: 'Mod 1–8',
  openButtonLabel: 'Open',
  moduleCount: 8,
};

const CEG_MANIFEST: CoursePackManifest = {
  id: 'ceg-3136',
  code: 'CEG 3136',
  title: 'Computer Architecture II',
  subtitle: 'Yifeng Zhu',
  description: 'ARM Cortex-M',
  accentHex: '#2563eb',
  version: '1.6.0',
  bundleFile: 'packs/ceg-3136.js',
  sha256: '',
  sizeBytes: 1000,
  storageProgressKey: 'skewl_ceg3136_progress_v1',
  examHistoryKey: 'skewl_ceg3136_exam_history_v1',
  scratchpadMode: 'code-trace',
  calculatorDefaultTab: 'programmer',
  examSubtitle: 'Midterm & Final',
  compendiumTitle: 'Architecture Compendium',
  compendiumSubtitle: 'Mod 1–8',
  openButtonLabel: 'Open',
  moduleCount: 8,
};

describe('Course Pack Progress Auto-Detection & Storage', () => {
  it('ignores empty storage and all-zero 1.5.x default progress objects', () => {
    const store = createMemoryStorage();
    expect(hasSavedCourseProgress(ELG_MANIFEST, store)).toBe(false);
    expect(hasSavedCourseProgress(CEG_MANIFEST, store)).toBe(false);

    store.setItem(ELG_MANIFEST.storageProgressKey, JSON.stringify(INITIAL_PROGRESS));
    store.setItem(CEG_MANIFEST.storageProgressKey, JSON.stringify(INITIAL_CEG_PROGRESS));

    expect(hasSavedCourseProgress(ELG_MANIFEST, store)).toBe(false);
    expect(hasSavedCourseProgress(CEG_MANIFEST, store)).toBe(false);
  });

  it('detects meaningful module attempts, streaks, seals, lost lives, exam history, and planner links', () => {
    expect(hasMeaningfulModuleProgress(INITIAL_PROGRESS.mod1)).toBe(false);
    expect(hasMeaningfulModuleProgress({ ...INITIAL_PROGRESS.mod1, attemptsCount: 1 })).toBe(true);
    expect(hasMeaningfulModuleProgress({ ...INITIAL_PROGRESS.mod1, badgeEarned: true })).toBe(true);
    expect(
      hasMeaningfulModuleProgress({ ...INITIAL_PROGRESS.mod1, subStreaks: { psc: 2 } }),
    ).toBe(true);
    expect(
      hasMeaningfulModuleProgress({ ...INITIAL_PROGRESS.mod1, subLives: { psc: 2 } }),
    ).toBe(true);

    // 1. Saved ELG progress triggers detection for ELG only
    const store1 = createMemoryStorage();
    const prog1 = structuredClone(INITIAL_PROGRESS);
    prog1.mod2.subStreaks = { circuits: 3 };
    prog1.mod2.attemptsCount = 3;
    store1.setItem(ELG_MANIFEST.storageProgressKey, JSON.stringify(prog1));
    store1.setItem(CEG_MANIFEST.storageProgressKey, JSON.stringify(INITIAL_CEG_PROGRESS));

    expect(hasSavedCourseProgress(ELG_MANIFEST, store1)).toBe(true);
    expect(hasSavedCourseProgress(CEG_MANIFEST, store1)).toBe(false);

    // 2. Exam history triggers detection
    const store2 = createMemoryStorage();
    store2.setItem(CEG_MANIFEST.examHistoryKey!, JSON.stringify([{ id: 'ex1', percent: 85 }]));
    expect(hasSavedCourseProgress(CEG_MANIFEST, store2)).toBe(true);

    // 3. Study planner goal or exam triggers detection
    const store3 = createMemoryStorage();
    store3.setItem(
      STUDY_PLANNER_STORAGE_KEY,
      JSON.stringify({ goals: [{ courseId: 'ceg-3136', title: 'Review Lab' }], exams: [] }),
    );
    expect(hasSavedCourseProgress(CEG_MANIFEST, store3)).toBe(true);
    expect(hasSavedCourseProgress(ELG_MANIFEST, store3)).toBe(false);
  });

  it('respects installed courses and manual uninstall flags in detectCoursesToAutoInstall', () => {
    const store = createMemoryStorage();
    const elgProg = structuredClone(INITIAL_PROGRESS);
    elgProg.mod1.streak = 2;
    const cegProg = structuredClone(INITIAL_CEG_PROGRESS);
    cegProg.arch1.attemptsCount = 1;

    store.setItem(ELG_MANIFEST.storageProgressKey, JSON.stringify(elgProg));
    store.setItem(CEG_MANIFEST.storageProgressKey, JSON.stringify(cegProg));

    // Neither installed -> detects both
    expect(detectCoursesToAutoInstall([ELG_MANIFEST, CEG_MANIFEST], [], [], store).map((c) => c.id)).toEqual([
      'elg-2138',
      'ceg-3136',
    ]);

    // ELG already installed -> detects CEG only
    expect(
      detectCoursesToAutoInstall([ELG_MANIFEST, CEG_MANIFEST], ['elg-2138'], [], store).map((c) => c.id),
    ).toEqual(['ceg-3136']);

    // Manual uninstall prevents automatic re-install
    markCourseManuallyUninstalled('ceg-3136', store);
    expect(loadManuallyUninstalledCourseIds(store)).toEqual(['ceg-3136']);
    expect(
      detectCoursesToAutoInstall(
        [ELG_MANIFEST, CEG_MANIFEST],
        ['elg-2138'],
        loadManuallyUninstalledCourseIds(store),
        store,
      ),
    ).toEqual([]);

    // Reinstalling clears the manual-uninstall flag
    clearCourseManuallyUninstalled('ceg-3136', store);
    expect(loadManuallyUninstalledCourseIds(store)).toEqual([]);

    // Round-trip save & load preserves module entries
    saveCourseProgressToStorage(ELG_MANIFEST, elgProg, store);
    const loaded = loadCourseProgressFromStorage(
      ELG_MANIFEST,
      () => structuredClone(INITIAL_PROGRESS),
      store,
    );
    expect(loaded.mod1.streak).toBe(2);
  });

  it('has valid pack entries for elg-2138 and ceg-3136', async () => {
    const entryDir = path.resolve(__dirname, '../../courses/packs');
    expect(fs.existsSync(path.join(entryDir, 'elg-2138/entry.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(entryDir, 'ceg-3136/entry.tsx'))).toBe(true);
  });
});
