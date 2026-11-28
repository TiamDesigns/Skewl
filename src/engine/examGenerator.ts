import {
  generateMod1TellegenProblem,
  generateMod2ResistiveProblem,
  generateMod3Problem,
  generateMod4Problem,
  generateMod5InitCondProblem,
  generateMod6TransientProblem,
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  generateMod8ACPowerProblem,
} from './circuitGenerators';
import {
  buildSwitchingTask,
  buildTwoTerminalTask,
  gradeCircuitBuildTask,
  type CircuitBuildTask,
  type CircuitGradeResult,
} from './circuitBuilderGrader';
import { formatCleanNumber, isNumericClose, normalizeAngleDeg, roundClean } from './curriculum';
import type { ScratchPageData } from './scratchpadStore';
import { solveCircuit } from './solver';
import type { CircuitNetlist, SolvedCircuitState } from './types';

export type ExamPresetId = 'midterm' | 'final' | 'quiz-dc' | 'quiz-ac';

export interface ExamField {
  id: string;
  label: string;
  unit: string;
  expected: number;
  isAngle?: boolean;
  tolRel?: number;
  tolAbs?: number;
}

export interface ExamQuestion {
  id: string;
  number: number;
  points: number;
  topicBadge: string;
  title: string;
  prompt: string;
  netlist: CircuitNetlist;
  solved: SolvedCircuitState;
  stages?: Array<{ id: string; label: string; netlist: CircuitNetlist }>;
  circuitBuildTask?: CircuitBuildTask;
  fields: ExamField[];
  solutionSteps: string[];
}

export interface GeneratedExam {
  id: string;
  presetId: ExamPresetId;
  title: string;
  subtitle: string;
  durationMinutes: number;
  totalPoints: number;
  createdAt: number;
  questions: ExamQuestion[];
}

export interface ExamFieldGrade {
  field: ExamField;
  rawInput: string;
  parsedValue: number | null;
  correct: boolean;
}

export interface ExamQuestionGrade {
  questionId: string;
  questionNumber: number;
  pointsEarned: number;
  pointsPossible: number;
  fieldResults: ExamFieldGrade[];
  circuitGrade?: CircuitGradeResult;
}

export interface ExamGradeReport {
  examId: string;
  presetId: ExamPresetId;
  examTitle: string;
  submittedAt: number;
  elapsedSeconds: number;
  earnedPoints: number;
  totalPoints: number;
  percent: number;
  letterGrade: string;
  questionGrades: ExamQuestionGrade[];
}

export interface ExamHistoryEntry {
  id: string;
  presetId: ExamPresetId;
  title: string;
  submittedAt: number;
  elapsedSeconds: number;
  earnedPoints: number;
  totalPoints: number;
  percent: number;
  letterGrade: string;
}

export const EXAM_HISTORY_KEY = 'skewl_exam_history_v1';

export const EXAM_PRESETS: Array<{
  id: ExamPresetId;
  title: string;
  subtitle: string;
  coverage: string;
  questionCount: number;
  totalPoints: number;
  durationMinutes: number;
}> = [
  {
    id: 'midterm',
    title: 'ELG 2138 Midterm Exam',
    subtitle: 'Full Ch. 1–5 DC Circuit Theory Midterm Simulator',
    coverage: 'Resistive/Dependent KCL-KVL · Supernode/Mesh · Superposition · Thévenin & Max Power',
    questionCount: 4,
    totalPoints: 40,
    durationMinutes: 75,
  },
  {
    id: 'final',
    title: 'ELG 2138 Final Exam',
    subtitle: 'Comprehensive Ch. 1–11 Final Examination Simulator',
    coverage: '4-Mesh Supermesh · Multi-Storage Switching · RC/RL Transient · RLC Phasor · AC Power & PF',
    questionCount: 5,
    totalPoints: 50,
    durationMinutes: 150,
  },
  {
    id: 'quiz-dc',
    title: 'DC Foundations Mini-Exam',
    subtitle: 'Focused Ch. 1–5 Timed Assessment',
    coverage: 'Tellegen Power Balance · Nodal/Supernode Analysis · Dependent Thévenin',
    questionCount: 3,
    totalPoints: 30,
    durationMinutes: 45,
  },
  {
    id: 'quiz-ac',
    title: 'Transients & AC Mini-Exam',
    subtitle: 'Focused Ch. 7–11 Timed Assessment',
    coverage: 'First-Order Complete Response · RLC Damping/Phasors · Complex Power & PF Correction',
    questionCount: 3,
    totalPoints: 30,
    durationMinutes: 45,
  },
];

function makeMod1TellegenQuestion(num: number): ExamQuestion {
  const p = generateMod1TellegenProblem(false, 3);
  const solved = solveCircuit(p.netlist);
  const fields: ExamField[] = [
    ...p.intermediatePrompts.map((ip) => ({
      id: ip.id,
      label: ip.label,
      unit: ip.unit,
      expected: ip.expected,
      tolRel: 0.04,
      tolAbs: 0.12,
    })),
    ...p.branchSummaries.slice(0, 3).map((b, i) => ({
      id: `p_${b.id}`,
      label: `p_abs(${b.label}) [${i === 0 ? 'Source' : 'Branch'}]`,
      unit: 'W',
      expected: b.absorbedP,
      tolRel: 0.04,
      tolAbs: 0.15,
    })),
  ];
  return {
    id: `q-${num}-m1`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 1 · Tellegen & PSC',
    title: 'Power Balance & Passive Sign Convention',
    prompt:
      'Solve the node voltages with respect to reference GND and compute the signed absorbed power p_abs for the indicated branches.',
    netlist: p.netlist,
    solved,
    fields,
    solutionSteps: [
      ...p.intermediatePrompts.map(
        (ip) => `Node equation: ${ip.label} = ${formatCleanNumber(ip.expected, 3)} ${ip.unit}.`,
      ),
      ...p.branchSummaries.map(
        (b) =>
          `${b.label}: v = ${b.v} V, i = ${b.i} A (arrow enters ${b.arrowEntersPositive ? '+' : '−'}) ⇒ p_abs = ${b.absorbedP} W.`,
      ),
    ],
  };
}

function makeMod2ResistiveQuestion(num: number): ExamQuestion {
  const topo = Math.random() < 0.5 ? 'midterm24-hbridge' : 'midterm16-vccs';
  const p = generateMod2ResistiveProblem(false, topo, 4);
  const solved = solveCircuit(p.netlist);
  const fields: ExamField[] = [
    ...(p.intermediateFields ?? []).map((f) => ({
      id: f.id,
      label: f.label,
      unit: f.unit,
      expected: f.expected,
      tolRel: 0.04,
      tolAbs: 0.1,
    })),
    {
      id: 'target',
      label: `Final ${p.targetLabel}`,
      unit: p.targetUnit,
      expected: p.expectedAnswer,
      tolRel: 0.035,
      tolAbs: 0.08,
    },
  ];
  return {
    id: `q-${num}-m2`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 2–3 · KCL/KVL & Dependent Sources',
    title: p.netlist.title,
    prompt: p.questionPrompt,
    netlist: p.netlist,
    solved,
    fields,
    solutionSteps: [
      ...(p.intermediateFields ?? []).map(
        (f) => `Intermediate step: ${f.label} = ${formatCleanNumber(f.expected, 3)} ${f.unit}.`,
      ),
      `Final answer: ${p.targetLabel} = ${formatCleanNumber(p.expectedAnswer, 3)} ${p.targetUnit}.`,
    ],
  };
}

function makeMod3Question(num: number, kind: 'nodal' | 'supernode' | 'mesh'): ExamQuestion {
  const scen =
    kind === 'mesh'
      ? Math.random() < 0.55
        ? 'mesh-final24-q1'
        : 'mesh-dep-supermesh'
      : kind === 'supernode'
        ? Math.random() < 0.5
          ? 'assign2-coupled-supernode'
          : 'nodal-dep-supernode'
        : 'nodal-midterm24-q2';
  const p = generateMod3Problem(scen, false, 5);
  const solved = solveCircuit(p.netlist);
  return {
    id: `q-${num}-m3`,
    number: num,
    points: 10,
    topicBadge: kind === 'mesh' ? 'Ch. 4 · Mesh & Supermesh' : 'Ch. 4 · Nodal & Supernode',
    title: p.netlist.title,
    prompt: `Apply ${p.analysisMode === 'mesh' ? 'Mesh / Supermesh' : 'Nodal / Supernode'} analysis to solve for ${p.targetVars.map((tv) => tv.label).join(', ')}.`,
    netlist: p.netlist,
    solved,
    fields: p.targetVars.map((tv) => ({
      id: tv.varName,
      label: tv.label,
      unit: tv.unit,
      expected: tv.value,
      tolRel: 0.04,
      tolAbs: 0.1,
    })),
    solutionSteps: [
      ...p.equationSteps.map((st) => `${st.title}: ${st.acceptedEquations[0]}`),
      ...p.targetVars.map((tv) => `${tv.label} = ${formatCleanNumber(tv.value, 3)} ${tv.unit}.`),
    ],
  };
}

function makeMod4SuperpositionQuestion(num: number): ExamQuestion {
  const p = generateMod4Problem('superposition', false, Math.random() < 0.5 ? 4 : 3);
  const solved = solveCircuit(p.netlist);
  const partials = p.partialSourceOrder ?? [];
  return {
    id: `q-${num}-m4-sp`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 5 · Superposition Theorem',
    title: p.netlist.title,
    prompt: `Use superposition to compute each partial contribution to ${p.targetVarLabel} (independent sources zeroed one at a time, dependent sources kept active) and find total ${p.targetVarLabel}.`,
    netlist: p.netlist,
    solved,
    fields: [
      ...partials.map((src, idx) => ({
        id: `part_${src.id}`,
        label: `Partial ${p.targetVarLabel}⁽${idx + 1}⁾ (${src.label} only)`,
        unit: 'V',
        expected: p.partialResponses?.[src.id] ?? 0,
        tolRel: 0.04,
        tolAbs: 0.1,
      })),
      {
        id: 'total',
        label: `Total ${p.targetVarLabel}`,
        unit: 'V',
        expected: p.totalResponse,
        tolRel: 0.04,
        tolAbs: 0.1,
      },
    ],
    solutionSteps: [
      ...partials.map(
        (src, idx) =>
          `Keep ${src.label} active only ⇒ ${p.targetVarLabel}⁽${idx + 1}⁾ = ${formatCleanNumber(p.partialResponses?.[src.id] ?? 0, 3)} V.`,
      ),
      `Sum partial responses ⇒ Total ${p.targetVarLabel} = ${formatCleanNumber(p.totalResponse, 3)} V.`,
    ],
  };
}

function makeMod4TheveninQuestion(num: number, mode: 'midterm24-bridge' | 'midterm16-q2' | 'assign4-bridge'): ExamQuestion {
  const p = generateMod4Problem(mode, false, 4);
  const solved = solveCircuit(p.netlist);
  const fields: ExamField[] = [
    { id: 'voc', label: 'Open-Circuit V_oc', unit: 'V', expected: p.voc, tolRel: 0.04, tolAbs: 0.1 },
    { id: 'rth', label: 'Thévenin R_Th', unit: 'Ω', expected: p.rth, tolRel: 0.04, tolAbs: 0.1 },
    { id: 'isc', label: 'Norton I_sc', unit: 'A', expected: p.isc, tolRel: 0.04, tolAbs: 0.12 },
    ...(p.pMax !== null
      ? [{ id: 'pmax', label: 'Max Load Power P_max', unit: 'W', expected: p.pMax, tolRel: 0.04, tolAbs: 0.12 }]
      : []),
  ];
  return {
    id: `q-${num}-m4-th`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 5 · Thévenin & Max Power',
    title: p.netlist.title,
    prompt:
      'Determine V_oc, Thévenin resistance R_Th, short-circuit current I_sc, and maximum load power P_max across port a–b, then build the Thévenin equivalent circuit below.',
    netlist: p.netlist,
    solved,
    circuitBuildTask: buildTwoTerminalTask({
      kind: 'thevenin',
      expectedVoc: p.voc,
      expectedRth: p.rth,
      title: 'Build Thévenin Equivalent across Port a–b',
    }),
    fields,
    solutionSteps: [
      `Open-circuit port voltage: V_oc = V_a − V_b = ${formatCleanNumber(p.voc, 3)} V.`,
      `Thévenin resistance across port a–b: R_Th = ${formatCleanNumber(p.rth, 3)} Ω.`,
      `Short-circuit current: I_sc = V_oc / R_Th = ${formatCleanNumber(p.isc, 3)} A.`,
      ...(p.pMax !== null ? [`Max power transfer (R_L = R_Th): P_max = V_oc² / (4 R_Th) = ${formatCleanNumber(p.pMax, 3)} W.`] : []),
    ],
  };
}

function makeMod5Question(num: number): ExamQuestion {
  const kind = Math.random() < 0.5 ? 'assign7-multi-storage' : 'lc-basic';
  const p = generateMod5InitCondProblem(false, kind === 'assign7-multi-storage' ? 4 : 3, kind);
  const nMinus = p.buildNetlistForStage('t0-minus');
  const nPlus = p.buildNetlistForStage('t0-plus');
  const nInf = p.buildNetlistForStage('t-inf');
  const originalNetlist: CircuitNetlist = {
    ...nMinus,
    title: nMinus.title.replace(/\s*\([^)]*\)$/, '') + ' (Original Circuit)',
    branches: nMinus.branches.map((b) => ({
      ...b,
      transientMode: 'normal' as const,
      deactivatedState: 'active' as const,
    })),
  };
  const fields: ExamField[] = [
    { id: 'il0', label: 'i_L(0⁻)', unit: 'A', expected: p.iL0Minus, tolRel: 0.04, tolAbs: 0.1 },
    { id: 'vc10', label: 'v_C1(0⁻)', unit: 'V', expected: p.vC10Minus, tolRel: 0.04, tolAbs: 0.1 },
    ...(kind === 'assign7-multi-storage'
      ? [{ id: 'vc20', label: 'v_C2(0⁻)', unit: 'V', expected: p.vC20Minus, tolRel: 0.04, tolAbs: 0.12 }]
      : []),
    { id: 'vlp', label: 'v_L(0⁺)', unit: 'V', expected: p.vL0Plus, tolRel: 0.04, tolAbs: 0.1 },
    { id: 'icp', label: 'i_C1(0⁺)', unit: 'A', expected: p.iC10Plus, tolRel: 0.04, tolAbs: 0.1 },
    ...(kind === 'assign7-multi-storage'
      ? [{ id: 'iaInf', label: 'i_a(∞)', unit: 'A', expected: p.iaEqInf, tolRel: 0.04, tolAbs: 0.1 }]
      : []),
  ];
  return {
    id: `q-${num}-m5`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 7 · Switching & Continuity',
    title: 'Initial Conditions & Post-Switch Jump',
    prompt:
      'Build the t = 0⁻ DC steady-state equivalent (replace C with open, L with short, set switch for t < 0), then solve initial continuity, instantaneous t = 0⁺ response, and equilibrium.',
    netlist: originalNetlist,
    solved: solveCircuit(nMinus),
    stages: [
      { id: 't0-minus', label: 't = 0⁻ (Pre-Switch)', netlist: nMinus },
      { id: 't0-plus', label: 't = 0⁺ (Post-Switch)', netlist: nPlus },
      { id: 't-inf', label: 't → ∞ (Equilibrium)', netlist: nInf },
    ],
    circuitBuildTask: buildSwitchingTask({
      stage: 't0-minus',
      baseNetlist: nMinus,
      stageNetlist: nMinus,
      title: 'Build t = 0⁻ Pre-Switch Equivalent Circuit',
    }),
    fields,
    solutionSteps: [
      `At t = 0⁻ (C Open, L Short): i_L(0⁻) = ${formatCleanNumber(p.iL0Minus, 3)} A, v_C1(0⁻) = ${formatCleanNumber(p.vC10Minus, 3)} V${kind === 'assign7-multi-storage' ? `, v_C2(0⁻) = ${formatCleanNumber(p.vC20Minus, 3)} V` : ''}.`,
      `At t = 0⁺ (held sources): v_L(0⁺) = ${formatCleanNumber(p.vL0Plus, 3)} V, i_C1(0⁺) = ${formatCleanNumber(p.iC10Plus, 3)} A.`,
      ...(kind === 'assign7-multi-storage'
        ? [`At t → ∞ (post-switch steady): i_a(∞) = ${formatCleanNumber(p.iaEqInf, 3)} A.`]
        : []),
    ],
  };
}

function makeMod6Question(num: number): ExamQuestion {
  const kind = Math.random() < 0.5 ? 'RC' : 'RL';
  const tier = kind === 'RL' ? 5 : 4;
  const p = generateMod6TransientProblem(kind, false, tier);
  const nMinus = p.buildNetlistForStage('t0-minus');
  const nPlus = p.buildNetlistForStage('t0-plus');
  const nInf = p.buildNetlistForStage('t-inf');
  const originalNetlist: CircuitNetlist = {
    ...nMinus,
    title: nMinus.title.replace(/\s*\([^)]*\)$/, '') + ' (Original Circuit)',
    branches: nMinus.branches.map((b) => ({
      ...b,
      transientMode: 'normal' as const,
      deactivatedState: 'active' as const,
    })),
  };
  const isCap = p.kind !== 'RL';
  return {
    id: `q-${num}-m6`,
    number: num,
    points: 10,
    topicBadge: `Ch. 8 · First-Order ${kind}`,
    title: `Complete Response of First-Order ${kind} Network`,
    prompt: `Build the t = 0⁻ DC equivalent circuit below, then determine initial continuity ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'}, steady-state ${isCap ? 'v_C(∞)' : 'i_L(∞)'}, post-switch Thévenin R_Th, and time constant τ.`,
    netlist: originalNetlist,
    solved: solveCircuit(nMinus),
    stages: [
      { id: 't0-minus', label: 't = 0⁻ (Pre-Switch)', netlist: nMinus },
      { id: 't0-plus', label: 't = 0⁺ (Post-Switch)', netlist: nPlus },
      { id: 't-inf', label: 't → ∞ (Final)', netlist: nInf },
    ],
    circuitBuildTask: buildSwitchingTask({
      stage: 't0-minus',
      baseNetlist: nMinus,
      stageNetlist: nMinus,
      title: 'Build t = 0⁻ Pre-Switch Equivalent Circuit',
    }),
    fields: [
      { id: 'x0', label: isCap ? 'v_C(0⁺)' : 'i_L(0⁺)', unit: p.unit, expected: p.x0Plus, tolRel: 0.04, tolAbs: 0.1 },
      { id: 'xinf', label: isCap ? 'v_C(∞)' : 'i_L(∞)', unit: p.unit, expected: p.xInf, tolRel: 0.04, tolAbs: 0.12 },
      { id: 'rth', label: 'Post-Switch R_Th', unit: 'Ω', expected: p.rTh, tolRel: 0.04, tolAbs: 0.5 },
      { id: 'tau', label: 'Time Constant τ', unit: 's', expected: p.tau, tolRel: 0.04, tolAbs: 0.06 },
    ],
    solutionSteps: [
      `Pre-switch continuity: ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'} = ${formatCleanNumber(p.x0Plus, 3)} ${p.unit}.`,
      `Post-switch final steady state: ${isCap ? 'v_C(∞)' : 'i_L(∞)'} = ${formatCleanNumber(p.xInf, 3)} ${p.unit}.`,
      `Post-switch Thévenin resistance across storage port: R_Th = ${formatCleanNumber(p.rTh, 2)} Ω.`,
      `Time constant: τ = ${formatCleanNumber(p.tau, 3)} s.`,
    ],
  };
}

function makeMod7Question(num: number, mode: 'phasor' | 'damping'): ExamQuestion {
  if (mode === 'damping') {
    const p = generateMod7DampingProblem(4);
    return {
      id: `q-${num}-m7-d`,
      number: num,
      points: 10,
      topicBadge: 'Ch. 9 · Second-Order RLC',
      title: p.netlist.title,
      prompt: `${p.promptNote} Determine equivalent damping resistance R_eq, α, and resonant frequency ω₀.`,
      netlist: p.netlist,
      solved: {
        valid: true,
        mode: 'dc',
        nodeVoltages: {},
        branches: {},
        meshCurrents: {},
        totalAbsorbedP: 0,
        totalDeliveredP: 0,
        netPowerErrorP: 0,
        totalAbsorbedQ: 0,
        totalDeliveredQ: 0,
      },
      fields: [
        { id: 'req', label: 'Equivalent R_eq', unit: 'Ω', expected: p.rEq, tolRel: 0.04, tolAbs: 0.1 },
        { id: 'alpha', label: 'Damping α', unit: 'Np/s', expected: p.alpha, tolRel: 0.04, tolAbs: 0.08 },
        { id: 'w0', label: 'Resonant ω₀', unit: 'rad/s', expected: p.omega0, tolRel: 0.04, tolAbs: 0.08 },
      ],
      solutionSteps: p.derivationSteps,
    };
  }

  const p = generateMod7RLCSinusoidProblem(false, 4);
  const solved = solveCircuit(p.netlist);
  return {
    id: `q-${num}-m7-p`,
    number: num,
    points: 10,
    topicBadge: 'Ch. 10 · AC Phasor RLC',
    title: `Sinusoidal Steady-State Network (ω = ${p.omega} rad/s)`,
    prompt: 'Convert sources to cosine-reference phasors, compute reactive impedances, and determine output phasor V_o (magnitude & phase angle) and |I_o|.',
    netlist: p.netlist,
    solved,
    fields: [
      { id: 'xl', label: 'X_L = ωL', unit: 'Ω', expected: p.zL, tolRel: 0.04, tolAbs: 0.12 },
      ...(p.hasCap !== false
        ? [{ id: 'xc', label: '|X_C| = 1/(ωC)', unit: 'Ω', expected: Math.abs(p.zC), tolRel: 0.04, tolAbs: 0.12 }]
        : []),
      { id: 'vomag', label: '|V_o|', unit: 'V', expected: p.targetVoMag, tolRel: 0.04, tolAbs: 0.12 },
      { id: 'vodeg', label: '∠V_o', unit: '°', expected: p.targetVoDeg, isAngle: true },
      { id: 'iomag', label: '|I_o|', unit: 'A', expected: p.targetIoMag, tolRel: 0.04, tolAbs: 0.08 },
    ],
    solutionSteps: [
      `Source cosine phasor: ${p.sourceMag}∠${p.sourcePhasorAngleDeg}° V at ω = ${p.omega} rad/s.`,
      `Impedances: Z_L = j${formatCleanNumber(p.zL, 2)} Ω${p.hasCap !== false ? `, Z_C = −j${formatCleanNumber(Math.abs(p.zC), 2)} Ω` : ''}.`,
      `Output phasors: V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V, |I_o| = ${p.targetIoMag.toFixed(3)} A.`,
    ],
  };
}

function makeMod8Question(num: number): ExamQuestion {
  const isPf = Math.random() < 0.5;
  const p = generateMod8ACPowerProblem(false, isPf ? 3 : 4, isPf);
  const solved = solveCircuit(p.netlist);
  const fields: ExamField[] = isPf
    ? [
        { id: 'P', label: 'Source Average Power P', unit: 'W', expected: p.sourceP, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'Q', label: 'Source Reactive Power Q', unit: 'var', expected: p.sourceQ, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'S', label: 'Apparent Power |S|', unit: 'VA', expected: p.sApparent, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'PF', label: 'Lagging Power Factor', unit: '', expected: p.pf, tolRel: 0.04, tolAbs: 0.03 },
        { id: 'Ccorr', label: 'Unity PF Capacitor C_corr', unit: 'mF', expected: p.pfCorrC_mF, tolRel: 0.04, tolAbs: 0.06 },
      ]
    : [
        { id: 'vomag', label: 'Load |V_o|', unit: 'V', expected: p.targetVoMag, tolRel: 0.04, tolAbs: 0.12 },
        { id: 'vodeg', label: 'Load ∠V_o', unit: '°', expected: p.targetVoDeg, isAngle: true },
        { id: 'P', label: 'Source Average Power P', unit: 'W', expected: p.sourceP, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'Q', label: 'Source Reactive Power Q', unit: 'var', expected: p.sourceQ, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'zre', label: 'Optimal Re(Z_L,opt)', unit: 'Ω', expected: p.zLoadConjRe, tolRel: 0.04, tolAbs: 0.15 },
        { id: 'zim', label: 'Optimal Im(Z_L,opt)', unit: 'Ω', expected: p.zLoadConjIm, tolRel: 0.04, tolAbs: 0.15 },
      ];
  return {
    id: `q-${num}-m8`,
    number: num,
    points: 10,
    topicBadge: isPf ? 'Ch. 11 · AC Power & PF Correction' : 'Ch. 11 · Complex Power & Matching',
    title: isPf
      ? `AC Power & Unity PF Capacitor Sizing (ω = ${p.omega} rad/s)`
      : `AC Complex Power & Conjugate Load Matching (ω = ${p.omega} rad/s)`,
    prompt: isPf
      ? 'Compute source P, Q, |S|, lagging power factor PF, and size the parallel capacitor C_corr (in mF) for unity PF.'
      : 'Determine output phasor V_o, source complex power P + jQ, and the conjugate-matched optimal load impedance Z_L,opt = Z_Th*.',
    netlist: p.netlist,
    solved,
    fields,
    solutionSteps: [
      `At ω = ${p.omega} rad/s: Z_L = j${formatCleanNumber(p.zL, 2)} Ω, Z_C = −j${formatCleanNumber(Math.abs(p.zC), 2)} Ω.`,
      `S = ½ V_s I_s* ⇒ P = ${p.sourceP.toFixed(2)} W, Q = ${p.sourceQ.toFixed(2)} var, |S| = ${p.sApparent.toFixed(2)} VA, PF = ${p.pf.toFixed(3)}.`,
      isPf
        ? `Unity PF capacitor: C_corr = 2 Q_lag / (ω V_m²) = ${p.pfCorrC_mF.toFixed(3)} mF.`
        : `Conjugate match: Z_L,opt = ${p.zLoadConjRe.toFixed(2)} ${p.zLoadConjIm >= 0 ? `+ j${p.zLoadConjIm.toFixed(2)}` : `− j${Math.abs(p.zLoadConjIm).toFixed(2)}`} Ω.`,
    ],
  };
}

export function generateExam(presetId: ExamPresetId): GeneratedExam {
  const presetMeta = EXAM_PRESETS.find((p) => p.id === presetId) ?? EXAM_PRESETS[0];
  let questions: ExamQuestion[] = [];

  if (presetId === 'midterm') {
    questions = [
      makeMod2ResistiveQuestion(1),
      makeMod3Question(2, 'supernode'),
      makeMod4SuperpositionQuestion(3),
      makeMod4TheveninQuestion(4, Math.random() < 0.5 ? 'midterm24-bridge' : 'midterm16-q2'),
    ];
  } else if (presetId === 'final') {
    questions = [
      makeMod3Question(1, 'mesh'),
      makeMod5Question(2),
      makeMod6Question(3),
      makeMod7Question(4, 'phasor'),
      makeMod8Question(5),
    ];
  } else if (presetId === 'quiz-dc') {
    questions = [
      makeMod1TellegenQuestion(1),
      makeMod3Question(2, 'nodal'),
      makeMod4TheveninQuestion(3, 'midterm16-q2'),
    ];
  } else {
    questions = [
      makeMod6Question(1),
      makeMod7Question(2, 'damping'),
      makeMod8Question(3),
    ];
  }

  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  return {
    id: `exam-${presetId}-${Date.now()}`,
    presetId,
    title: presetMeta.title,
    subtitle: presetMeta.subtitle,
    durationMinutes: presetMeta.durationMinutes,
    totalPoints,
    createdAt: Date.now(),
    questions,
  };
}

function computeLetterGrade(pct: number): string {
  if (pct >= 90) return 'A+';
  if (pct >= 85) return 'A';
  if (pct >= 80) return 'A−';
  if (pct >= 75) return 'B+';
  if (pct >= 70) return 'B';
  if (pct >= 65) return 'C+';
  if (pct >= 60) return 'C';
  if (pct >= 55) return 'D+';
  if (pct >= 50) return 'D';
  return 'F';
}

export function gradeExam(
  exam: GeneratedExam,
  answers: Record<string, Record<string, string>>,
  elapsedSeconds = 0,
  circuitAnswers?: Record<string, ScratchPageData>,
): ExamGradeReport {
  const questionGrades: ExamQuestionGrade[] = exam.questions.map((q) => {
    const qAns = answers[q.id] ?? {};
    const fieldResults: ExamFieldGrade[] = q.fields.map((field) => {
      const rawInput = (qAns[field.id] ?? '').trim();
      const parsed = rawInput === '' ? NaN : Number(rawInput);
      const validNum = rawInput !== '' && Number.isFinite(parsed);
      let correct = false;
      if (validNum) {
        if (field.isAngle) {
          correct = Math.abs(normalizeAngleDeg(parsed - field.expected)) <= 3.5;
        } else {
          correct = isNumericClose(parsed, field.expected, field.tolRel ?? 0.04, field.tolAbs ?? 0.1);
        }
      }
      return {
        field,
        rawInput,
        parsedValue: validNum ? parsed : null,
        correct,
      };
    });

    const fieldCorrectCount = fieldResults.filter((r) => r.correct).length;
    const circuitGrade =
      q.circuitBuildTask && circuitAnswers !== undefined
        ? gradeCircuitBuildTask(
            q.circuitBuildTask,
            circuitAnswers[q.id] ?? q.circuitBuildTask.starterPage,
          )
        : undefined;
    const totalItems = q.fields.length + (circuitGrade ? 1 : 0);
    const correctCount = fieldCorrectCount + (circuitGrade?.correct ? 1 : 0);
    const rawPts = totalItems > 0 ? (correctCount / totalItems) * q.points : 0;
    const pointsEarned = Math.round(rawPts * 2) / 2;

    return {
      questionId: q.id,
      questionNumber: q.number,
      pointsEarned,
      pointsPossible: q.points,
      fieldResults,
      ...(circuitGrade ? { circuitGrade } : {}),
    };
  });

  const earnedPoints = roundClean(
    questionGrades.reduce((sum, g) => sum + g.pointsEarned, 0),
    2,
  );
  const totalPoints = exam.totalPoints;
  const percent = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 1000) / 10 : 0;

  return {
    examId: exam.id,
    presetId: exam.presetId,
    examTitle: exam.title,
    submittedAt: Date.now(),
    elapsedSeconds,
    earnedPoints,
    totalPoints,
    percent,
    letterGrade: computeLetterGrade(percent),
    questionGrades,
  };
}

export function loadExamHistory(): ExamHistoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EXAM_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExamHistoryEntry(report: ExamGradeReport): ExamHistoryEntry[] {
  const entry: ExamHistoryEntry = {
    id: report.examId,
    presetId: report.presetId,
    title: report.examTitle,
    submittedAt: report.submittedAt,
    elapsedSeconds: report.elapsedSeconds,
    earnedPoints: report.earnedPoints,
    totalPoints: report.totalPoints,
    percent: report.percent,
    letterGrade: report.letterGrade,
  };
  const next = [entry, ...loadExamHistory()].slice(0, 20);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(EXAM_HISTORY_KEY, JSON.stringify(next));
  }
  return next;
}
