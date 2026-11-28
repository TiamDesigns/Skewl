import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Calculator, Download, Home, PanelLeft, PenTool, RefreshCw, RotateCw } from 'lucide-react';
import { BUILTIN_COURSES, type CourseDefinition } from './courses/registry';
import {
  CURRICULUM_MODULES,
  getDifficultyTier,
  getModuleSubjectCompletion,
  getNextSection,
  getSubjectLives,
  getSubjectStreak,
  INITIAL_PROGRESS,
  MAX_SECTION_LIVES,
} from './engine/curriculum';
import {
  ALL_CEG_MOD_IDS,
  CEG_CURRICULUM_MODULES,
  DEFAULT_CEG_ACTIVE_SUBJECTS,
  getCegModuleSubjectCompletion,
  getNextCegSection,
  INITIAL_CEG_PROGRESS,
} from './engine/ceg3136/curriculum';
import type { CegModuleId, CegProgress } from './engine/ceg3136/types';
import {
  deleteScratchpadFromLibrary,
  emptyScratchpadTrash,
  loadScratchpadLibrary,
  loadScratchpadPrefs,
  loadTrashedScratchpads,
  permanentlyDeleteTrashedScratchpad,
  renameScratchpadInLibrary,
  restoreScratchpadFromTrash,
  saveScratchpadPrefs,
  saveScratchpadToLibrary,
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
import { APP_THEMES, getThemeMeta, type ThemeId } from './engine/themes';
import type { AppProgress, ModuleId } from './engine/types';
import { ActiveCircuitProvider, useActiveCircuit } from './components/schematic/ActiveCircuitContext';
import { ActiveCodeProvider, useActiveCode } from './components/ceg3136/ActiveCodeContext';
import { Sidebar } from './components/layout/Sidebar';
import { FormulaDrawer } from './components/layout/FormulaDrawer';
import { SettingsModal, type SettingsTab } from './components/layout/SettingsModal';
import { TabletSyncModal, type BeforeInstallPromptEvent } from './components/layout/TabletSyncModal';
import { UpdatePromptModal } from './components/layout/UpdatePromptModal';
import { ScratchPad } from './components/common/ScratchPad';
import { EngineeringCalculator } from './components/common/EngineeringCalculator';
import { StreakTierBanner } from './components/common/StreakTierBanner';
import { SectionLessonView } from './components/common/SectionLessonView';
import { ExamZoneView } from './components/common/ExamZoneView';
import {
  OutOfLivesModal,
  SectionCompleteModal,
  type SectionModalNextRef,
} from './components/common/SectionModals';
import { CourseHub } from './components/courses/CourseHub';
import { CustomCourseView } from './components/courses/CustomCourseView';
import { CegSectionLessonView } from './components/ceg3136/CegSectionLessonView';
import { CegPracticeView } from './components/ceg3136/CegPracticeView';
import { CegExamZoneView } from './components/ceg3136/CegExamZoneView';
import { Module1PSC } from './components/modules/Module1PSC';
import { Module2Resistive } from './components/modules/Module2Resistive';
import { Module3Systematic } from './components/modules/Module3Systematic';
import { Module4Theorems } from './components/modules/Module4Theorems';
import { Module5InitCond } from './components/modules/Module5InitCond';
import { Module6TransientComplete } from './components/modules/Module6TransientComplete';
import { Module7RLCSinusoid } from './components/modules/Module7RLCSinusoid';
import { Module8ACPower } from './components/modules/Module8ACPower';

const STORAGE_PROGRESS_KEY = 'skewl_elg2138_progress_v3';
const STORAGE_CEG_PROGRESS_KEY = 'skewl_ceg3136_progress_v1';
const STORAGE_THEME_KEY = 'skewl_theme_v2';
const STORAGE_COURSES_KEY = 'skewl_custom_courses_v1';
const STORAGE_SIDEBAR_KEY = 'skewl_sidebar_open_v1';

const ALL_MOD_IDS: ModuleId[] = ['mod1', 'mod2', 'mod3', 'mod4', 'mod5', 'mod6', 'mod7', 'mod8'];

const DEFAULT_ACTIVE_SUBJECTS: Record<ModuleId, string> = {
  mod1: 'psc',
  mod2: 'circuits',
  mod3: 'nodal-standard',
  mod4: 'superposition',
  mod5: 'lc-basic',
  mod6: 'RC',
  mod7: 'phasor-rlc',
  mod8: 'ac-power',
};

function AppContent() {
  const { activeNetlist } = useActiveCircuit();
  const { activeCode } = useActiveCode();
  const [activeCourseId, setActiveCourseId] = useState<string | 'hub'>('elg-2138');
  const [activeModule, setActiveModule] = useState<ModuleId>('mod1');
  const [activeSubjectByModule, setActiveSubjectByModule] =
    useState<Record<ModuleId, string>>(DEFAULT_ACTIVE_SUBJECTS);
  const [activeCegModule, setActiveCegModule] = useState<CegModuleId>('arch1');
  const [activeCegSubjectByModule, setActiveCegSubjectByModule] =
    useState<Record<CegModuleId, string>>(DEFAULT_CEG_ACTIVE_SUBJECTS);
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
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const dismissedUpdateVersionRef = useRef<string | null>(null);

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
    courseId: 'elg-2138' | 'ceg-3136';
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
    courseId: 'elg-2138' | 'ceg-3136';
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

  const [progress, setProgress] = useState<AppProgress>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PROGRESS_KEY);
      if (saved) {
        return { ...INITIAL_PROGRESS, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to initial progress
    }
    return INITIAL_PROGRESS;
  });

  const [cegProgress, setCegProgress] = useState<CegProgress>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CEG_PROGRESS_KEY);
      if (saved) {
        return { ...INITIAL_CEG_PROGRESS, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to initial progress
    }
    return INITIAL_CEG_PROGRESS;
  });

  const allCourses = [...BUILTIN_COURSES, ...customCourses];
  const activeCourse = allCourses.find((c) => c.id === activeCourseId) ?? null;
  const activeThemeMeta = getThemeMeta(themeId);

  useEffect(() => {
    const meta = getThemeMeta(themeId);
    const root = document.documentElement;
    root.setAttribute('data-theme', meta.id);
    if (meta.mode === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(STORAGE_THEME_KEY, meta.id);
  }, [themeId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress));
  }, [progress]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CEG_PROGRESS_KEY, JSON.stringify(cegProgress));
  }, [cegProgress]);

  useEffect(() => {
    localStorage.setItem(STORAGE_COURSES_KEY, JSON.stringify(customCourses));
  }, [customCourses]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SIDEBAR_KEY, String(sidebarOpen));
  }, [sidebarOpen]);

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

  useEffect(() => {
    const api = window.desktopAPI;
    if (!api?.onUpdateState) return;
    let active = true;
    api
      .getUpdateState?.()
      .then((initial) => {
        if (active && initial) setUpdateState(initial);
      })
      .catch(() => {});

    return api.onUpdateState((next) => {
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
  }, []);

  useEffect(() => {
    if (!window.desktopAPI) return;
    return window.desktopAPI.onMenuAction(({ action, payload }) => {
      switch (action) {
        case 'go-home':
          setActiveCourseId('hub');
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
        case 'select-module':
          if (payload && ALL_MOD_IDS.includes(payload as ModuleId)) {
            setActiveCourseId('elg-2138');
            setExamZoneOpen(false);
            setActiveModule(payload as ModuleId);
            setJustLostLifeMod(null);
            setJustResetMod(null);
            setJustBadgeMod(null);
          }
          break;
        case 'select-ceg-module':
          if (payload && ALL_CEG_MOD_IDS.includes(payload as CegModuleId)) {
            setActiveCourseId('ceg-3136');
            setExamZoneOpen(false);
            setActiveCegModule(payload as CegModuleId);
            setJustLostLifeMod(null);
            setJustResetMod(null);
            setJustBadgeMod(null);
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

  const handleSelectSubject = (modId: ModuleId, subjectId: string) => {
    setExamZoneOpen(false);
    setActiveSubjectByModule((prev) => ({ ...prev, [modId]: subjectId }));
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
  };

  const handleSelectCegSubject = (modId: CegModuleId, subjectId: string) => {
    setExamZoneOpen(false);
    setActiveCegSubjectByModule((prev) => ({ ...prev, [modId]: subjectId }));
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
  };

  const recordCourseAttempt = <M extends string>(params: {
    courseId: 'elg-2138' | 'ceg-3136';
    courseCode: string;
    modId: M;
    subjectId: string;
    correct: boolean;
    meta:
      | (typeof CURRICULUM_MODULES)[number]
      | (typeof CEG_CURRICULUM_MODULES)[number]
      | undefined;
    curProgress: Record<M, AppProgress[ModuleId]>;
    setMap: React.Dispatch<React.SetStateAction<Record<M, AppProgress[ModuleId]>>>;
    checkCompleted: (
      m: (typeof CURRICULUM_MODULES)[number] | (typeof CEG_CURRICULUM_MODULES)[number],
      p: AppProgress[ModuleId],
    ) => { allCompleted: boolean };
    getNext: (mod: M, sub: string) => SectionModalNextRef | null;
  }) => {
    const { courseId, courseCode, modId, subjectId, correct, meta, curProgress, setMap, checkCompleted, getNext } = params;
    const subjMeta = meta?.subjects.find((s) => s.id === subjectId);
    const cur = curProgress[modId];
    const nextSubStreaks = { ...(cur.subStreaks ?? {}) };
    const nextSubBest = { ...(cur.subBestStreaks ?? {}) };
    const nextSubLives = { ...(cur.subLives ?? {}) };

    if (!correct) {
      const curLives = getSubjectLives(cur, subjectId);
      const nextLives = curLives - 1;

      if (nextLives <= 0) {
        nextSubStreaks[subjectId] = 0;
        nextSubLives[subjectId] = MAX_SECTION_LIVES;
        setMap((prev) => ({
          ...prev,
          [modId]: {
            ...prev[modId],
            attemptsCount: prev[modId].attemptsCount + 1,
            streak: 0,
            subStreaks: nextSubStreaks,
            subBestStreaks: nextSubBest,
            subLives: nextSubLives,
          },
        }));
        setJustLostLifeMod(null);
        setJustResetMod(modId);
        setJustBadgeMod(null);
        setOutOfLivesModal({
          courseId,
          modId,
          subjectId,
          sectionTitle: subjMeta?.label ?? subjectId,
        });
        return;
      }

      nextSubLives[subjectId] = nextLives;
      setMap((prev) => ({
        ...prev,
        [modId]: {
          ...prev[modId],
          attemptsCount: prev[modId].attemptsCount + 1,
          subStreaks: nextSubStreaks,
          subBestStreaks: nextSubBest,
          subLives: nextSubLives,
        },
      }));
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

    const updatedModuleProgress = {
      ...cur,
      solvedCount: cur.solvedCount + 1,
      attemptsCount: cur.attemptsCount + 1,
      streak: nextSubStreak,
      bestStreak: Math.max(cur.bestStreak, nextSubStreak),
      subStreaks: nextSubStreaks,
      subBestStreaks: nextSubBest,
      subLives: nextSubLives,
    };

    const completion = meta ? checkCompleted(meta, updatedModuleProgress) : null;
    const maxSubStreak = Math.max(0, ...Object.values(nextSubStreaks));
    const allReadyForSeal = Boolean(completion?.allCompleted) && maxSubStreak >= 6;
    const earnedBadgeNow = !cur.badgeEarned && allReadyForSeal;

    setMap((prev) => ({
      ...prev,
      [modId]: {
        ...updatedModuleProgress,
        badgeEarned: Boolean(cur.badgeEarned) || allReadyForSeal,
      },
    }));

    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(earnedBadgeNow ? modId : null);

    if (justCompletedSection && meta) {
      setSectionCompleteModal({
        courseId,
        courseCode,
        modId,
        subjectId,
        sectionTitle: subjMeta?.label ?? subjectId,
        moduleNumber: meta.number,
        badgeEarned: Boolean(cur.badgeEarned) || allReadyForSeal,
        badgeName: meta.badgeName,
        nextSection: getNext(modId, subjectId),
      });
    }
  };

  const handleRecordAttempt = (modId: ModuleId, subjectId: string, correct: boolean) =>
    recordCourseAttempt({
      courseId: 'elg-2138',
      courseCode: 'ELG 2138',
      modId,
      subjectId,
      correct,
      meta: CURRICULUM_MODULES.find((m) => m.id === modId),
      curProgress: progress,
      setMap: setProgress,
      checkCompleted: (m, p) => getModuleSubjectCompletion(m as (typeof CURRICULUM_MODULES)[number], p),
      getNext: (m, s) => getNextSection(m, s),
    });

  const handleRecordCegAttempt = (modId: CegModuleId, subjectId: string, correct: boolean) =>
    recordCourseAttempt({
      courseId: 'ceg-3136',
      courseCode: 'CEG 3136',
      modId,
      subjectId,
      correct,
      meta: CEG_CURRICULUM_MODULES.find((m) => m.id === modId),
      curProgress: cegProgress,
      setMap: setCegProgress,
      checkCompleted: (m, p) =>
        getCegModuleSubjectCompletion(m as (typeof CEG_CURRICULUM_MODULES)[number], p),
      getNext: (m, s) => getNextCegSection(m, s),
    });

  const activeMeta =
    activeCourse?.engine === 'circuit-theory-1'
      ? CURRICULUM_MODULES.find((m) => m.id === activeModule) ?? CURRICULUM_MODULES[0]
      : null;

  const activeCegMeta =
    activeCourse?.engine === 'comp-arch-2'
      ? CEG_CURRICULUM_MODULES.find((m) => m.id === activeCegModule) ?? CEG_CURRICULUM_MODULES[0]
      : null;

  const isCircuitCourse = activeCourse?.engine === 'circuit-theory-1' && Boolean(activeMeta);
  const isCegCourse = activeCourse?.engine === 'comp-arch-2' && Boolean(activeCegMeta);
  const currentModProgress = progress[activeModule];
  const currentSubjectId =
    activeSubjectByModule[activeModule] ?? activeMeta?.subjects[0]?.id ?? '';
  const currentSubjectMeta =
    activeMeta?.subjects.find((s) => s.id === currentSubjectId) ?? activeMeta?.subjects[0];
  const currentSubStreak = getSubjectStreak(currentModProgress, currentSubjectId);
  const currentSubLives = getSubjectLives(currentModProgress, currentSubjectId);

  const currentCegModProgress = cegProgress[activeCegModule];
  const currentCegSubjectId =
    activeCegSubjectByModule[activeCegModule] ?? activeCegMeta?.subjects[0]?.id ?? '';
  const currentCegSubjectMeta =
    activeCegMeta?.subjects.find((s) => s.id === currentCegSubjectId) ?? activeCegMeta?.subjects[0];
  const currentCegSubStreak = getSubjectStreak(currentCegModProgress, currentCegSubjectId);
  const currentCegSubLives = getSubjectLives(currentCegModProgress, currentCegSubjectId);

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
  };

  const handleUpdateCustomCourse = (updated: CourseDefinition) => {
    setCustomCourses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleDeleteCustomCourse = (courseId: string) => {
    setCustomCourses((prev) => prev.filter((c) => c.id !== courseId));
    if (activeCourseId === courseId) setActiveCourseId('hub');
  };

  const handleResetCurrentSection = () => {
    if (isCegCourse) {
      setCegProgress((prev) => {
        const cur = prev[activeCegModule];
        return {
          ...prev,
          [activeCegModule]: {
            ...cur,
            streak: 0,
            subStreaks: { ...(cur.subStreaks ?? {}), [currentCegSubjectId]: 0 },
            subLives: { ...(cur.subLives ?? {}), [currentCegSubjectId]: MAX_SECTION_LIVES },
          },
        };
      });
    } else {
      setProgress((prev) => {
        const cur = prev[activeModule];
        return {
          ...prev,
          [activeModule]: {
            ...cur,
            streak: 0,
            subStreaks: { ...(cur.subStreaks ?? {}), [currentSubjectId]: 0 },
            subLives: { ...(cur.subLives ?? {}), [currentSubjectId]: MAX_SECTION_LIVES },
          },
        };
      });
    }
    setJustLostLifeMod(null);
    setJustResetMod(null);
    setJustBadgeMod(null);
    setDrillTrigger((n) => n + 1);
  };

  const makeModuleProps = (modId: ModuleId) => {
    const modProg = progress[modId];
    const subjId = activeSubjectByModule[modId] ?? DEFAULT_ACTIVE_SUBJECTS[modId];
    const subjStreak = getSubjectStreak(modProg, subjId);
    const subjLives = getSubjectLives(modProg, subjId);
    return {
      drillTrigger,
      streak: subjStreak,
      tier: getDifficultyTier(subjStreak),
      lives: subjLives,
      maxLives: MAX_SECTION_LIVES,
      activeSubject: subjId,
      subStreaks: modProg.subStreaks ?? {},
      onSelectSubject: (sId: string) => handleSelectSubject(modId, sId),
      onRecordAttempt: (sId: string, ok: boolean) => handleRecordAttempt(modId, sId, ok),
      onNextQuestion: handleNextQuestion,
    };
  };

  const isOnCourseHub = activeCourseId === 'hub' && !examZoneOpen;
  const showToolsDock = !isOnCourseHub;
  const effectiveScratchPadOpen = showToolsDock && scratchPadOpen;

  const activeScrollKey = examZoneOpen
    ? isCegCourse
      ? 'ceg-exam-zone'
      : 'exam-zone'
    : activeCourseId === 'hub'
      ? 'course-hub'
      : activeCourse?.engine === 'custom-syllabus'
        ? `custom:${activeCourseId}`
        : isCegCourse
          ? `ceg:${activeCegModule}:${currentCegSubjectId}:${currentViewMode}`
          : `elg:${activeModule}:${currentSubjectId}:${currentViewMode}`;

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

  const splitFlexClass =
    !effectiveScratchPadOpen || scratchPadDock === 'float'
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
        activeCourseId={activeCourseId}
        onSelectCourse={(id) => {
          setActiveCourseId(id);
          setExamZoneOpen(false);
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
        }}
        activeModule={activeModule}
        onSelectModule={(id) => {
          setActiveCourseId('elg-2138');
          setExamZoneOpen(false);
          setActiveModule(id);
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
        }}
        activeCegModule={activeCegModule}
        onSelectCegModule={(id) => {
          setActiveCourseId('ceg-3136');
          setExamZoneOpen(false);
          setActiveCegModule(id);
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
        }}
        examZoneOpen={examZoneOpen}
        onOpenExamZone={() => setExamZoneOpen(true)}
        progress={progress}
        cegProgress={cegProgress}
        desktopOpen={sidebarOpen}
        onToggleDesktop={() => setSidebarOpen((o) => !o)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        formulasOpen={formulasOpen}
        onOpenFormulas={() => setFormulasOpen(true)}
        onOpenSettings={() => {
          refreshScratchpadCollections();
          setSettingsInitialTab('appearance');
          setSettingsOpen(true);
        }}
      />

      {/* Split Container: Content Reflows Cleanly Beside/Above/Below ScratchPad */}
      <div
        data-split-root="true"
        className={`flex-1 min-h-0 min-w-0 h-full flex overflow-hidden ${splitFlexClass}`}
      >
        <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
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

              {(activeCourseId !== 'hub' || examZoneOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCourseId('hub');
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

              {examZoneOpen ? (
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
                    <span className="hidden sm:inline">
                      {isCegCourse ? 'CEG 3136 · Assessments' : 'ELG 2138 · Assessments'}
                    </span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    Exam Zone Simulator
                  </h1>
                </div>
              ) : isCircuitCourse && activeMeta ? (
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
                    <span className="hidden sm:inline">ELG 2138 · Quest {activeMeta.number}</span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    {activeMeta.shortTitle}
                    {currentSubjectMeta ? ` · ${currentSubjectMeta.label}` : ''}
                  </h1>
                </div>
              ) : isCegCourse && activeCegMeta ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                    }}
                    className="px-2 py-0.5 rounded-[5px] border text-[10px] font-mono-eng font-bold uppercase tracking-wider shrink-0"
                  >
                    <span className="sm:hidden">Q{activeCegMeta.number}</span>
                    <span className="hidden sm:inline">CEG 3136 · Quest {activeCegMeta.number}</span>
                  </span>
                  <h1 className="text-sm sm:text-base font-display-ghibli font-bold truncate">
                    {activeCegMeta.shortTitle}
                    {currentCegSubjectMeta ? ` · ${currentCegSubjectMeta.label}` : ''}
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

              {!examZoneOpen && ((isCircuitCourse && activeMeta) || (isCegCourse && activeCegMeta)) && (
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
              {examZoneOpen ? (
                isCegCourse ? (
                  <CegExamZoneView onExit={() => setExamZoneOpen(false)} />
                ) : (
                  <ExamZoneView onExit={() => setExamZoneOpen(false)} />
                )
              ) : (
                <>
                  {activeCourseId === 'hub' && (
                    <CourseHub
                      courses={allCourses}
                      circuitProgress={progress}
                      cegProgress={cegProgress}
                      plannerState={plannerState}
                      onChangePlannerState={handleUpdatePlannerState}
                      onOpenCourse={(id) => {
                        setExamZoneOpen(false);
                        setActiveCourseId(id);
                      }}
                      onOpenModule={(courseId, modId, subjectId) => {
                        setExamZoneOpen(false);
                        setActiveCourseId(courseId);
                        if (courseId === 'ceg-3136') {
                          if (modId && ALL_CEG_MOD_IDS.includes(modId as CegModuleId)) {
                            const cm = modId as CegModuleId;
                            setActiveCegModule(cm);
                            if (subjectId) {
                              setActiveCegSubjectByModule((prev) => ({ ...prev, [cm]: subjectId }));
                            }
                          }
                        } else if (modId) {
                          const em = modId as ModuleId;
                          setActiveModule(em);
                          if (subjectId) {
                            setActiveSubjectByModule((prev) => ({ ...prev, [em]: subjectId }));
                          }
                        }
                      }}
                      onAddCourse={handleAddCourse}
                      onDeleteCustomCourse={handleDeleteCustomCourse}
                    />
                  )}

                  {activeCourse?.engine === 'custom-syllabus' && (
                    <CustomCourseView
                      course={activeCourse}
                      onUpdateCourse={handleUpdateCustomCourse}
                    />
                  )}

                  {activeCourse?.engine === 'circuit-theory-1' && activeMeta && (
                    <>
                      <StreakTierBanner
                        meta={activeMeta}
                        progress={currentModProgress}
                        activeSubjectId={currentSubjectId}
                        onSelectSubject={(sId) => handleSelectSubject(activeModule, sId)}
                        lives={currentSubLives}
                        maxLives={MAX_SECTION_LIVES}
                        justLostLife={justLostLifeMod === activeModule}
                        justReset={justResetMod === activeModule}
                        justUnlockedBadge={justBadgeMod === activeModule}
                      />

                      {currentViewMode === 'lesson' ? (
                        <SectionLessonView
                          moduleId={activeModule}
                          moduleNumber={activeMeta.number}
                          subjectId={currentSubjectId}
                          subjectLabel={currentSubjectMeta?.label ?? currentSubjectId}
                          streak={currentSubStreak}
                          onStartPractice={() => handleSetSectionView('practice')}
                        />
                      ) : (
                        <>
                          {activeModule === 'mod1' && <Module1PSC {...makeModuleProps('mod1')} />}
                          {activeModule === 'mod2' && <Module2Resistive {...makeModuleProps('mod2')} />}
                          {activeModule === 'mod3' && <Module3Systematic {...makeModuleProps('mod3')} />}
                          {activeModule === 'mod4' && <Module4Theorems {...makeModuleProps('mod4')} />}
                          {activeModule === 'mod5' && <Module5InitCond {...makeModuleProps('mod5')} />}
                          {activeModule === 'mod6' && (
                            <Module6TransientComplete {...makeModuleProps('mod6')} />
                          )}
                          {activeModule === 'mod7' && <Module7RLCSinusoid {...makeModuleProps('mod7')} />}
                          {activeModule === 'mod8' && <Module8ACPower {...makeModuleProps('mod8')} />}
                        </>
                      )}
                    </>
                  )}

                  {activeCourse?.engine === 'comp-arch-2' && activeCegMeta && (
                    <>
                      <StreakTierBanner
                        meta={activeCegMeta}
                        progress={currentCegModProgress}
                        activeSubjectId={currentCegSubjectId}
                        onSelectSubject={(sId) => handleSelectCegSubject(activeCegModule, sId)}
                        lives={currentCegSubLives}
                        maxLives={MAX_SECTION_LIVES}
                        useEngText={false}
                        justLostLife={justLostLifeMod === activeCegModule}
                        justReset={justResetMod === activeCegModule}
                        justUnlockedBadge={justBadgeMod === activeCegModule}
                      />

                      {currentViewMode === 'lesson' ? (
                        <CegSectionLessonView
                          moduleId={activeCegModule}
                          moduleNumber={activeCegMeta.number}
                          subjectId={currentCegSubjectId}
                          subjectLabel={currentCegSubjectMeta?.label ?? currentCegSubjectId}
                          streak={currentCegSubStreak}
                          onStartPractice={() => handleSetSectionView('practice')}
                        />
                      ) : (
                        <CegPracticeView
                          moduleId={activeCegModule}
                          subjectId={currentCegSubjectId}
                          tier={getDifficultyTier(currentCegSubStreak)}
                          drillTrigger={drillTrigger}
                          onRecordAttempt={(sId, ok) =>
                            handleRecordCegAttempt(activeCegModule, sId, ok)
                          }
                          onNextQuestion={handleNextQuestion}
                        />
                      )}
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
          courseMode={isCegCourse ? 'code-trace' : 'circuit'}
          contextLabel={
            isCegCourse && activeCegMeta
              ? `${activeCegMeta.shortTitle} · Tier ${getDifficultyTier(currentCegSubStreak)}`
              : activeMeta
                ? `${activeMeta.shortTitle} · Tier ${getDifficultyTier(currentSubStreak)}`
                : undefined
          }
          activeNetlist={isCegCourse ? null : activeNetlist}
          activeCode={isCegCourse ? activeCode : null}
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
        open={showToolsDock && calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        defaultTab={isCegCourse ? 'programmer' : 'scientific'}
      />

      <FormulaDrawer
        open={formulasOpen}
        onClose={() => setFormulasOpen(false)}
        courseEngine={activeCourse?.engine}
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
          setScratchPadOpen(true);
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
        progress={progress}
        activeModule={activeModule}
        activeSubjectId={isCegCourse ? currentCegSubjectId : currentSubjectId}
        activeCourseEngine={activeCourse?.engine}
        cegProgress={cegProgress}
        activeCegModule={activeCegModule}
        onResetCurrentSection={handleResetCurrentSection}
        onResetAllProgress={() => {
          if (isCegCourse) {
            setCegProgress(INITIAL_CEG_PROGRESS);
          } else {
            setProgress(INITIAL_PROGRESS);
          }
          setStudyViewMode('practice');
          setJustLostLifeMod(null);
          setJustResetMod(null);
          setJustBadgeMod(null);
          setDrillTrigger((n) => n + 1);
        }}
        updateState={updateState}
        onCheckForUpdates={
          window.desktopAPI?.checkForUpdates
            ? () => {
                setSettingsOpen(false);
                setUpdateModalOpen(true);
                void window.desktopAPI?.checkForUpdates?.();
              }
            : undefined
        }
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
          if (sectionCompleteModal?.courseId === 'ceg-3136') {
            const nextCegMod = next.moduleId as CegModuleId;
            setActiveCourseId('ceg-3136');
            setExamZoneOpen(false);
            setActiveCegModule(nextCegMod);
            setActiveCegSubjectByModule((prev) => ({
              ...prev,
              [nextCegMod]: next.subject.id,
            }));
          } else {
            const nextElgMod = next.moduleId as ModuleId;
            setActiveCourseId('elg-2138');
            setExamZoneOpen(false);
            setActiveModule(nextElgMod);
            setActiveSubjectByModule((prev) => ({
              ...prev,
              [nextElgMod]: next.subject.id,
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
        onCheckAgain={() => {
          void window.desktopAPI?.checkForUpdates?.();
        }}
        onDownload={() => {
          void window.desktopAPI?.downloadUpdate?.();
        }}
        onInstall={() => {
          void window.desktopAPI?.installUpdate?.();
        }}
        onOpenReleasePage={() => {
          void window.desktopAPI?.openReleasePage?.();
        }}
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
