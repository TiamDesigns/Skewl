import type { ReactNode } from 'react';
import type { DifficultyTier, ModuleProgress } from '../engine/types';

export interface CourseModuleSubjectMeta {
  id: string;
  label: string;
}

export interface CourseModuleMeta {
  id: string;
  number: number;
  phase: 1 | 2;
  shortTitle: string;
  title: string;
  subtitleRef: string;
  description: string;
  targetDrills: number;
  badgeName: string;
  badgeSubtitle: string;
  subjects: CourseModuleSubjectMeta[];
}

export interface CoursePhaseMeta {
  phase: 1 | 2;
  label: string;
}

export interface CoursePackManifest {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  accentHex: string;
  version: string;
  bundleFile: string;
  sha256: string;
  sizeBytes: number;
  storageProgressKey: string;
  examHistoryKey?: string;
  scratchpadMode: 'circuit' | 'code-trace';
  calculatorDefaultTab: 'scientific' | 'programmer';
  examSubtitle: string;
  compendiumTitle: string;
  compendiumSubtitle: string;
  openButtonLabel: string;
  useEngTextInBanner?: boolean;
  tags?: string[];
  moduleCount: number;
}

export interface CourseCatalog {
  schemaVersion: 1;
  generatedAt: string;
  baseUrl: string;
  courses: CoursePackManifest[];
}

export interface InstalledCourseRecord {
  manifest: CoursePackManifest;
  installedAt: number;
  sha256: string;
}

export interface CourseLessonRenderProps {
  moduleId: string;
  moduleNumber: number;
  subjectId: string;
  subjectLabel: string;
  streak: number;
  onStartPractice: () => void;
}

export interface CoursePracticeRenderProps {
  moduleId: string;
  subjectId: string;
  streak: number;
  tier: DifficultyTier;
  lives: number;
  maxLives: number;
  subStreaks: Record<string, number>;
  drillTrigger: number;
  onSelectSubject: (subjectId: string) => void;
  onRecordAttempt: (subjectId: string, correct: boolean) => void;
  onNextQuestion: () => void;
}

export interface CoursePackPlugin {
  id: string;
  manifest: CoursePackManifest;
  modules: CourseModuleMeta[];
  phases: CoursePhaseMeta[];
  defaultActiveSubjects: Record<string, string>;
  createInitialProgress: () => Record<string, ModuleProgress>;
  renderLesson: (props: CourseLessonRenderProps) => ReactNode;
  renderPractice: (props: CoursePracticeRenderProps) => ReactNode;
  renderExamZone: (props: { onExit: () => void }) => ReactNode;
  renderCompendium: () => ReactNode;
  __css?: string;
}
