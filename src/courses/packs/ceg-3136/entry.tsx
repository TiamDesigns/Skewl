import './pack.css';
import {
  CEG_CURRICULUM_MODULES,
  DEFAULT_CEG_ACTIVE_SUBJECTS,
  INITIAL_CEG_PROGRESS,
} from '../../../engine/ceg3136/curriculum';
import type { CegModuleId } from '../../../engine/ceg3136/types';
import type { ModuleProgress } from '../../../engine/types';
import { CegSectionLessonView } from '../../../components/ceg3136/CegSectionLessonView';
import { CegPracticeView } from '../../../components/ceg3136/CegPracticeView';
import { CegExamZoneView } from '../../../components/ceg3136/CegExamZoneView';
import type {
  CourseModuleMeta,
  CoursePackManifest,
  CoursePackPlugin,
} from '../../coursePackTypes';
import { CegCompendium } from './CegCompendium';

const modules: CourseModuleMeta[] = CEG_CURRICULUM_MODULES.map((m) => ({
  id: m.id,
  number: m.number,
  phase: m.phase,
  shortTitle: m.shortTitle,
  title: m.title,
  subtitleRef: m.lectureRef,
  description: m.description,
  targetDrills: m.targetDrills,
  badgeName: m.badgeName,
  badgeSubtitle: m.badgeSubtitle,
  subjects: m.subjects,
}));

const manifest: CoursePackManifest = {
  id: 'ceg-3136',
  code: 'CEG 3136',
  title: 'Computer Architecture II',
  subtitle: 'Yifeng Zhu 4th Ed. · ARM Cortex-M & Embedded C Studio',
  description:
    'Fixed-point Q-format & IEEE 754, C99 bitfield register drivers, ARM Cortex-M T32 ISA & NZCV flags, AAPCS stack frames, disassembly-to-C, NVIC/EXTI ISRs, DMA, SysTick/Timers, ADC & serial buses.',
  accentHex: '#2563eb',
  version: '1.0.0',
  bundleFile: 'packs/ceg-3136.js',
  sha256: '',
  sizeBytes: 0,
  storageProgressKey: 'skewl_ceg3136_progress_v1',
  examHistoryKey: 'skewl_ceg3136_exam_history_v1',
  scratchpadMode: 'code-trace',
  calculatorDefaultTab: 'programmer',
  examSubtitle: 'Midterm · Final · Code & MCQ Blitz',
  compendiumTitle: 'Architecture Compendium',
  compendiumSubtitle: 'Mod 1–8 C, ISA & registers',
  openButtonLabel: 'Open Architecture Studio',
  useEngTextInBanner: false,
  tags: ['Computer Engineering', 'ARM Cortex-M', 'Embedded C', 'uOttawa'],
  moduleCount: modules.length,
};

const plugin: CoursePackPlugin = {
  id: manifest.id,
  manifest,
  modules,
  phases: [
    { phase: 1, label: 'Chapter I · Core ISA & C (1–4)' },
    { phase: 2, label: 'Chapter II · Peripherals & I/O (5–8)' },
  ],
  defaultActiveSubjects: { ...DEFAULT_CEG_ACTIVE_SUBJECTS },
  createInitialProgress: () =>
    structuredClone(INITIAL_CEG_PROGRESS) as unknown as Record<string, ModuleProgress>,
  renderLesson: ({ moduleId, moduleNumber, subjectId, subjectLabel, streak, onStartPractice }) => (
    <CegSectionLessonView
      moduleId={moduleId as CegModuleId}
      moduleNumber={moduleNumber}
      subjectId={subjectId}
      subjectLabel={subjectLabel}
      streak={streak}
      onStartPractice={onStartPractice}
    />
  ),
  renderPractice: ({
    moduleId,
    subjectId,
    tier,
    drillTrigger,
    onRecordAttempt,
    onNextQuestion,
  }) => (
    <CegPracticeView
      moduleId={moduleId as CegModuleId}
      subjectId={subjectId}
      tier={tier}
      drillTrigger={drillTrigger}
      onRecordAttempt={onRecordAttempt}
      onNextQuestion={onNextQuestion}
    />
  ),
  renderExamZone: ({ onExit }) => <CegExamZoneView onExit={onExit} />,
  renderCompendium: () => <CegCompendium />,
};

export default plugin;
