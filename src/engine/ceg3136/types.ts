import type { DifficultyTier, ModuleProgress, ModuleSubjectMeta } from '../types';

export type CegModuleId =
  | 'arch1'
  | 'arch2'
  | 'arch3'
  | 'arch4'
  | 'arch5'
  | 'arch6'
  | 'arch7'
  | 'arch8';

export interface CegModuleMeta {
  id: CegModuleId;
  phase: 1 | 2;
  number: number;
  shortTitle: string;
  title: string;
  lectureRef: string;
  textbookRef: string;
  description: string;
  targetDrills: number;
  badgeName: string;
  badgeSubtitle: string;
  subjects: ModuleSubjectMeta[];
}

export type CegAppProgress = Record<CegModuleId, ModuleProgress>;
export type CegProgress = CegAppProgress;

export interface RegisterFieldSpec {
  name: string;
  highBit: number;
  lowBit: number;
  access: 'rw' | 'r' | 'w' | 'res';
  group?: string;
  color?: 'accent' | 'gold' | 'terracotta' | 'muted';
}

export interface RegisterMapSpec {
  name: string;
  width: 32 | 16 | 8;
  address?: string;
  note?: string;
  fields: RegisterFieldSpec[];
}

export interface MemoryByteEntry {
  address: number;
  value: number;
  label?: string;
}

export interface ArmFlags {
  N: 0 | 1;
  Z: 0 | 1;
  C: 0 | 1;
  V: 0 | 1;
}

export interface ArmTraceStep {
  stepIndex: number;
  lineNumber: number;
  pc: number;
  instruction: string;
  regs: Record<string, number>;
  flags: ArmFlags;
  changedRegs: string[];
  memWrite?: { address: number; value: number; size: 1 | 2 | 4 };
  note?: string;
}

export interface ArmSimOptions {
  initialRegs?: Record<string, number>;
  initialFlags?: Partial<ArmFlags>;
  initialMemory?: Record<number, number>;
  initialWords?: Record<number, number>;
  endianness?: 'little' | 'big';
  maxSteps?: number;
  entryLabel?: string;
  initialSp?: number;
}

export interface ArmSimResult {
  ok: boolean;
  error?: string;
  regs: Record<string, number>;
  flags: ArmFlags;
  memory: Record<number, number>;
  steps: ArmTraceStep[];
  haltedReason: 'end' | 'bx-lr' | 'pop-pc' | 'max-steps' | 'error';
  stepCount: number;
}

export interface CGraderTestCase {
  name: string;
  args?: unknown[];
  initialGlobals?: Record<string, number>;
  structGlobals?: Record<string, Record<string, number>>;
  arrayArgIndex?: number;
  stringArgIndex?: number;
  expectedReturn?: number;
  expectedGlobals?: Record<string, number>;
  expectedStructGlobals?: Record<string, Record<string, number>>;
  preserveMasks?: Array<{
    globalName?: string;
    structName?: string;
    fieldName?: string;
    mask: number;
    label: string;
  }>;
  expectedArray?: number[];
  expectedString?: string;
  enums?: Record<string, number>;
}

export interface ArmGraderTestCase {
  name: string;
  initialRegs?: Record<string, number>;
  initialFlags?: Partial<ArmFlags>;
  initialMemory?: Record<number, number>;
  initialWords?: Record<number, number>;
  initialArray?: { ptrReg: string; baseAddr: number; values: number[] };
  initialString?: { ptrReg: string; baseAddr: number; text: string };
  endianness?: 'little' | 'big';
  expectedRegs?: Record<string, number>;
  expectedFlags?: Partial<ArmFlags>;
  expectedMemory?: Record<number, number>;
  expectedWords?: Record<number, number>;
  expectedArray?: { baseAddr: number; values: number[] };
  expectedString?: { baseAddr: number; text: string };
}

export interface CodeTestCaseResult {
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  diagnostic?: string;
}

export interface CodeGradeResult {
  passed: boolean;
  passedCount: number;
  totalCount: number;
  compileError?: string;
  aapcsPassed?: boolean;
  aapcsNote?: string;
  results: CodeTestCaseResult[];
}

export interface CodeSnippetSpec {
  language: 'c' | 'arm';
  code: string;
  title?: string;
}

export interface CegMcqQuestion {
  kind: 'mcq';
  id: string;
  moduleId: CegModuleId;
  subjectId: string;
  tier: DifficultyTier;
  topicTag: string;
  prompt: string;
  codeBlock?: CodeSnippetSpec;
  registerMap?: RegisterMapSpec;
  memoryTable?: { endianness: 'little' | 'big'; entries: MemoryByteEntry[] };
  options: Array<{ id: string; label: string; code?: string }>;
  correctId: string;
  explanation: string;
  optionNotes?: Record<string, string>;
  hint: string;
}

export interface CegTraceFieldSpec {
  id: string;
  label: string;
  kind: 'hex32' | 'hex8' | 'dec' | 'text';
  expected: string;
  placeholder?: string;
}

export interface CegTraceQuestion {
  kind: 'trace';
  id: string;
  moduleId: CegModuleId;
  subjectId: string;
  tier: DifficultyTier;
  topicTag: string;
  prompt: string;
  codeBlock: CodeSnippetSpec;
  endianness?: 'little' | 'big';
  initialRegs?: Record<string, number>;
  initialMemory?: MemoryByteEntry[];
  initialArray?: number[];
  fields: CegTraceFieldSpec[];
  askFlags?: { expected: ArmFlags };
  explanation: string;
  solutionSteps: string[];
  hint: string;
}

export interface CegCodingQuestion {
  kind: 'code';
  id: string;
  moduleId: CegModuleId;
  subjectId: string;
  tier: DifficultyTier;
  topicTag: string;
  title: string;
  prompt: string;
  language: 'c' | 'arm';
  registerMap?: RegisterMapSpec;
  disassemblyRef?: string;
  starterCode: string;
  functionName: string;
  testMode: 'c-driver' | 'c-array' | 'c-string' | 'c-pure' | 'arm-subroutine';
  cTests?: CGraderTestCase[];
  armTests?: ArmGraderTestCase[];
  aapcsCheck?: boolean;
  modelSolution: string;
  explanation: string;
  solutionSteps: string[];
  hint: string;
}

export type CegPracticeQuestion = CegMcqQuestion | CegTraceQuestion | CegCodingQuestion;
export type CegQuestionModeFilter = 'all' | 'mcq' | 'trace' | 'code';

export interface CegReadingSection {
  heading: string;
  paragraphs: string[];
  codeBlock?: CodeSnippetSpec;
  registerMap?: RegisterMapSpec;
  formula?: { label: string; tex: string; note?: string };
  callout?: string;
}

export interface CegWalkthroughFrame {
  id: string;
  stepLabel: string;
  badge: string;
  caption: string;
  codeBlock?: CodeSnippetSpec;
  highlightLine?: number;
  regs?: Record<string, string>;
  flags?: ArmFlags;
  registerMap?: RegisterMapSpec;
  memory?: MemoryByteEntry[];
  formulaTex?: string;
}

export interface CegSectionLesson {
  moduleId: CegModuleId;
  subjectId: string;
  title: string;
  subtitle: string;
  textbookRef: string;
  summary: string;
  readingSections: CegReadingSection[];
  referenceTable?: {
    title: string;
    columns: string[];
    rows: string[][];
  };
  keyFormulas: Array<{ label: string; tex: string; note?: string }>;
  methodSteps: string[];
  commonPitfalls: string[];
  walkthroughTitle: string;
  walkthroughSubtitle: string;
  walkthroughFrames: CegWalkthroughFrame[];
}

export type CegExampleTier = 1 | 2 | 3;

export interface CegWorkedExample {
  tier: CegExampleTier;
  title: string;
  prompt: string;
  givenSummary?: string;
  codeBlock?: CodeSnippetSpec;
  registerMap?: RegisterMapSpec;
  solutionSteps: string[];
  finalAnswer: string;
}

export interface CegGuidedStep {
  id: string;
  kind: 'choice' | 'text';
  prompt: string;
  hint: string;
  explanation: string;
  options?: Array<{ id: string; label: string }>;
  correctOptionId?: string;
  expectedValue?: string;
  acceptFormat?: 'hex' | 'dec' | 'text';
  placeholder?: string;
}

export interface CegGuidedExercise {
  title: string;
  prompt: string;
  codeBlock?: CodeSnippetSpec;
  registerMap?: RegisterMapSpec;
  steps: CegGuidedStep[];
}

export interface ActiveCodeContextData {
  title: string;
  language: 'arm' | 'c';
  code: string;
  initialRegs?: Record<string, number>;
  initialMemory?: MemoryByteEntry[];
  endianness?: 'little' | 'big';
  allowAutoStep: boolean;
}
