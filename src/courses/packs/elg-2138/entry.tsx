import './pack.css';
import { CURRICULUM_MODULES, INITIAL_PROGRESS } from '../../../engine/curriculum';
import type { ModuleId, ModuleProgress } from '../../../engine/types';
import { Module1PSC } from '../../../components/modules/Module1PSC';
import { Module2Resistive } from '../../../components/modules/Module2Resistive';
import { Module3Systematic } from '../../../components/modules/Module3Systematic';
import { Module4Theorems } from '../../../components/modules/Module4Theorems';
import { Module5InitCond } from '../../../components/modules/Module5InitCond';
import { Module6TransientComplete } from '../../../components/modules/Module6TransientComplete';
import { Module7RLCSinusoid } from '../../../components/modules/Module7RLCSinusoid';
import { Module8ACPower } from '../../../components/modules/Module8ACPower';
import { SectionLessonView } from '../../../components/common/SectionLessonView';
import { ExamZoneView } from '../../../components/common/ExamZoneView';
import type {
  CourseModuleMeta,
  CoursePackManifest,
  CoursePackPlugin,
} from '../../coursePackTypes';
import { ElgCompendium } from './ElgCompendium';

const modules: CourseModuleMeta[] = CURRICULUM_MODULES.map((m) => ({
  id: m.id,
  number: m.number,
  phase: m.phase,
  shortTitle: m.shortTitle,
  title: m.title,
  subtitleRef: m.weekRef,
  description: m.description,
  targetDrills: m.targetDrills,
  badgeName: m.badgeName,
  badgeSubtitle: m.badgeSubtitle,
  subjects: m.subjects,
}));

const manifest: CoursePackManifest = {
  id: 'elg-2138',
  code: 'ELG 2138',
  title: 'Circuit Theory I',
  subtitle: 'Dorf & Svoboda · 6 Interactive Trainers',
  description:
    'Parametric DC/AC MNA solver, Passive Sign Convention rapid trainer, Supernode/Supermesh Lasso, Thévenin Sandbox, Switch Time-Machine, and AC Phasor Lab.',
  accentHex: '#e05a47',
  version: '1.0.0',
  bundleFile: 'packs/elg-2138.js',
  sha256: '',
  sizeBytes: 0,
  storageProgressKey: 'skewl_elg2138_progress_v3',
  examHistoryKey: 'skewl_exam_history_v1',
  scratchpadMode: 'circuit',
  calculatorDefaultTab: 'scientific',
  examSubtitle: 'Midterm · Final · Mini-Exams',
  compendiumTitle: 'Formula Compendium',
  compendiumSubtitle: 'Mod 1–8 equations & laws',
  openButtonLabel: 'Open Interactive Trainers',
  useEngTextInBanner: true,
  tags: ['Electrical Engineering', 'Circuits', 'DC/AC', 'uOttawa'],
  moduleCount: modules.length,
};

const plugin: CoursePackPlugin = {
  id: manifest.id,
  manifest,
  modules,
  phases: [
    { phase: 1, label: 'Chapter I · DC & Theorems (1–4)' },
    { phase: 2, label: 'Chapter II · Storage & AC (5–8)' },
  ],
  defaultActiveSubjects: {
    mod1: 'psc',
    mod2: 'circuits',
    mod3: 'nodal-standard',
    mod4: 'superposition',
    mod5: 'lc-basic',
    mod6: 'RC',
    mod7: 'phasor-rlc',
    mod8: 'ac-power',
  },
  createInitialProgress: () =>
    structuredClone(INITIAL_PROGRESS) as unknown as Record<string, ModuleProgress>,
  renderLesson: ({ moduleId, moduleNumber, subjectId, subjectLabel, streak, onStartPractice }) => (
    <SectionLessonView
      moduleId={moduleId as ModuleId}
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
    streak,
    tier,
    lives,
    maxLives,
    subStreaks,
    drillTrigger,
    onSelectSubject,
    onRecordAttempt,
    onNextQuestion,
  }) => {
    const props = {
      drillTrigger,
      streak,
      tier,
      lives,
      maxLives,
      activeSubject: subjectId,
      subStreaks,
      onSelectSubject,
      onRecordAttempt,
      onNextQuestion,
    };
    switch (moduleId as ModuleId) {
      case 'mod1':
        return <Module1PSC {...props} />;
      case 'mod2':
        return <Module2Resistive {...props} />;
      case 'mod3':
        return <Module3Systematic {...props} />;
      case 'mod4':
        return <Module4Theorems {...props} />;
      case 'mod5':
        return <Module5InitCond {...props} />;
      case 'mod6':
        return <Module6TransientComplete {...props} />;
      case 'mod7':
        return <Module7RLCSinusoid {...props} />;
      case 'mod8':
        return <Module8ACPower {...props} />;
      default:
        return <Module1PSC {...props} />;
    }
  },
  renderExamZone: ({ onExit }) => <ExamZoneView onExit={onExit} />,
  renderCompendium: () => <ElgCompendium />,
};

export default plugin;
