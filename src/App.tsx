import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Calculator, Download, Home, Notebook, PanelLeft, PenTool, RefreshCw, RotateCw } from 'lucide-react';
import type { CourseCatalog, CourseModuleMeta, CoursePackManifest, CoursePackPlugin } from './courses/coursePackTypes';
import { evaluateCoursePack, unloadCoursePackStyles } from './courses/coursePackLoader';
import {
  fetchCourseCatalog,
  installCourseFromCatalog,
  listInstalledCourses,
  loadInstalledCourseBundle,
  uninstallCoursePack,
} from './courses/courseStorage';
import {
  clearCourseManuallyUninstalled,
  detectCoursesToAutoInstall,
  hasSavedCourseProgress,
  loadCourseProgressFromStorage,
  loadManuallyUninstalledCourseIds,
  markCourseManuallyUninstalled,
  saveCourseProgressToStorage,
} from './courses/progressDetector';
import type { CourseDefinition } from './courses/registry';
import {
  getDifficultyTier,
  getModuleSubjectCompletion,
  getSubjectLives,
  getSubjectStreak,
  MAX_SECTION_LIVES,
} from './engine/progression';
import {
  deleteScratchpadFromLibrary,
  duplicateScratchpadInLibrary,
  emptyScratchpadTrash,
  loadScratchpadLibrary,
  loadScratchpadPrefs,
  loadTrashedScratchpads,
  permanentlyDeleteTrashedScratchpad,
  renameScratchpadInLibrary,
  restoreScratchpadFromTrash,
  saveScratchpadPrefs,
  saveScratchpadToLibrary,
  updateScratchpadMetaInLibrary,
  type SavedScratchpad,
  type ScratchPadDock,
  type ScratchpadPreferences,
  type TrashedScratchpad,
} from './engine/scratchpadStore';
import {
  loadStudyPlannerState,
  saveStudyPlannerState,
  type StudyPlannerState,
} from './engine/studyPlanner';
import { syncPlannerReminders } from './engine/reminderService';
import {
  checkGithubReleaseUpdate,
  detectClientPlatform,
  GITHUB_RELEASES_LATEST_URL,
} from './engine/updateChecker';
import { APP_THEMES, getThemeMeta, type ThemeId } from './engine/themes';
import type { ModuleProgress } from './engine/types';
import { ActiveCircuitProvider, useActiveCircuit } from './components/schematic/ActiveCircuitContext';
import { ActiveCodeProvider, useActiveCode } from './components/ceg3136/ActiveCodeContext';
import { Sidebar } from './components/layout/Sidebar';
import { FormulaDrawer } from './components/layout/FormulaDrawer';
import { SettingsModal, type SettingsTab } from './components/layout/SettingsModal';
import { TabletSyncModal, type BeforeInstallPromptEvent } from './components/layout/TabletSyncModal';
import { UpdatePromptModal } from './components/layout/UpdatePromptModal';
import { MasterNotebookView } from './components/common/MasterNotebookView';
import { ScratchPad } from './components/common/ScratchPad';
import { EngineeringCalculator } from './components/common/EngineeringCalculator';
import { StreakTierBanner } from './components/common/StreakTierBanner';
import {
  OutOfLivesModal,
  SectionCompleteModal,
  type SectionModalNextRef,
} from './components/common/SectionModals';
import { CourseHub } from './components/courses/CourseHub';
import { CustomCourseView } from './components/courses/CustomCourseView';

const STORAGE_THEME_KEY = 'skewl_theme_v2';
const STORAGE_COURSES_KEY = 'skewl_custom_courses_v1';
const STORAGE_SIDEBAR_KEY = 'skewl_sidebar_open_v1';

function emptyModuleProgress(): ModuleProgress {
  return {
    solvedCount: 0,
    attemptsCount: 0,
    streak: 0,
    bestStreak: 0,
    badgeEarned: false,
    subStreaks: {},
    subBestStreaks: {},
    subLives: {},
  };
}

function getNextSectionInPack(
  pack: CoursePackPlugin,
  modId: string,
  subjectId: string,
): SectionModalNextRef | null {
  const ordered: Array<{ mod: CourseModuleMeta; subj: CourseModuleMeta['subjects'][number] }> = [];
  for (const mod of pack.modules) {
    for (const subj of mod.subjects) {
      ordered.push({ mod, subj });
    }
  }
  const idx = ordered.findIndex((entry) => entry.mod.id === modId && entry.subj.id === subjectId);
  if (idx < 0 || idx + 1 >= ordered.length) return null;
  const next = ordered[idx + 1];
  return {
    moduleId: next.mod.id,
    moduleMeta: {
      number: next.mod.number,
      shortTitle: next.mod.shortTitle,
    },
    subject: next.subj,
  };
}

function AppContent() {
  const { activeNetlist } = useActiveCircuit();
  const { activeCode } = useActiveCode();
  const [activeCourseId, setActiveCourseId] = useState<string | 'hub'>('hub');
  const [activeView, setActiveView] = useState<'hub' | 'course' | 'notebook' | 'scratchpad'>('hub');
  const [notebookInitialFolder, setNotebookInitialFolder] = useState<string>('all');
  const [returnCourseId, setReturnCourseId] = useState<string | null>(null);

  const [installedPacks, setInstalledPacks] = useState<Record<string, CoursePackPlugin>>({});
  const [courseProgressMap, setCourseProgressMap] = useState<
    Record<string, Record<string, ModuleProgress>>
  >({});
  const [activeModuleByCourse, setActiveModuleByCourse] = useState<Record<string, string>>({});
  const [activeSubjectByCourseModule, setActiveSubjectByCourseModule] = useState<
    Record<string, Record<string, string>>
  >({});

  const [catalog, setCatalog] = useState<CourseCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogFromCache, setCatalogFromCache] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [installingIds, setInstallingIds] = useState<Record<string, boolean>>({});
  const [installErrors, setInstallErrors] = useState<Record<string, string>>({});
  const [autoRestoreBanner, setAutoRestoreBanner] = useState<{
    restoring: string[];
    restored: string[];
    failed: string[];
  } | null>(null);

  const [studyViewMode, setStudyViewMode] = useState<'lesson' | 'practice'>('practice');
  const [examZoneOpen, setExamZoneOpen] = useState(false);

  const [drillTrigger, setDrillTrigger] = useState(0);
  const [formulasOpen, setFormulasOpen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [scratchPadOpen, setScratchPadOpen] = useState(false);
  const [scratchPadDock, setScratchPadDock] = useState<ScratchPadDock>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 900 ? 'right' : 'bottom',
  );
  const [scratchPadSizePct, setScratchPadSizePct] = useState(44);
  const [scratchpadPrefs, setScratchpadPrefs] = useState<ScratchpadPreferences>(() =>
    loadScratchpadPrefs(),
  );
  const [scratchpadLibrary, setScratchpadLibrary] = useState<SavedScratchpad[]>(() =>
    loadScratchpadLibrary(),
  );
  const [trashedScratchpads, setTrashedScratchpads] = useState<TrashedScratchpad[]>(() =>
    loadTrashedScratchpads(),
  );
  const [loadedScratchpad, setLoadedScratchpad] = useState<SavedScratchpad | null>(null);

  const refreshScratchpadCollections = () => {
    setScratchpadLibrary(loadScratchpadLibrary());
    setTrashedScratchpads(loadTrashedScratchpads());
  };

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('appearance');
  const [tabletSyncOpen, setTabletSyncOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(() => {
    if (typeof window !== 'undefined' && window.desktopAPI?.isDesktop) {
      return null;
    }
    const ver = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
    return {
      status: 'idle',
      currentVersion: ver,
      availableVersion: null,
      releaseNotes: null,
      releaseUrl: GITHUB_RELEASES_LATEST_URL,
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      error: null,
      isPortable: false,
      lastCheckedAt: null,
      silent: false,
      platform: detectClientPlatform(),
      canAutoInstall: false,
      downloadUrl: null,
      assetName: null,
      source: 'github-api',
    };
  });
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const dismissedUpdateVersionRef = useRef<string | null>(null);
  const updateStateRef = useRef<DesktopUpdateState | null>(null);
  updateStateRef.current = updateState;
  const webUpdateRetryTimerRef = useRef<number | null>(null);
  const webRetryCountRef = useRef(0);
  const lastWebCheckAtRef = useRef<number>(0);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SIDEBAR_KEY);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [justLostLifeMod, setJustLostLifeMod] = useState<string | null>(null);
  const [justResetMod, setJustResetMod] = useState<string | null>(null);
  const [justBadgeMod, setJustBadgeMod] = useState<string | null>(null);

  const [sectionCompleteModal, setSectionCompleteModal] = useState<{
    courseId: string;
    courseCode: string;
    modId: string;
    subjectId: string;
    sectionTitle: string;
    moduleNumber: number;
    badgeEarned: boolean;
    badgeName: string;
    nextSection: SectionModalNextRef | null;
  } | null>(null);

  const [outOfLivesModal, setOutOfLivesModal] = useState<{
    courseId: string;
    modId: string;
    subjectId: string;
    sectionTitle: string;
  } | null>(null);

  const [themeId, setThemeId] = useState<ThemeId>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved && APP_THEMES.some((t) => t.id === saved)) {
      return saved as ThemeId;
    }
    return 'bathhouse-ducks';
  });

  const [customCourses, setCustomCourses] = useState<CourseDefinition[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_COURSES_KEY);
      if (saved) return JSON.parse(saved) as CourseDefinition[];
    } catch {
      // ignore parse errors
    }
    return [];
  });

  const installedCourseDefs = useMemo<CourseDefinition[]>(
    () =>
      Object.values(installedPacks).map((pack) => ({
        id: pack.id,
        code: pack.manifest.code,
        title: pack.manifest.title,
        subtitle: pack.manifest.subtitle,
        description: pack.manifest.description,
        accentHex: pack.manifest.accentHex,
        engine: 'course-pack',
        modules: pack.modules,
        useEngText: Boolean(pack.manifest.useEngTextInBanner),
        packVersion: pack.manifest.version,
        openButtonLabel: pack.manifest.openButtonLabel,
      })),
    [installedPacks],
  );

  const allCourses = useMemo(
    () => [...installedCourseDefs, ...customCourses],
    [installedCourseDefs, customCourses],
  );
  const activeCourse = allCourses.find((c) => c.id === activeCourseId) ?? null;
  const activePack = activeCourseId !== 'hub' ? installedPacks[activeCourseId] ?? null : null;
  const activeThemeMeta = getThemeMeta(themeId);

  const savedProgressCourseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of catalog?.courses ?? []) {
      if (!installedPacks[item.id] && hasSavedCourseProgress(item)) {
        ids.add(item.id);
      }
    }
    return ids;
  }, [catalog, installedPacks]);

  useEffect(() => {
    const meta = getThemeMeta(themeId);
    const root = document.documentElement;
    root.setAttribute('data-theme', meta.id);
    if (meta.mode === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(STORAGE_THEME_KEY, meta.id);
  }, [themeId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_COURSES_KEY, JSON.stringify(customCourses));
  }, [customCourses]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SIDEBAR_KEY, String(sidebarOpen));
  }, [sidebarOpen]);

  useEffect(() => {
    const syncFn = window.desktopAPI?.syncCourseMenu;
    if (!syncFn) return;
    const menuCourses = Object.values(installedPacks).map((pack) => ({
      id: pack.id,
      code: pack.manifest.code,
      title: pack.manifest.title,
      modules: pack.modules.map((m) => ({
        id: m.id,
        number: m.number,
        shortTitle: m.shortTitle,
      })),
    }));
    void syncFn(menuCourses).catch(() => {});
  }, [installedPacks]);

  const installCoursePackInternal = useCallback(
    async (
      manifest: CoursePackManifest,
      baseUrl?: string,
      opts?: { clearManualUninstall?: boolean },
    ): Promise<CoursePackPlugin> => {
      if (opts?.clearManualUninstall !== false) {
        clearCourseManuallyUninstalled(manifest.id);
      }
      setInstallingIds((prev) => ({ ...prev, [manifest.id]: true }));
      setInstallErrors((prev) => {
        if (!(manifest.id in prev)) return prev;
        const next = { ...prev };
        delete next[manifest.id];
        return next;
      });

      try {
        const installed = await installCourseFromCatalog(manifest, baseUrl);
        const plugin = evaluateCoursePack(installed.manifest, installed.code);
        const loadedProg = loadCourseProgressFromStorage(
          plugin.manifest,
          plugin.createInitialProgress,
        );

        setInstalledPacks((prev) => ({ ...prev, [plugin.id]: plugin }));
        setCourseProgressMap((prev) => ({ ...prev, [plugin.id]: loadedProg }));
        return plugin;
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Failed to install ${manifest.code}`;
        setInstallErrors((prev) => ({ ...prev, [manifest.id]: msg }));
        throw err;
      } finally {
        setInstallingIds((prev) => ({ ...prev, [manifest.id]: false }));
      }
    },
    [],
  );

  const runAutoRestoreForCatalog = useCallback(
    async (
      catalogData: CourseCatalog,
      currentInstalledPacks: Record<string, CoursePackPlugin>,
    ) => {
      const manuallyUninstalled = loadManuallyUninstalledCourseIds();
      const missingWithProgress = detectCoursesToAutoInstall(
        catalogData.courses,
        Object.keys(currentInstalledPacks),
        manuallyUninstalled,
      );
      if (missingWithProgress.length === 0) return;

      setAutoRestoreBanner({
        restoring: missingWithProgress.map((c) => c.code),
        restored: [],
        failed: [],
      });

      const restored: string[] = [];
      const failed: string[] = [];

      for (const manifest of missingWithProgress) {
        try {
          await installCoursePackInternal(manifest, catalogData.baseUrl, {
            clearManualUninstall: false,
          });
          restored.push(manifest.code);
        } catch {
          failed.push(manifest.code);
        }
      }

      setAutoRestoreBanner({
        restoring: [],
        restored,
        failed,
      });
    },
    [installCoursePackInternal],
  );

  const loadCatalogAndMaybeRestore = useCallback(
    async (currentPacksSnapshot?: Record<string, CoursePackPlugin>) => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const { catalog: nextCatalog, fromCache } = await fetchCourseCatalog();
        setCatalog(nextCatalog);
        setCatalogFromCache(fromCache);
        await runAutoRestoreForCatalog(nextCatalog, currentPacksSnapshot ?? installedPacks);
      } catch (err) {
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to reach GitHub Course Catalog.',
        );
      } finally {
        setCatalogLoading(false);
      }
    },
    [installedPacks, runAutoRestoreForCatalog],
  );

  const installedPacksRef = useRef(installedPacks);
  installedPacksRef.current = installedPacks;

  useEffect(() => {
    let active = true;

    async function bootstrapCourses() {
      const loadedPacks: Record<string, CoursePackPlugin> = {};
      const loadedProgress: Record<string, Record<string, ModuleProgress>> = {};

      try {
        const records = await listInstalledCourses();
        for (const rec of records) {
          try {
            const bundle = await loadInstalledCourseBundle(rec.manifest.id);
            if (!bundle) continue;
            const plugin = evaluateCoursePack(bundle.manifest, bundle.code);
            loadedPacks[plugin.id] = plugin;
            loadedProgress[plugin.id] = loadCourseProgressFromStorage(
              plugin.manifest,
              plugin.createInitialProgress,
            );
          } catch (err) {
            console.error(`Failed to load installed course ${rec.manifest?.id}:`, err);
          }
        }
      } catch (err) {
        console.error('Failed to list installed courses:', err);
      }

      if (!active) return;
      setInstalledPacks(loadedPacks);
      setCourseProgressMap(loadedProgress);

      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const { catalog: fetchedCatalog, fromCache } = await fetchCourseCatalog();
        if (!active) return;
        setCatalog(fetchedCatalog);
        setCatalogFromCache(fromCache);
        await runAutoRestoreForCatalog(fetchedCatalog, loadedPacks);
      } catch (err) {
        if (!active) return;
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to reach GitHub Course Catalog.',
        );
      } finally {
        if (active) setCatalogLoading(false);
      }
    }

    void bootstrapCourses();
    return () => {
      active = false;
    };
    // Run once on initial startup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUninstallCourse = async (courseId: string) => {
    markCourseManuallyUninstalled(courseId);
    try {
      await uninstallCoursePack(courseId);
    } catch (err) {
      console.error(`Failed to uninstall course ${courseId}:`, err);
    }
    unloadCoursePackStyles(courseId);
    setInstalledPacks((prev) => {
      if (!(courseId in prev)) return prev;
      const next = { ...prev };
      delete next[courseId];
      return next;
    });
    if (activeCourseId === courseId) {
      setActiveCourseId('hub');
      setActiveView('hub');
      setExamZoneOpen(false);
    }
  };

  const [plannerState, setPlannerState] = useState<StudyPlannerState>(() =>
    loadStudyPlannerState(),
  );

  const handleUpdatePlannerState = (next: StudyPlannerState) => {
    setPlannerState(next);
    saveStudyPlannerState(next);
    void syncPlannerReminders(next);
  };

  useEffect(() => {
    void syncPlannerReminders(plannerState);
    // Sync scheduled reminders on mount; subsequent updates call syncPlannerReminders via handleUpdatePlannerState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollPosByKeyRef = useRef<Record<string, number>>({});
  const visitedScrollKeysRef = useRef<Set<string>>(new Set());
  const activeScrollKeyRef = useRef<string>('');

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const runWebUpdateCheck = useCallback(
    async ({ silent, auto = false }: { silent: boolean; auto?: boolean }) => {
      if (typeof window !== 'undefined' && window.desktopAPI?.isDesktop) return;
      const cur = updateStateRef.current;
      if (cur?.status === 'checking') return;

      const minGapMs = 15 * 60 * 1000;
      if (
        auto &&
        cur?.status !== 'error' &&
        lastWebCheckAtRef.current > 0 &&
        Date.now() - lastWebCheckAtRef.current < minGapMs
      ) {
        return;
      }

      if (!silent) {
        webRetryCountRef.current = 0;
        if (webUpdateRetryTimerRef.current !== null) {
          window.clearTimeout(webUpdateRetryTimerRef.current);
          webUpdateRetryTimerRef.current = null;
        }
      }

      const ver = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
      const plat = detectClientPlatform();
      setUpdateState((prev) => ({
        status: 'checking',
        currentVersion: ver,
        availableVersion: prev?.availableVersion ?? null,
        releaseNotes: prev?.releaseNotes ?? null,
        releaseUrl: prev?.releaseUrl ?? GITHUB_RELEASES_LATEST_URL,
        percent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        error: null,
        isPortable: false,
        lastCheckedAt: prev?.lastCheckedAt ?? null,
        silent,
        platform: plat,
        canAutoInstall: false,
        downloadUrl: prev?.downloadUrl ?? null,
        assetName: prev?.assetName ?? null,
        source: 'github-api',
      }));

      const next = await checkGithubReleaseUpdate(ver, plat, { silent });
      setUpdateState(next);

      if (next.status === 'available' || next.status === 'not-available') {
        lastWebCheckAtRef.current = next.lastCheckedAt ?? Date.now();
        webRetryCountRef.current = 0;
        if (webUpdateRetryTimerRef.current !== null) {
          window.clearTimeout(webUpdateRetryTimerRef.current);
          webUpdateRetryTimerRef.current = null;
        }
        if (
          next.status === 'available' &&
          (!silent || next.availableVersion !== dismissedUpdateVersionRef.current)
        ) {
          setUpdateModalOpen(true);
        }
      } else if (next.status === 'error' && silent && webRetryCountRef.current < 2) {
        const delayMs = webRetryCountRef.current === 0 ? 30000 : 120000;
        webRetryCountRef.current += 1;
        if (webUpdateRetryTimerRef.current !== null) {
          window.clearTimeout(webUpdateRetryTimerRef.current);
        }
        webUpdateRetryTimerRef.current = window.setTimeout(() => {
          webUpdateRetryTimerRef.current = null;
          void runWebUpdateCheck({ silent: true, auto: false });
        }, delayMs);
      }
    },
    [],
  );

  const handleCheckForUpdates = useCallback(() => {
    setUpdateModalOpen(true);
    if (window.desktopAPI?.checkForUpdates) {
      void window.desktopAPI.checkForUpdates();
    } else {
      void runWebUpdateCheck({ silent: false });
    }
  }, [runWebUpdateCheck]);

  const handleDownloadUpdate = useCallback(() => {
    if (window.desktopAPI?.downloadUpdate) {
      void window.desktopAPI.downloadUpdate();
      return;
    }
    const targetUrl =
      updateStateRef.current?.downloadUrl ||
      updateStateRef.current?.releaseUrl ||
      GITHUB_RELEASES_LATEST_URL;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }, []);

  const handleOpenReleasePage = useCallback(() => {
    if (window.desktopAPI?.openReleasePage) {
      void window.desktopAPI.openReleasePage();
      return;
    }
    const targetUrl = updateStateRef.current?.releaseUrl || GITHUB_RELEASES_LATEST_URL;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }, []);

  useEffect(() => {
    const api = window.desktopAPI;
    if (api?.onUpdateState) {
      let active = true;
      api
        .getUpdateState?.()
        .then((initial) => {
          if (active && initial) setUpdateState(initial);
        })
        .catch(() => {});

      const unsubscribe = api.onUpdateState((next) => {
        if (!active) return;
        setUpdateState(next);
        if (
          next.status === 'available' &&
          (!next.silent || next.availableVersion !== dismissedUpdateVersionRef.current)
        ) {
          setUpdateModalOpen(true);
        } else if (next.status === 'downloaded') {
          setUpdateModalOpen(true);
        } else if (
          !next.silent &&
          (next.status === 'checking' ||
            next.status === 'not-available' ||
            next.status === 'error' ||
            next.status === 'unsupported')
        ) {
          setUpdateModalOpen(true);
        }
      });

      const onOnline = () => {
        void api.notifyOnline?.();
      };
      window.addEventListener('online', onOnline);

      return () => {
        active = false;
        unsubscribe();
        window.removeEventListener('online', onOnline);
      };
    }

    const startupTimer = window.setTimeout(() => {
      void runWebUpdateCheck({ silent: true, auto: false });
    }, 3500);
    const periodicTimer = window.setInterval(() => {
      void runWebUpdateCheck({ silent: true, auto: true });
    }, 2 * 60 * 60 * 1000);

    const onOnline = () => {
      const hasErr = updateStateRef.current?.status === 'error';
      void runWebUpdateCheck({ silent: true, auto: !hasErr });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runWebUpdateCheck({ silent: true, auto: true });
      }
    };

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(periodicTimer);
      if (webUpdateRetryTimerRef.current !== null) {
        window.clearTimeout(webUpdateRetryTimerRef.current);
        webUpdateRetryTimerRef.current = null;
      }
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [runWebUpdateCheck]);

  useEffect(() => {
    if (!window.desktopAPI) return;
    return window.desktopAPI.onMenuAction(({ action, payload }) => {
      switch (action) {
        case 'go-home':
          setActiveCourseId('hub');
          setActiveView('hub');
          setExamZoneOpen(false);
          break;
        case 'open-catalog':
          setActiveCourseId('hub');
          setActiveView('hub');
          setExamZoneOpen(false);
          window.requestAnimationFrame(() => {
            document.getElementById('course-hub-catalog')?.scrollIntoView({ behavior: 'smooth' });
          });
          break;
        case 'open-notebook':
          setScratchpadLibrary(loadScratchpadLibrary());
          setTrashedScratchpads(loadTrashedScratchpads());
          setNotebookInitialFolder('all');
          setActiveView('notebook');
          setExamZoneOpen(false);
          break;
        case 'open-scratchpad':
          setActiveView('scratchpad');
          setExamZoneOpen(false);
          break;
        case 'open-settings':
          setSettingsInitialTab('appearance');
          setSettingsOpen(true);
          break;
        case 'toggle-formulas':
          setFormulasOpen((o) => !o);
          break;
        case 'open-tablet':
          setTabletSyncOpen(true);
          break;
        case 'open-update-modal':
          setUpdateModalOpen(true);
          break;
        case 'toggle-theme':
          setThemeId((cur) => {
            const idx = APP_THEMES.findIndex((t) => t.id === cur);
            return APP_THEMES[(idx + 1) % APP_THEMES.length].id;
          });
          break;
        case 'set-theme':
          if (payload && APP_THEMES.some((t) => t.id === payload)) {
            setThemeId(payload as ThemeId);
          }
          break;
        case 'select-course-module':
          if (payload) {
            try {
              const parsed = JSON.parse(payload) as { courseId?: string; moduleId?: string };
              if (parsed.courseId && installedPacksRef.current[parsed.courseId]) {
                const pack = installedPacksRef.current[parsed.courseId];
                setActiveCourseId(parsed.courseId);
                setActiveView('course');
                setExamZoneOpen(false);
                if (parsed.moduleId && pack.modules.some((m) => m.id === parsed.moduleId)) {
                  setActiveModuleByCourse((prev) => ({
                    ...prev,
                    [parsed.courseId!]: parsed.moduleId!,
                  }));
                }
                setJustLostLifeMod(null);
                setJustResetMod(null);
                setJustBadgeMod(null);
              }
            } catch {
              // ignore malformed menu payload
            }
          }
          break;
      }
    });
  }, []);

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarOpen((o) => !o);
    } else {
      setMobileMenuOpen((o) => !o);
    }
  };

  const handleSelectCourseModule = (courseId: string, modId: string) => {
    setActiveCourseId(courseId);
    setActiveView('course');
    setExamZoneOpen(false);
    setActiveModuleByCourse((prev) => ({ ...prev, [courseId]: modId }));
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
  };

  const handleSelectSubject = (courseId: string, modId: string, subjectId: string) => {
    setActiveView('course');
    setExamZoneOpen(false);
    setActiveSubjectByCourseModule((prev) => ({
      ...prev,
      [courseId]: { ...(prev[courseId] ?? {}), [modId]: subjectId },
    }));
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
  };

  const handleRecordPackAttempt = (
    pack: CoursePackPlugin,
    modId: string,
    subjectId: string,
    correct: boolean,
  ) => {
    const meta = pack.modules.find((m) => m.id === modId);
    const subjMeta = meta?.subjects.find((s) => s.id === subjectId);
    const curPackProgress = courseProgressMap[pack.id] ?? pack.createInitialProgress();
    const cur = curPackProgress[modId] ?? emptyModuleProgress();

    const nextSubStreaks = { ...(cur.subStreaks ?? {}) };
    const nextSubBest = { ...(cur.subBestStreaks ?? {}) };
    const nextSubLives = { ...(cur.subLives ?? {}) };

    if (!correct) {
      const curLives = getSubjectLives(cur, subjectId);
      const nextLives = curLives - 1;

      if (nextLives <= 0) {
        nextSubStreaks[subjectId] = 0;
        nextSubLives[subjectId] = MAX_SECTION_LIVES;
        const nextCourseProg: Record<string, ModuleProgress> = {
          ...curPackProgress,
          [modId]: {
            ...cur,
            attemptsCount: cur.attemptsCount + 1,
            streak: 0,
            subStreaks: nextSubStreaks,
            subBestStreaks: nextSubBest,
            subLives: nextSubLives,
          },
        };
        setCourseProgressMap((prev) => ({ ...prev, [pack.id]: nextCourseProg }));
        saveCourseProgressToStorage(pack.manifest, nextCourseProg);
        setJustLostLifeMod(null);
        setJustResetMod(modId);
        setJustBadgeMod(null);
        setOutOfLivesModal({
          courseId: pack.id,
          modId,
          subjectId,
          sectionTitle: subjMeta?.label ?? subjectId,
        });
        return;
      }

      nextSubLives[subjectId] = nextLives;
      const nextCourseProg: Record<string, ModuleProgress> = {
        ...curPackProgress,
        [modId]: {
          ...cur,
          attemptsCount: cur.attemptsCount + 1,
          subStreaks: nextSubStreaks,
          subBestStreaks: nextSubBest,
          subLives: nextSubLives,
        },
      };
      setCourseProgressMap((prev) => ({ ...prev, [pack.id]: nextCourseProg }));
      saveCourseProgressToStorage(pack.manifest, nextCourseProg);
      setJustLostLifeMod(modId);
      setJustResetMod(null);
      setJustBadgeMod(null);
      return;
    }

    const prevSubStreak = nextSubStreaks[subjectId] ?? 0;
    const nextSubStreak = prevSubStreak + 1;
    nextSubStreaks[subjectId] = nextSubStreak;
    nextSubBest[subjectId] = Math.max(nextSubBest[subjectId] ?? 0, nextSubStreak);

    const targetDrills = meta?.targetDrills ?? 5;
    const justCompletedSection = prevSubStreak < targetDrills && nextSubStreak >= targetDrills;
    if (justCompletedSection) {
      nextSubLives[subjectId] = MAX_SECTION_LIVES;
    }

    const updatedModuleProgress: ModuleProgress = {
      ...cur,
      solvedCount: cur.solvedCount + 1,
      attemptsCount: cur.attemptsCount + 1,
      streak: nextSubStreak,
      bestStreak: Math.max(cur.bestStreak, nextSubStreak),
      subStreaks: nextSubStreaks,
      subBestStreaks: nextSubBest,
      subLives: nextSubLives,
    };

    const completion = meta ? getModuleSubjectCompletion(meta, updatedModuleProgress) : null;
    const maxSubStreak = Math.max(0, ...Object.values(nextSubStreaks));
    const allReadyForSeal = Boolean(completion?.allCompleted) && maxSubStreak >= 6;
    const earnedBadgeNow = !cur.badgeEarned && allReadyForSeal;

    const nextCourseProg: Record<string, ModuleProgress> = {
      ...curPackProgress,
      [modId]: {
        ...updatedModuleProgress,
        badgeEarned: Boolean(cur.badgeEarned) || allReadyForSeal,
      },
    };
    setCourseProgressMap((prev) => ({ ...prev, [pack.id]: nextCourseProg }));
    saveCourseProgressToStorage(pack.manifest, nextCourseProg);

    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(earnedBadgeNow ? modId : null);

    if (justCompletedSection && meta) {
      setSectionCompleteModal({
        courseId: pack.id,
        courseCode: pack.manifest.code,
        modId,
        subjectId,
        sectionTitle: subjMeta?.label ?? subjectId,
        moduleNumber: meta.number,
        badgeEarned: Boolean(cur.badgeEarned) || allReadyForSeal,
        badgeName: meta.badgeName,
        nextSection: getNextSectionInPack(pack, modId, subjectId),
      });
    }
  };

  const activePackProgress = activePack ? courseProgressMap[activePack.id] ?? {} : {};
  const currentModId = activePack
    ? activeModuleByCourse[activePack.id] ?? activePack.modules[0]?.id ?? ''
    : '';
  const activeMeta = activePack
    ? activePack.modules.find((m) => m.id === currentModId) ?? activePack.modules[0] ?? null
    : null;
  const currentModProgress = activeMeta
    ? activePackProgress[activeMeta.id] ?? emptyModuleProgress()
    : emptyModuleProgress();
  const currentSubjectId =
    activePack && activeMeta
      ? activeSubjectByCourseModule[activePack.id]?.[activeMeta.id] ??
        activePack.defaultActiveSubjects[activeMeta.id] ??
        activeMeta.subjects[0]?.id ??
        ''
      : '';
  const currentSubjectMeta =
    activeMeta?.subjects.find((s) => s.id === currentSubjectId) ?? activeMeta?.subjects[0];
  const currentSubStreak = getSubjectStreak(currentModProgress, currentSubjectId);
  const currentSubLives = getSubjectLives(currentModProgress, currentSubjectId);

  const currentViewMode: 'lesson' | 'practice' = studyViewMode;

  const handleSetSectionView = (view: 'lesson' | 'practice') => {
    setStudyViewMode(view);
  };

  const handleNextQuestion = () => {
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
    if (studyViewMode === 'lesson') {
      setStudyViewMode('practice');
    }
    setDrillTrigger((n) => n + 1);
  };

  const handleAddCourse = (draft: Omit<CourseDefinition, 'id' | 'engine'>) => {
    const newCourse: CourseDefinition = {
      ...draft,
      id: `custom-${Date.now()}`,
      engine: 'custom-syllabus',
    };
    setCustomCourses((prev) => [...prev, newCourse]);
    setActiveCourseId(newCourse.id);
    setActiveView('course');
  };

  const handleUpdateCustomCourse = (updated: CourseDefinition) => {
    setCustomCourses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleDeleteCustomCourse = (courseId: string) => {
    setCustomCourses((prev) => prev.filter((c) => c.id !== courseId));
    if (activeCourseId === courseId) {
      setActiveCourseId('hub');
      if (activeView === 'course') setActiveView('hub');
    }
  };

  const handleResetCurrentSection = () => {
    if (!activePack || !activeMeta) return;
    const curPackProgress = courseProgressMap[activePack.id] ?? activePack.createInitialProgress();
    const cur = curPackProgress[activeMeta.id] ?? emptyModuleProgress();
    const nextCourseProg: Record<string, ModuleProgress> = {
      ...curPackProgress,
      [activeMeta.id]: {
        ...cur,
        streak: 0,
        subStreaks: { ...(cur.subStreaks ?? {}), [currentSubjectId]: 0 },
        subLives: { ...(cur.subLives ?? {}), [currentSubjectId]: MAX_SECTION_LIVES },
      },
    };
    setCourseProgressMap((prev) => ({ ...prev, [activePack.id]: nextCourseProg }));
    saveCourseProgressToStorage(activePack.manifest, nextCourseProg);
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
    setDrillTrigger((n) => n + 1);
  };

  const openNotebook = useCallback((courseId?: string | null) => {
    refreshScratchpadCollections();
    setNotebookInitialFolder(courseId ?? 'all');
    setActiveView('notebook');
    setExamZoneOpen(false);
  }, []);

  const openNewNoteInStandalone = useCallback(
    (courseId?: string | null) => {
      const targetCourse = courseId ? allCourses.find((c) => c.id === courseId) ?? null : null;
      const targetPack = courseId ? installedPacks[courseId] ?? null : null;
      const freshPad: SavedScratchpad = {
        id: `pad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: targetCourse ? `${targetCourse.code} Note` : 'Untitled Note',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        courseId: targetCourse?.id ?? null,
        courseCode: targetCourse?.code,
        courseTitle: targetCourse?.title,
        courseAccentHex: targetCourse?.accentHex,
        toolkit: targetPack?.manifest.scratchpadMode ?? 'none',
        courseMode: targetPack?.manifest.scratchpadMode ?? 'circuit',
        pattern: scratchpadPrefs.defaultPattern,
        tone: scratchpadPrefs.tonePref === 'auto' ? activeThemeMeta.mode : scratchpadPrefs.tonePref,
        pages: [{ strokes: [], components: [], wires: [], textBoxes: [], images: [] }],
      };
      setLoadedScratchpad(freshPad);
      setReturnCourseId(activeView === 'course' && activeCourse ? activeCourse.id : null);
      setActiveView('scratchpad');
      setExamZoneOpen(false);
    },
    [allCourses, installedPacks, scratchpadPrefs, activeThemeMeta.mode, activeView, activeCourse],
  );

  const openExistingNoteInStandalone = useCallback(
    (pad: SavedScratchpad) => {
      setLoadedScratchpad({ ...pad });
      setReturnCourseId(activeView === 'course' && activeCourse ? activeCourse.id : null);
      setActiveView('scratchpad');
      setExamZoneOpen(false);
    },
    [activeView, activeCourse],
  );

  const isStandaloneScratchpad = activeView === 'scratchpad';
  const showToolsDock = activeView === 'course';
  const effectiveScratchPadOpen = isStandaloneScratchpad || (showToolsDock && scratchPadOpen);

  const effectivePadCourse =
    activeView === 'course'
      ? activeCourse
      : returnCourseId
        ? allCourses.find((c) => c.id === returnCourseId) ?? null
        : null;
  const effectivePadPack =
    activeView === 'course'
      ? activePack
      : returnCourseId
        ? installedPacks[returnCourseId] ?? null
        : null;
  const returnCourseObj = returnCourseId
    ? allCourses.find((c) => c.id === returnCourseId) ?? null
    : null;
  const activeCourseNotes = useMemo(() => {
    if (!activeCourse) return [];
    return scratchpadLibrary
      .filter((p) => p.courseId === activeCourse.id)
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
  }, [activeCourse, scratchpadLibrary]);

  const activeScrollKey =
    activeView === 'notebook'
      ? 'master-notebook'
      : examZoneOpen && activePack
        ? `${activePack.id}:exam-zone`
        : activeView === 'hub' || activeCourseId === 'hub'
          ? 'course-hub'
          : activeCourse?.engine === 'custom-syllabus'
            ? `custom:${activeCourseId}`
            : activePack && activeMeta
              ? `${activePack.id}:${activeMeta.id}:${currentSubjectId}:${currentViewMode}`
              : 'course-hub';

  useLayoutEffect(() => {
    const el = mainScrollRef.current;
    activeScrollKeyRef.current = activeScrollKey;
    if (!el) return;

    const hasVisited = visitedScrollKeysRef.current.has(activeScrollKey);
    const targetTop = hasVisited ? scrollPosByKeyRef.current[activeScrollKey] ?? 0 : 0;
    visitedScrollKeysRef.current.add(activeScrollKey);

    el.scrollTop = targetTop;
    const rafId = window.requestAnimationFrame(() => {
      if (mainScrollRef.current && activeScrollKeyRef.current === activeScrollKey) {
        mainScrollRef.current.scrollTop = targetTop;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeScrollKey]);

  const splitFlexClass = isStandaloneScratchpad
    ? 'flex-row'
    : !effectiveScratchPadOpen || scratchPadDock === 'float'
      ? 'flex-row'
      : scratchPadDock === 'right'
        ? 'flex-row'
        : scratchPadDock === 'left'
          ? 'flex-row-reverse'
          : scratchPadDock === 'bottom'
            ? 'flex-col'
            : 'flex-col-reverse';

  return (
    <div className="h-dvh w-screen max-w-full overflow-hidden flex skewl-app">
      <Sidebar
        courses={allCourses}
        installedPacks={installedPacks}
        activeCourseId={activeCourseId}
        activeView={activeView}
        noteCount={scratchpadLibrary.length}
        onOpenNotebook={() => openNotebook('all')}
        onOpenStandaloneScratchpad={() => {
          setReturnCourseId(activeView === 'course' && activeCourse ? activeCourse.id : null);
          setActiveView('scratchpad');
          setExamZoneOpen(false);
        }}
        onSelectCourse={(id) => {
          setActiveCourseId(id);
          setActiveView(id === 'hub' ? 'hub' : 'course');
          setExamZoneOpen(false);
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
        }}
        activeModuleId={currentModId}
        onSelectModule={handleSelectCourseModule}
        courseProgressMap={courseProgressMap}
        desktopOpen={sidebarOpen}
        onToggleDesktop={() => setSidebarOpen((o) => !o)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        formulasOpen={formulasOpen}
        onOpenFormulas={() => setFormulasOpen(true)}
        examZoneOpen={examZoneOpen}
        onOpenExamZone={() => {
          setActiveView('course');
          setExamZoneOpen(true);
        }}
        onOpenSettings={() => {
          refreshScratchpadCollections();
          setSettingsInitialTab('appearance');
          setSettingsOpen(true);
        }}
        updateState={updateState}
        onOpenUpdateModal={() => setUpdateModalOpen(true)}
      />

      {/* Split Container: Content Reflows Cleanly Beside/Above/Below ScratchPad */}
      <div
        data-split-root="true"
        className={`flex-1 min-h-0 min-w-0 h-full flex overflow-hidden ${splitFlexClass}`}
      >
        <div
          className={
            isStandaloneScratchpad
              ? 'hidden'
              : 'relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden'
          }
        >
          {/* Persistent Non-Scrolling Top Header: Course/Chapter + Permanent Lesson/Practice Toggle */}
          <header
            className="shrink-0 z-20 border-b px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-2 min-w-0 skewl-surface"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={handleToggleSidebar}
                className={`p-2 skewl-tactile-btn skewl-surface-soft shrink-0 ${
                  sidebarOpen ? 'lg:hidden' : ''
                }`}
                aria-label="Open navigation sidebar"
                title="Show sidebar"
              >
                <PanelLeft className="w-4 h-4" />
              </button>

              {(activeView !== 'hub' || examZoneOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCourseId('hub');
                    setActiveView('hub');
                    setExamZoneOpen(false);
                  }}
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold shrink-0"
                  aria-label="Go to All Courses Home"
                  title="Home · All Courses"
                >
                  <Home className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span className="hidden sm:inline">Home</span>
                </button>
              )}

              {activeView === 'notebook' ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] border text-[10px] font-mono-eng font-bold uppercase tracking-wider shrink-0"
                  >
                    <Notebook className="w-3 h-3" />
                    <span>All Courses</span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    Master Notebook
                  </h1>
                </div>
              ) : examZoneOpen && activePack ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                    }}
                    className="px-2 py-0.5 rounded-[5px] border text-[10px] font-mono-eng font-bold uppercase tracking-wider shrink-0"
                  >
                    <span className="sm:hidden">EXAMS</span>
                    <span className="hidden sm:inline">{activePack.manifest.code} · Assessments</span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    Exam Zone Simulator
                  </h1>
                </div>
              ) : activePack && activeMeta ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                    }}
                    className="px-2 py-0.5 rounded-[5px] border text-[10px] font-mono-eng font-bold uppercase tracking-wider shrink-0"
                  >
                    <span className="sm:hidden">Q{activeMeta.number}</span>
                    <span className="hidden sm:inline">
                      {activePack.manifest.code} · Quest {activeMeta.number}
                    </span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    {activeMeta.shortTitle}
                    {currentSubjectMeta ? ` · ${currentSubjectMeta.label}` : ''}
                  </h1>
                </div>
              ) : activeCourse ? (
                <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                  {activeCourse.code} · {activeCourse.title}
                </h1>
              ) : (
                <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                  Skewl Course Hub
                </h1>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {updateState &&
                (updateState.status === 'available' ||
                  updateState.status === 'downloading' ||
                  updateState.status === 'downloaded') && (
                  <button
                    type="button"
                    onClick={() => setUpdateModalOpen(true)}
                    style={
                      updateState.status === 'downloaded'
                        ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                        : { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
                    title="View Skewl update status"
                  >
                    {updateState.status === 'downloading' ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating {Math.max(0, Math.min(100, Math.round(updateState.percent || 0)))}%</span>
                      </>
                    ) : updateState.status === 'downloaded' ? (
                      <>
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Install v{updateState.availableVersion ?? 'update'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Update v{updateState.availableVersion ?? 'new'}</span>
                      </>
                    )}
                  </button>
                )}

              {!examZoneOpen && activePack && activeMeta && (
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg skewl-plaque shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetSectionView('lesson')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                      currentViewMode === 'lesson'
                        ? 'skewl-accent-bg text-white'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Lesson</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetSectionView('practice')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                      currentViewMode === 'practice'
                        ? 'skewl-accent-bg text-white'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Practice</span>
                  </button>
                </div>
              )}
            </div>
          </header>

          <main
            ref={mainScrollRef}
            onScroll={(e) => {
              if (activeScrollKeyRef.current) {
                scrollPosByKeyRef.current[activeScrollKeyRef.current] = e.currentTarget.scrollTop;
              }
            }}
            className="@container flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-6"
          >
            <div className="max-w-[1440px] w-full mx-auto space-y-4 pb-20">
              {activeView === 'notebook' ? (
                <MasterNotebookView
                  courses={allCourses}
                  library={scratchpadLibrary}
                  trash={trashedScratchpads}
                  initialFolder={notebookInitialFolder}
                  onOpenNote={openExistingNoteInStandalone}
                  onNewNote={openNewNoteInStandalone}
                  onUpdateNoteMeta={(id, patch) => {
                    setScratchpadLibrary(updateScratchpadMetaInLibrary(id, patch));
                  }}
                  onDuplicateNote={(id) => {
                    const res = duplicateScratchpadInLibrary(id);
                    setScratchpadLibrary(res.library);
                  }}
                  onDeleteNote={(id) => {
                    setScratchpadLibrary(deleteScratchpadFromLibrary(id));
                    setTrashedScratchpads(loadTrashedScratchpads());
                  }}
                  onRestoreTrash={(id) => {
                    const res = restoreScratchpadFromTrash(id);
                    setScratchpadLibrary(res.library);
                    setTrashedScratchpads(res.trash);
                  }}
                  onEmptyTrash={() => {
                    setTrashedScratchpads(emptyScratchpadTrash());
                  }}
                  onImportJson={(pad) => {
                    setScratchpadLibrary(saveScratchpadToLibrary(pad));
                  }}
                />
              ) : examZoneOpen && activePack ? (
                activePack.renderExamZone({ onExit: () => setExamZoneOpen(false) })
              ) : (
                <>
                  {(activeView === 'hub' || activeCourseId === 'hub' || (!activePack && activeCourse?.engine !== 'custom-syllabus')) && (
                    <CourseHub
                      courses={allCourses}
                      installedPacks={installedPacks}
                      courseProgressMap={courseProgressMap}
                      plannerState={plannerState}
                      onChangePlannerState={handleUpdatePlannerState}
                      scratchpadLibrary={scratchpadLibrary}
                      onOpenNotebook={openNotebook}
                      onOpenStandaloneScratchpad={() => openNewNoteInStandalone(null)}
                      onOpenCourse={(id) => {
                        setExamZoneOpen(false);
                        setActiveCourseId(id);
                        setActiveView('course');
                      }}
                      onOpenModule={(courseId, modId, subjectId) => {
                        setExamZoneOpen(false);
                        setActiveCourseId(courseId);
                        setActiveView('course');
                        if (modId) {
                          setActiveModuleByCourse((prev) => ({ ...prev, [courseId]: modId }));
                          if (subjectId) {
                            setActiveSubjectByCourseModule((prev) => ({
                              ...prev,
                              [courseId]: { ...(prev[courseId] ?? {}), [modId]: subjectId },
                            }));
                          }
                        }
                      }}
                      onAddCourse={handleAddCourse}
                      onDeleteCustomCourse={handleDeleteCustomCourse}
                      catalog={catalog}
                      catalogLoading={catalogLoading}
                      catalogFromCache={catalogFromCache}
                      catalogError={catalogError}
                      installingIds={installingIds}
                      installErrors={installErrors}
                      savedProgressCourseIds={savedProgressCourseIds}
                      autoRestoreBanner={autoRestoreBanner}
                      onRefreshCatalog={() => {
                        void loadCatalogAndMaybeRestore();
                      }}
                      onInstallCourse={(manifest) => {
                        void installCoursePackInternal(manifest, catalog?.baseUrl).catch(() => {});
                      }}
                      onUninstallCourse={(courseId) => {
                        void handleUninstallCourse(courseId);
                      }}
                      onRetryAutoRestore={() => {
                        if (catalog) {
                          void runAutoRestoreForCatalog(catalog, installedPacks);
                        } else {
                          void loadCatalogAndMaybeRestore();
                        }
                      }}
                    />
                  )}

                  {activeView === 'course' && activeCourse?.engine === 'custom-syllabus' && (
                    <CustomCourseView
                      course={activeCourse}
                      onUpdateCourse={handleUpdateCustomCourse}
                      courseNotes={activeCourseNotes}
                      onOpenNote={openExistingNoteInStandalone}
                      onNewCourseNote={() => openNewNoteInStandalone(activeCourse.id)}
                      onOpenCourseNotebook={() => openNotebook(activeCourse.id)}
                      onOpenDockedScratchpad={() => setScratchPadOpen(true)}
                    />
                  )}

                  {activeView === 'course' && activePack && activeMeta && (
                    <>
                      <StreakTierBanner
                        meta={activeMeta}
                        progress={currentModProgress}
                        activeSubjectId={currentSubjectId}
                        onSelectSubject={(sId) =>
                          handleSelectSubject(activePack.id, activeMeta.id, sId)
                        }
                        lives={currentSubLives}
                        maxLives={MAX_SECTION_LIVES}
                        useEngText={Boolean(activePack.manifest.useEngTextInBanner)}
                        justLostLife={justLostLifeMod === activeMeta.id}
                        justReset={justResetMod === activeMeta.id}
                        justUnlockedBadge={justBadgeMod === activeMeta.id}
                      />

                      {currentViewMode === 'lesson'
                        ? activePack.renderLesson({
                            moduleId: activeMeta.id,
                            moduleNumber: activeMeta.number,
                            subjectId: currentSubjectId,
                            subjectLabel: currentSubjectMeta?.label ?? currentSubjectId,
                            streak: currentSubStreak,
                            onStartPractice: () => handleSetSectionView('practice'),
                          })
                        : activePack.renderPractice({
                            moduleId: activeMeta.id,
                            subjectId: currentSubjectId,
                            streak: currentSubStreak,
                            tier: getDifficultyTier(currentSubStreak),
                            lives: currentSubLives,
                            maxLives: MAX_SECTION_LIVES,
                            subStreaks: currentModProgress.subStreaks ?? {},
                            drillTrigger,
                            onSelectSubject: (sId) =>
                              handleSelectSubject(activePack.id, activeMeta.id, sId),
                            onRecordAttempt: (sId, ok) =>
                              handleRecordPackAttempt(activePack, activeMeta.id, sId, ok),
                            onNextQuestion: handleNextQuestion,
                          })}
                    </>
                  )}
                </>
              )}
            </div>
          </main>

          {/* Bottom-Right Floating Tool Dock: Calculator beside Scratch Pad (hidden on Course Hub) */}
          {showToolsDock && (
            <div className="absolute bottom-4 right-4 z-30 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCalculatorOpen((o) => !o)}
                style={
                  calculatorOpen
                    ? {
                        borderColor: 'var(--accent-gold)',
                        backgroundColor: 'var(--bg-surface-soft)',
                        color: 'var(--accent-gold)',
                      }
                    : { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface text-xs font-bold shadow-lg"
                title="Open built-in engineering calculator & linear solver"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Calculator</span>
              </button>

              <button
                type="button"
                onClick={() => setScratchPadOpen((o) => !o)}
                style={
                  scratchPadOpen
                    ? {
                        borderColor: 'var(--accent)',
                        backgroundColor: 'var(--bg-surface-soft)',
                        color: 'var(--accent)',
                      }
                    : { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface text-xs font-bold shadow-lg"
                title="Open pen & stylus scratch pad"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Scratch Pad</span>
              </button>
            </div>
          )}
        </div>

        <ScratchPad
          open={effectiveScratchPadOpen}
          onClose={() => setScratchPadOpen(false)}
          appThemeMode={activeThemeMeta.mode}
          courseMode={effectivePadPack?.manifest.scratchpadMode ?? 'circuit'}
          displayMode={isStandaloneScratchpad ? 'standalone' : 'docked'}
          defaultToolkit={
            activeView === 'course'
              ? effectivePadPack?.manifest.scratchpadMode ?? 'none'
              : 'none'
          }
          availableCourses={allCourses}
          activeCourseMeta={
            activeView === 'course' && activeCourse
              ? {
                  id: activeCourse.id,
                  code: activeCourse.code,
                  title: activeCourse.title,
                  accentHex: activeCourse.accentHex,
                }
              : null
          }
          savedLibrary={scratchpadLibrary}
          onSelectSavedPad={(pad) => setLoadedScratchpad({ ...pad })}
          onDeleteSavedPad={(id) => {
            setScratchpadLibrary(deleteScratchpadFromLibrary(id));
            setTrashedScratchpads(loadTrashedScratchpads());
          }}
          onExpandToStandalone={() => {
            setReturnCourseId(activeCourse ? activeCourse.id : null);
            setActiveView('scratchpad');
          }}
          returnCourseLabel={returnCourseObj ? returnCourseObj.code : null}
          onReturnToCourse={() => {
            if (returnCourseId) {
              setActiveCourseId(returnCourseId);
              setActiveView('course');
              setScratchPadOpen(true);
            } else {
              setActiveView('hub');
            }
          }}
          onOpenMasterNotebook={(filterCourseId) => openNotebook(filterCourseId ?? 'all')}
          onToggleCalculator={() => setCalculatorOpen((o) => !o)}
          calculatorOpen={calculatorOpen}
          onToggleSidebar={handleToggleSidebar}
          sidebarOpen={sidebarOpen}
          contextLabel={
            effectivePadPack && activeMeta && activeView === 'course'
              ? `${activeMeta.shortTitle} · Tier ${getDifficultyTier(currentSubStreak)}`
              : effectivePadCourse
                ? effectivePadCourse.code
                : undefined
          }
          activeNetlist={
            activeView === 'course' && activePack?.manifest.scratchpadMode === 'circuit'
              ? activeNetlist
              : null
          }
          activeCode={
            activeView === 'course' && activePack?.manifest.scratchpadMode === 'code-trace'
              ? activeCode
              : null
          }
          dockMode={scratchPadDock}
          onChangeDockMode={setScratchPadDock}
          dockSizePct={scratchPadSizePct}
          onChangeDockSizePct={setScratchPadSizePct}
          prefs={scratchpadPrefs}
          onUpdatePrefs={(nextPrefs) => {
            setScratchpadPrefs(nextPrefs);
            saveScratchpadPrefs(nextPrefs);
          }}
          loadedPad={loadedScratchpad}
          onSavedPad={refreshScratchpadCollections}
          onOpenLibrary={() => {
            refreshScratchpadCollections();
            setSettingsInitialTab('scratchpads');
            setSettingsOpen(true);
          }}
        />
      </div>

      <EngineeringCalculator
        open={(showToolsDock || isStandaloneScratchpad) && calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        defaultTab={effectivePadPack?.manifest.calculatorDefaultTab ?? 'scientific'}
      />

      <FormulaDrawer
        open={formulasOpen}
        onClose={() => setFormulasOpen(false)}
        title={
          activePack
            ? `${activePack.manifest.code} ${activePack.manifest.compendiumTitle} (Mod 1–${activePack.modules.length})`
            : 'Reference Compendium'
        }
        content={activePack?.renderCompendium()}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={setThemeId}
        scratchpadPrefs={scratchpadPrefs}
        onUpdateScratchpadPrefs={(nextPrefs) => {
          setScratchpadPrefs(nextPrefs);
          saveScratchpadPrefs(nextPrefs);
        }}
        scratchpadLibrary={scratchpadLibrary}
        trashedScratchpads={trashedScratchpads}
        onLoadScratchpad={(pad) => {
          setLoadedScratchpad({ ...pad });
          if (activeView === 'course') {
            setScratchPadOpen(true);
          } else {
            setReturnCourseId(null);
            setActiveView('scratchpad');
          }
        }}
        onOpenMasterNotebook={() => {
          setSettingsOpen(false);
          openNotebook('all');
        }}
        onRenameScratchpad={(id, title) => {
          setScratchpadLibrary(renameScratchpadInLibrary(id, title));
        }}
        onDeleteScratchpad={(id) => {
          setScratchpadLibrary(deleteScratchpadFromLibrary(id));
          setTrashedScratchpads(loadTrashedScratchpads());
        }}
        onRestoreScratchpad={(id) => {
          const res = restoreScratchpadFromTrash(id);
          setScratchpadLibrary(res.library);
          setTrashedScratchpads(res.trash);
        }}
        onPermanentlyDeleteScratchpad={(id) => {
          setTrashedScratchpads(permanentlyDeleteTrashedScratchpad(id));
        }}
        onEmptyScratchpadTrash={() => {
          setTrashedScratchpads(emptyScratchpadTrash());
        }}
        onImportScratchpad={(pad) => {
          setScratchpadLibrary(saveScratchpadToLibrary(pad));
        }}
        onOpenTabletSync={() => setTabletSyncOpen(true)}
        activePack={activePack}
        activeCourseProgress={activePackProgress}
        activeModuleId={currentModId}
        activeSubjectId={currentSubjectId}
        onResetCurrentSection={handleResetCurrentSection}
        onResetAllProgress={() => {
          if (!activePack) return;
          const fresh = activePack.createInitialProgress();
          setCourseProgressMap((prev) => ({ ...prev, [activePack.id]: fresh }));
          saveCourseProgressToStorage(activePack.manifest, fresh);
          setStudyViewMode('practice');
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
          setDrillTrigger((n) => n + 1);
        }}
        updateState={updateState}
        onCheckForUpdates={() => {
          setSettingsOpen(false);
          handleCheckForUpdates();
        }}
      />

      <SectionCompleteModal
        open={Boolean(sectionCompleteModal)}
        completedSectionTitle={sectionCompleteModal?.sectionTitle ?? ''}
        moduleNumber={sectionCompleteModal?.moduleNumber ?? 1}
        badgeEarned={Boolean(sectionCompleteModal?.badgeEarned)}
        badgeName={sectionCompleteModal?.badgeName ?? ''}
        courseCode={sectionCompleteModal?.courseCode}
        nextSection={sectionCompleteModal?.nextSection ?? null}
        onGoToNextSection={(next) => {
          const targetCourseId = sectionCompleteModal?.courseId;
          if (targetCourseId) {
            setActiveCourseId(targetCourseId);
            setActiveView('course');
            setExamZoneOpen(false);
            setActiveModuleByCourse((prev) => ({ ...prev, [targetCourseId]: next.moduleId }));
            setActiveSubjectByCourseModule((prev) => ({
              ...prev,
              [targetCourseId]: {
                ...(prev[targetCourseId] ?? {}),
                [next.moduleId]: next.subject.id,
              },
            }));
          }
          setStudyViewMode('practice');
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
          setSectionCompleteModal(null);
          setDrillTrigger((n) => n + 1);
        }}
        onStayInSection={() => {
          setSectionCompleteModal(null);
          handleNextQuestion();
        }}
      />

      <OutOfLivesModal
        open={Boolean(outOfLivesModal)}
        sectionTitle={outOfLivesModal?.sectionTitle ?? ''}
        onReviewLesson={() => {
          setStudyViewMode('lesson');
          setOutOfLivesModal(null);
        }}
        onRestartPractice={() => {
          setStudyViewMode('practice');
          setOutOfLivesModal(null);
          handleNextQuestion();
        }}
      />

      <TabletSyncModal
        open={tabletSyncOpen}
        onClose={() => setTabletSyncOpen(false)}
        installPromptEvent={installPromptEvent}
        onClearInstallPrompt={() => setInstallPromptEvent(null)}
      />

      <UpdatePromptModal
        open={updateModalOpen}
        state={updateState}
        onClose={() => {
          if (updateState?.status === 'available' && updateState.availableVersion) {
            dismissedUpdateVersionRef.current = updateState.availableVersion;
          }
          setUpdateModalOpen(false);
        }}
        onCheckAgain={handleCheckForUpdates}
        onDownload={handleDownloadUpdate}
        onInstall={() => {
          void window.desktopAPI?.installUpdate?.();
        }}
        onOpenReleasePage={handleOpenReleasePage}
      />
    </div>
  );
}

export function App() {
  return (
    <ActiveCodeProvider>
      <ActiveCircuitProvider>
        <AppContent />
      </ActiveCircuitProvider>
    </ActiveCodeProvider>
  );
}

export default App;
