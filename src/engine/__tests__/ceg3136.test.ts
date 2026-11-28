import { describe, expect, it } from 'vitest';
import { BUILTIN_COURSES } from '../../courses/registry';
import {
  ALL_CEG_MOD_IDS,
  CEG_CURRICULUM_MODULES,
  INITIAL_CEG_PROGRESS,
  getAllCegSectionsOrdered,
  getCegModuleSubjectCompletion,
  getNextCegSection,
} from '../ceg3136/curriculum';
import { gradeArmSubroutine, simulateArmCode } from '../ceg3136/armSimulator';
import { gradeCCode } from '../ceg3136/cGrader';
import { CEG_MCQ_BANK } from '../ceg3136/mcqBank';
import {
  CEG_CODING_PROBLEMS,
  genDisasmArrayTrace,
  generateCegPracticeQuestion,
} from '../ceg3136/generators';
import {
  generateCegGuidedExercise,
  generateCegSectionExample,
  getCegSectionLesson,
} from '../ceg3136/lessons';
import {
  CEG_EXAM_PRESETS,
  generateCegExam,
  gradeCegExam,
  gradeCegTraceQuestion,
  type CegExamAnswerMap,
} from '../ceg3136/examGenerator';
import { INITIAL_PROGRESS } from '../curriculum';
import { generateBalancedStudyPlan, getCourseTopicOptions } from '../studyPlanner';

describe('CEG 3136 ARM Cortex-M T32 Simulator & Grader', () => {
  it('computes ADDS/SUBS/CMP NZCV flags accurately (carry=no-borrow, signed overflow V)', () => {
    const subNoBorrow = simulateArmCode(`
      MOV R0, #10
      MOV R1, #3
      SUBS R2, R0, R1
    `);
    expect(subNoBorrow.ok).toBe(true);
    expect(subNoBorrow.regs.R2).toBe(7);
    expect(subNoBorrow.flags).toEqual({ N: 0, Z: 0, C: 1, V: 0 });

    const addSignedOverflow = simulateArmCode(`
      MOV R0, #0x7FFFFFFF
      MOV R1, #1
      ADDS R2, R0, R1
    `);
    expect(addSignedOverflow.ok).toBe(true);
    expect(addSignedOverflow.regs.R2 >>> 0).toBe(0x80000000);
    expect(addSignedOverflow.flags).toEqual({ N: 1, Z: 0, C: 0, V: 1 });

    const shiftCarry = simulateArmCode(`
      MOV R0, #0x80000040
      LSLS R1, R0, #1
    `);
    expect(shiftCarry.ok).toBe(true);
    expect(shiftCarry.regs.R1 >>> 0).toBe(0x00000080);
    expect(shiftCarry.flags.C).toBe(1);
    expect(shiftCarry.flags.N).toBe(0);
  });

  it('handles ASR sign extension, pre/post-indexed addressing, and Big-Endian STR (Tut 9 Q9)', () => {
    const asr = simulateArmCode(`
      MOV R0, #0xFFFFFFF0
      ASRS R1, R0, #2
    `);
    expect(asr.ok).toBe(true);
    expect(asr.regs.R1 | 0).toBe(-4);
    expect(asr.flags.N).toBe(1);
    expect(asr.flags.C).toBe(0);

    const bigEndian = simulateArmCode(
      `
      MOV R0, #0x12345678
      MOV R1, #0x20000000
      STR R0, [R1]
      `,
      { endianness: 'big' },
    );
    expect(bigEndian.ok).toBe(true);
    expect(bigEndian.memory[0x20000000]).toBe(0x12);
    expect(bigEndian.memory[0x20000001]).toBe(0x34);
    expect(bigEndian.memory[0x20000002]).toBe(0x56);
    expect(bigEndian.memory[0x20000003]).toBe(0x78);

    const indexing = simulateArmCode(
      `
      LDR R2, [R0, #4]!
      LDR R3, [R0], #4
      `,
      {
        initialRegs: { R0: 0x20000000 },
        initialWords: {
          0x20000000: 0x11111111,
          0x20000004: 0x22222222,
          0x20000008: 0x33333333,
        },
      },
    );
    expect(indexing.ok).toBe(true);
    expect(indexing.regs.R2).toBe(0x22222222);
    expect(indexing.regs.R3).toBe(0x22222222);
    expect(indexing.regs.R0).toBe(0x20000008);
  });

  it('executes IT/ITE conditional blocks and PUSH/POP full-descending stack order', () => {
    const itTrue = simulateArmCode(
      `
      CMP R0, R1
      ITE GT
      MOVGT R2, #100
      MOVLE R2, #200
      `,
      { initialRegs: { R0: 15, R1: 4 } },
    );
    expect(itTrue.ok).toBe(true);
    expect(itTrue.regs.R2).toBe(100);

    const itFalse = simulateArmCode(
      `
      CMP R0, R1
      ITE GT
      MOVGT R2, #100
      MOVLE R2, #200
      `,
      { initialRegs: { R0: 2, R1: 9 } },
    );
    expect(itFalse.ok).toBe(true);
    expect(itFalse.regs.R2).toBe(200);

    const stackTest = simulateArmCode(
      `
      PUSH {R4, R1}
      POP {R0, R2}
      `,
      {
        initialRegs: { R1: 0x11112222, R4: 0x44445555 },
        initialSp: 0x20000400,
      },
    );
    expect(stackTest.ok).toBe(true);
    // Lower register (R1) at lowest address -> popped into R0; higher reg (R4) popped into R2
    expect(stackTest.regs.R0).toBe(0x11112222);
    expect(stackTest.regs.R2).toBe(0x44445555);
    expect(stackTest.regs.R13).toBe(0x20000400);
  });

  it('executes Midterm Long Q-A loop faithfully from i = 0', () => {
    const disasmTrace = genDisasmArrayTrace(3);
    const grade = gradeCegTraceQuestion(
      disasmTrace,
      Object.fromEntries(disasmTrace.fields.map((f) => [f.id, f.expected])),
      disasmTrace.askFlags?.expected,
    );
    expect(grade.correct).toBe(true);
    expect(grade.correctFields).toBe(grade.totalChecks);
  });

  it('rejects AAPCS callee-saved register clobbering in gradeArmSubroutine', () => {
    const badAsm = `
      MOV R4, #99
      MOV R0, R4
      BX LR
    `;
    const res = gradeArmSubroutine(
      badAsm,
      [
        {
          name: 'Preserve R4 check',
          initialRegs: { R0: 1 },
          expectedRegs: { R0: 99 },
        },
      ],
      true,
    );
    expect(res.aapcsPassed).toBe(false);
    expect(res.passed).toBe(false);
  });
});

describe('CEG 3136 Coding Problems (C99 & ARM T32) + Grader Safety', () => {
  it('contains 20+ coding problems covering all key driver, disassembly, ISR & ARM tasks', () => {
    expect(CEG_CODING_PROBLEMS.length).toBeGreaterThanOrEqual(20);
  });

  it('passes 100% of CEG_CODING_PROBLEMS using their modelSolution', () => {
    for (const q of CEG_CODING_PROBLEMS) {
      if (q.language === 'c') {
        const res = gradeCCode(q.modelSolution, q);
        expect(res.compileError, `C compileError in ${q.id}: ${res.compileError}`).toBeUndefined();
        expect(res.passed, `Failed C coding problem ${q.id}: ${JSON.stringify(res.results)}`).toBe(
          true,
        );
      } else {
        const res = gradeArmSubroutine(q.modelSolution, q.armTests ?? [], Boolean(q.aapcsCheck));
        expect(res.compileError, `ARM compileError in ${q.id}: ${res.compileError}`).toBeUndefined();
        expect(res.passed, `Failed ARM coding problem ${q.id}: ${JSON.stringify(res.results)}`).toBe(
          true,
        );
      }
    }
  });

  it('catches unmasked negative bias corruption on MAGCON SetBias', () => {
    const setBias = CEG_CODING_PROBLEMS.find((q) => q.id === 'code-magcon-setbias')!;
    const buggySolution = `void SetBias(int n, Bias_t b) {
      uint32_t regVal = MAGCON;
      regVal &= ~(0b111 << (6 * n));
      regVal |= (b << (6 * n));
      MAGCON = regVal;
    }`;
    const res = gradeCCode(buggySolution, setBias);
    expect(res.passed).toBe(false);
  });

  it('aborts C infinite loops cleanly via guard limit without hanging', () => {
    const setBias = CEG_CODING_PROBLEMS.find((q) => q.id === 'code-magcon-setbias')!;
    const loopCode = `void SetBias(int n, Bias_t b) {
      while (1) { MAGCON++; }
    }`;
    const res = gradeCCode(loopCode, setBias);
    expect(res.passed).toBe(false);
    expect(res.compileError).toMatch(/loop|limit|iteration/i);
  });
});

describe('CEG 3136 Curriculum, Lessons, MCQ Bank, Exam Zone & Study Planner', () => {
  it('exposes CEG 3136 as BUILTIN_COURSES[1] with ELG 2138 unchanged at index 0', () => {
    expect(BUILTIN_COURSES[0]?.id).toBe('elg-2138');
    expect(BUILTIN_COURSES[1]?.id).toBe('ceg-3136');
    expect(BUILTIN_COURSES[1]?.engine).toBe('comp-arch-2');
    expect(CEG_CURRICULUM_MODULES).toHaveLength(8);
    expect(getAllCegSectionsOrdered()).toHaveLength(22);
    expect(getNextCegSection('arch8', 'uart-usb')).toBeNull();
  });

  it('provides full lessons, Tier 1-3 worked examples, and guided exercises for all 22 sections', () => {
    for (const mod of CEG_CURRICULUM_MODULES) {
      for (const subj of mod.subjects) {
        const lesson = getCegSectionLesson(mod.id, subj.id);
        expect(lesson.readingSections.length).toBeGreaterThan(0);
        for (const tier of [1, 2, 3] as const) {
          const ex = generateCegSectionExample(mod.id, subj.id, tier, 0);
          expect(ex.solutionSteps.length).toBeGreaterThan(0);
        }
        const guided = generateCegGuidedExercise(mod.id, subj.id, 0);
        expect(guided.steps.length).toBeGreaterThan(0);
      }
    }
  });

  it('has 110+ valid MCQs in CEG_MCQ_BANK and generates all practice modes', () => {
    expect(CEG_MCQ_BANK.length).toBeGreaterThanOrEqual(110);
    for (const q of CEG_MCQ_BANK) {
      expect(q.options.some((o) => o.id === q.correctId)).toBe(true);
    }

    for (const modId of ALL_CEG_MOD_IDS) {
      const mod = CEG_CURRICULUM_MODULES.find((m) => m.id === modId)!;
      const subj = mod.subjects[0].id;
      expect(generateCegPracticeQuestion(modId, subj, 2, 'mcq').kind).toBe('mcq');
      expect(generateCegPracticeQuestion(modId, subj, 2, 'trace').kind).toBe('trace');
      const codeOrTrace = generateCegPracticeQuestion(modId, subj, 2, 'code');
      expect(['code', 'trace']).toContain(codeOrTrace.kind);
    }
  });

  it('generates and grades 100% scores across all 4 CEG exam presets', () => {
    for (const preset of CEG_EXAM_PRESETS) {
      const exam = generateCegExam(preset.id);
      expect(exam.questions.length).toBe(preset.questionCount);
      const perfectAnswers: Record<string, CegExamAnswerMap> = {};
      for (const item of exam.questions) {
        const q = item.question;
        if (q.kind === 'mcq') {
          perfectAnswers[q.id] = { mcqChoice: q.correctId };
        } else if (q.kind === 'trace') {
          perfectAnswers[q.id] = {
            traceFields: Object.fromEntries(q.fields.map((f) => [f.id, f.expected])),
            traceFlags: q.askFlags?.expected,
          };
        } else {
          perfectAnswers[q.id] = { codeText: q.modelSolution };
        }
      }
      const report = gradeCegExam(exam, perfectAnswers, 120);
      expect(report.percent, `Preset ${preset.id} did not score 100%`).toBe(100);
      expect(report.earnedPoints).toBe(report.totalPoints);
    }
  });

  it('integrates CEG 3136 modules & completion status into studyPlanner', () => {
    const cegCourse = {
      ...BUILTIN_COURSES[1]!,
      modules: CEG_CURRICULUM_MODULES.map((m) => ({ ...m, subtitleRef: m.lectureRef })),
    };
    const customCegProgress = structuredClone(INITIAL_CEG_PROGRESS);
    customCegProgress.arch1.subStreaks = {
      'int-flags': 5,
      'q-fixed': 5,
      ieee754: 5,
    };
    const comp = getCegModuleSubjectCompletion(CEG_CURRICULUM_MODULES[0], customCegProgress.arch1);
    expect(comp.allCompleted).toBe(true);

    const opts = getCourseTopicOptions(cegCourse, INITIAL_PROGRESS, customCegProgress);
    expect(opts.length).toBe(30); // 8 modules + 22 subjects
    const arch1Opt = opts.find((o) => o.key === 'ceg-3136:arch1');
    expect(arch1Opt?.completed).toBe(true);

    const futureIso = '2099-12-20';
    const plan = generateBalancedStudyPlan({
      exams: [
        {
          id: 'ceg-final-test',
          courseId: 'ceg-3136',
          courseCode: 'CEG 3136',
          courseTitle: 'Computer Architecture II',
          accentHex: '#2563eb',
          title: 'Final Exam',
          examDate: futureIso,
          checkedTopicKeys: ['ceg-3136:arch2', 'ceg-3136:arch3'],
          customTopics: [],
          reminderEnabled: false,
          createdAt: Date.now(),
        },
      ],
      courses: [cegCourse],
      circuitProgress: INITIAL_PROGRESS,
      cegProgress: customCegProgress,
      todayIso: '2099-12-01',
    });
    expect(plan.coveredExamCount).toBe(1);
    expect(plan.sessions.length).toBeGreaterThan(0);
    expect(plan.sessions.every((s) => s.courseId === 'ceg-3136')).toBe(true);
  });
});
