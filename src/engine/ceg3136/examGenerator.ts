import { gradeArmSubroutine } from './armSimulator';
import { gradeCCode } from './cGrader';
import { parseNumericToken } from './curriculum';
import {
  CEG_CODING_PROBLEMS,
  genAdcCalcMcq,
  genAddressingMcq,
  genArmFlagAndRegTrace,
  genDisasmArrayTrace,
  genIeee754Mcq,
  genLedCircuitMcq,
  genMemoryEndianTrace,
  genNvicIserMcq,
  genNzcvFlagMcq,
  genPwmMathMcq,
  genQFormatMcq,
  genStringLengthMcq,
  genSysTickMcq,
  genUartBrrMcq,
} from './generators';
import { CEG_MCQ_BANK } from './mcqBank';
import type {
  ArmFlags,
  CegCodingQuestion,
  CegMcqQuestion,
  CegPracticeQuestion,
  CegTraceQuestion,
  CodeGradeResult,
} from './types';

export type CegExamPresetId =
  | 'ceg-midterm'
  | 'ceg-final'
  | 'ceg-mcq-blitz'
  | 'ceg-code-practical';

export interface CegExamPreset {
  id: CegExamPresetId;
  title: string;
  subtitle: string;
  coverage: string;
  durationMinutes: number;
  questionCount: number;
  totalPoints: number;
}

export const CEG_EXAM_PRESETS: CegExamPreset[] = [
  {
    id: 'ceg-midterm',
    title: 'CEG 3136 Midterm Exam',
    subtitle: '90-min format: Short Answers (MCQs) + Long Answers (Disassembly & Register Driver)',
    coverage: 'Mod 1–4: Data Formats, MCU/GPIO/LEDs, ARM T32 ISA, Endianness, AAPCS & Bitfields',
    durationMinutes: 90,
    questionCount: 22,
    totalPoints: 60,
  },
  {
    id: 'ceg-final',
    title: 'CEG 3136 Final Exam',
    subtitle: '180-min comprehensive: 30 MCQs + 4 Long-Answer Coding & Trace Problems',
    coverage: 'All 8 Modules: Mod 1–4 + Interrupts/NVIC, DMA/SysTick, PWM Timers, ADC/DAC & Serial',
    durationMinutes: 180,
    questionCount: 34,
    totalPoints: 100,
  },
  {
    id: 'ceg-mcq-blitz',
    title: 'MCQ Rapid Review',
    subtitle: '15 mixed-module multiple-choice drills across Lectures 2–18',
    coverage: 'Balanced conceptual & calculation MCQs from all 8 modules',
    durationMinutes: 20,
    questionCount: 15,
    totalPoints: 15,
  },
  {
    id: 'ceg-code-practical',
    title: 'Coding & Assembly Trace Practical',
    subtitle: '4 hands-on C driver, ARM T32 subroutine, and memory/flag trace problems',
    coverage: 'Bitfield Register Drivers, Disassembly->C, ARM AAPCS & Memory Tracing',
    durationMinutes: 45,
    questionCount: 4,
    totalPoints: 40,
  },
];

export interface CegExamQuestionItem {
  number: number;
  points: number;
  question: CegPracticeQuestion;
}

export interface GeneratedCegExam {
  id: string;
  presetId: CegExamPresetId;
  title: string;
  durationMinutes: number;
  totalPoints: number;
  questions: CegExamQuestionItem[];
}

export interface CegExamAnswerMap {
  mcqChoice?: string;
  traceFields?: Record<string, string>;
  traceFlags?: ArmFlags;
  codeText?: string;
}

export interface CegExamQuestionGrade {
  questionNumber: number;
  questionId: string;
  kind: CegPracticeQuestion['kind'];
  pointsPossible: number;
  pointsEarned: number;
  correct: boolean;
  summary: string;
  codeResult?: CodeGradeResult;
}

export interface CegExamGradeReport {
  id: string;
  presetId: CegExamPresetId;
  examTitle: string;
  earnedPoints: number;
  totalPoints: number;
  percent: number;
  letterGrade: string;
  elapsedSeconds: number;
  submittedAt: number;
  questionGrades: CegExamQuestionGrade[];
}

export interface CegExamHistoryEntry {
  id: string;
  presetId: CegExamPresetId;
  title: string;
  earnedPoints: number;
  totalPoints: number;
  percent: number;
  letterGrade: string;
  elapsedSeconds: number;
  submittedAt: number;
}

const CEG_EXAM_HISTORY_KEY = 'skewl_ceg3136_exam_history_v1';

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function letterFromPercent(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 85) return 'A';
  if (pct >= 80) return 'A-';
  if (pct >= 75) return 'B+';
  if (pct >= 70) return 'B';
  if (pct >= 65) return 'C+';
  if (pct >= 60) return 'C';
  if (pct >= 55) return 'D+';
  if (pct >= 50) return 'D';
  return 'F';
}

function buildMcqPool(modules: string[], count: number): CegMcqQuestion[] {
  const modSet = new Set(modules);
  const statics = shuffle(CEG_MCQ_BANK.filter((q) => modSet.has(q.moduleId)));
  const paramGenerators: Array<() => CegMcqQuestion> = [];
  if (modSet.has('arch1')) {
    paramGenerators.push(
      () => genQFormatMcq(3),
      () => genIeee754Mcq(3),
      () => genStringLengthMcq(3),
    );
  }
  if (modSet.has('arch2')) {
    paramGenerators.push(() => genLedCircuitMcq(3));
  }
  if (modSet.has('arch3')) {
    paramGenerators.push(() => genNzcvFlagMcq(3), () => genAddressingMcq(3));
  }
  if (modSet.has('arch5')) {
    paramGenerators.push(() => genNvicIserMcq(3));
  }
  if (modSet.has('arch6')) {
    paramGenerators.push(() => genSysTickMcq(3));
  }
  if (modSet.has('arch7')) {
    paramGenerators.push(() => genPwmMathMcq(3));
  }
  if (modSet.has('arch8')) {
    paramGenerators.push(() => genAdcCalcMcq(3), () => genUartBrrMcq(3));
  }

  const chosen: CegMcqQuestion[] = [];
  const paramCount = Math.min(Math.floor(count * 0.4), paramGenerators.length * 2);
  for (let i = 0; i < paramCount && paramGenerators.length > 0; i++) {
    chosen.push(paramGenerators[i % paramGenerators.length]());
  }
  for (const q of statics) {
    if (chosen.length >= count) break;
    chosen.push(q);
  }
  while (chosen.length < count && paramGenerators.length > 0) {
    chosen.push(paramGenerators[chosen.length % paramGenerators.length]());
  }
  return shuffle(chosen).slice(0, count);
}

function pickCodingByIds(ids: string[]): CegCodingQuestion[] {
  return ids
    .map((id) => CEG_CODING_PROBLEMS.find((q) => q.id === id))
    .filter((q): q is CegCodingQuestion => Boolean(q));
}

export function generateCegExam(presetId: CegExamPresetId): GeneratedCegExam {
  const preset = CEG_EXAM_PRESETS.find((p) => p.id === presetId) ?? CEG_EXAM_PRESETS[0];
  const items: CegExamQuestionItem[] = [];
  let qNum = 1;

  if (presetId === 'ceg-midterm') {
    const mcqs = buildMcqPool(['arch1', 'arch2', 'arch3', 'arch4'], 20);
    for (const q of mcqs) {
      items.push({ number: qNum++, points: 2, question: q });
    }
    // Long Q-A style disassembly trace + Long Q-B register driver coding
    items.push({ number: qNum++, points: 10, question: genDisasmArrayTrace(4) });
    const driver = pickCodingByIds(['code-magcon-setbias', 'code-rgb-led', 'code-gpio-moder'])[
      Math.floor(Math.random() * 2)
    ];
    items.push({ number: qNum++, points: 10, question: driver });
  } else if (presetId === 'ceg-final') {
    const mcqs = buildMcqPool(
      ['arch1', 'arch2', 'arch3', 'arch4', 'arch5', 'arch6', 'arch7', 'arch8'],
      30,
    );
    for (const q of mcqs) {
      items.push({ number: qNum++, points: 2, question: q });
    }
    const longCodes = [
      pickCodingByIds(['code-midterm-arr-c', 'code-disasm-count-above'])[
        Math.floor(Math.random() * 2)
      ],
      pickCodingByIds(['code-magcon-setbias', 'code-rgb-led'])[Math.floor(Math.random() * 2)],
      pickCodingByIds(['code-isr-tim4', 'code-isr-exti3'])[Math.floor(Math.random() * 2)],
    ];
    for (const cq of longCodes) {
      items.push({ number: qNum++, points: 10, question: cq });
    }
    items.push({ number: qNum++, points: 10, question: genMemoryEndianTrace(4) });
  } else if (presetId === 'ceg-mcq-blitz') {
    const mcqs = buildMcqPool(
      ['arch1', 'arch2', 'arch3', 'arch4', 'arch5', 'arch6', 'arch7', 'arch8'],
      15,
    );
    for (const q of mcqs) {
      items.push({ number: qNum++, points: 1, question: q });
    }
  } else {
    const code1 = pickCodingByIds(['code-magcon-setbias', 'code-magcon-getflux'])[0];
    const code2 = pickCodingByIds(['code-midterm-arr-c', 'code-c-toupper'])[
      Math.floor(Math.random() * 2)
    ];
    const code3 = pickCodingByIds(['code-arm-sum-array', 'code-arm-fix-strcpy'])[
      Math.floor(Math.random() * 2)
    ];
    items.push({ number: qNum++, points: 10, question: code1 });
    items.push({ number: qNum++, points: 10, question: code2 });
    items.push({ number: qNum++, points: 10, question: code3 });
    items.push({ number: qNum++, points: 10, question: genArmFlagAndRegTrace(4) });
  }

  return {
    id: `ceg-exam-${Date.now()}`,
    presetId,
    title: preset.title,
    durationMinutes: preset.durationMinutes,
    totalPoints: items.reduce((s, it) => s + it.points, 0),
    questions: items,
  };
}

export function normalizeTraceAnswer(raw: string, kind: CegTraceQuestion['fields'][number]['kind']): string {
  const t = raw.trim();
  if (!t) return '';
  if (kind === 'hex32' || kind === 'hex8') {
    const cleanHex = t.replace(/^0x/i, '').replace(/_/g, '').toUpperCase();
    if (!/^[0-9A-F]+$/.test(cleanHex)) return t.toUpperCase();
    const width = kind === 'hex32' ? 8 : 2;
    return `0x${cleanHex.padStart(width, '0')}`;
  }
  if (kind === 'dec') {
    const parsed = parseNumericToken(t);
    return parsed !== null ? String(parsed) : t;
  }
  return t.toUpperCase();
}

export function gradeCegTraceQuestion(
  q: CegTraceQuestion,
  fieldInputs: Record<string, string>,
  flagInput?: ArmFlags,
): { correct: boolean; correctFields: number; totalChecks: number; details: string[] } {
  let correctCount = 0;
  let totalChecks = q.fields.length + (q.askFlags ? 4 : 0);
  const details: string[] = [];

  for (const f of q.fields) {
    const normUser = normalizeTraceAnswer(fieldInputs[f.id] ?? '', f.kind);
    const normExp = normalizeTraceAnswer(f.expected, f.kind);
    const ok = normUser !== '' && normUser === normExp;
    if (ok) correctCount++;
    details.push(`${f.label}: yours ${normUser || '—'} | key ${normExp}`);
  }

  if (q.askFlags) {
    const fAns = flagInput ?? { N: 0, Z: 0, C: 0, V: 0 };
    for (const k of ['N', 'Z', 'C', 'V'] as const) {
      if (fAns[k] === q.askFlags.expected[k]) correctCount++;
    }
    details.push(
      `Flags: yours N=${fAns.N},Z=${fAns.Z},C=${fAns.C},V=${fAns.V} | key N=${q.askFlags.expected.N},Z=${q.askFlags.expected.Z},C=${q.askFlags.expected.C},V=${q.askFlags.expected.V}`,
    );
  }

  return {
    correct: totalChecks > 0 && correctCount === totalChecks,
    correctFields: correctCount,
    totalChecks,
    details,
  };
}

export function gradeCegExam(
  exam: GeneratedCegExam,
  answers: Record<string, CegExamAnswerMap>,
  elapsedSeconds: number,
): CegExamGradeReport {
  const questionGrades: CegExamQuestionGrade[] = [];
  let earnedPoints = 0;

  for (const item of exam.questions) {
    const q = item.question;
    const ans = answers[q.id] ?? {};

    if (q.kind === 'mcq') {
      const ok = ans.mcqChoice === q.correctId;
      const pts = ok ? item.points : 0;
      earnedPoints += pts;
      questionGrades.push({
        questionNumber: item.number,
        questionId: q.id,
        kind: 'mcq',
        pointsPossible: item.points,
        pointsEarned: pts,
        correct: ok,
        summary: ok
          ? `Correct (${q.correctId.toUpperCase()})`
          : `Selected ${ans.mcqChoice ? ans.mcqChoice.toUpperCase() : '—'}, Key: ${q.correctId.toUpperCase()}`,
      });
    } else if (q.kind === 'trace') {
      const res = gradeCegTraceQuestion(q, ans.traceFields ?? {}, ans.traceFlags);
      const pts =
        res.totalChecks > 0
          ? Math.round((res.correctFields / res.totalChecks) * item.points * 10) / 10
          : 0;
      earnedPoints += pts;
      questionGrades.push({
        questionNumber: item.number,
        questionId: q.id,
        kind: 'trace',
        pointsPossible: item.points,
        pointsEarned: pts,
        correct: res.correct,
        summary: `${res.correctFields}/${res.totalChecks} trace fields correct`,
      });
    } else {
      const code = ans.codeText ?? q.starterCode;
      const gradeRes =
        q.language === 'arm'
          ? gradeArmSubroutine(code, q.armTests ?? [], Boolean(q.aapcsCheck))
          : gradeCCode(code, q);
      const pts =
        gradeRes.totalCount > 0 && !gradeRes.compileError
          ? Math.round((gradeRes.passedCount / gradeRes.totalCount) * item.points * 10) / 10
          : 0;
      earnedPoints += pts;
      questionGrades.push({
        questionNumber: item.number,
        questionId: q.id,
        kind: 'code',
        pointsPossible: item.points,
        pointsEarned: pts,
        correct: gradeRes.passed,
        summary: gradeRes.compileError
          ? `Error: ${gradeRes.compileError}`
          : `${gradeRes.passedCount}/${gradeRes.totalCount} tests passed`,
        codeResult: gradeRes,
      });
    }
  }

  earnedPoints = Math.round(earnedPoints * 10) / 10;
  const percent = exam.totalPoints > 0 ? Math.round((earnedPoints / exam.totalPoints) * 100) : 0;

  return {
    id: `ceg-rep-${Date.now()}`,
    presetId: exam.presetId,
    examTitle: exam.title,
    earnedPoints,
    totalPoints: exam.totalPoints,
    percent,
    letterGrade: letterFromPercent(percent),
    elapsedSeconds,
    submittedAt: Date.now(),
    questionGrades,
  };
}

export function loadCegExamHistory(): CegExamHistoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CEG_EXAM_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCegExamHistoryEntry(report: CegExamGradeReport): CegExamHistoryEntry[] {
  const entry: CegExamHistoryEntry = {
    id: report.id,
    presetId: report.presetId,
    title: report.examTitle,
    earnedPoints: report.earnedPoints,
    totalPoints: report.totalPoints,
    percent: report.percent,
    letterGrade: report.letterGrade,
    elapsedSeconds: report.elapsedSeconds,
    submittedAt: report.submittedAt,
  };
  const next = [entry, ...loadCegExamHistory()].slice(0, 20);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(CEG_EXAM_HISTORY_KEY, JSON.stringify(next));
  }
  return next;
}
