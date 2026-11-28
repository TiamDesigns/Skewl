import type {
  AppProgress,
  DifficultyTier,
  ModuleId,
  ModuleMeta,
  ModuleProgress,
  ModuleSubjectMeta,
} from './types';

export const MAX_SECTION_LIVES = 3;

export const CURRICULUM_MODULES: ModuleMeta[] = [
  {
    id: 'mod1',
    phase: 1,
    number: 1,
    shortTitle: 'Elements, PSC & Tellegen',
    title: 'Circuit Elements, Variables & Passive Sign Convention',
    weekRef: 'Week 1 · Assignment 1',
    dorfRef: 'Brightspace Mod 1',
    description:
      'Charge/energy rates (dq/dt, dw/dq), Passive Sign Convention (p = ±vi), absorbed vs. delivered power, and multi-source Tellegen power balance (∑p = 0).',
    targetDrills: 5,
    badgeName: 'Tellegen Conservation Seal',
    badgeSubtitle: 'Mastered multi-source passive sign convention and power conservation',
    subjects: [
      { id: 'psc', label: '1. PSC Rapid Trainer' },
      { id: 'tellegen', label: '2. Tellegen Network (∑p = 0)' },
      { id: 'rates', label: '3. dq/dt & dw/dq' },
    ],
  },
  {
    id: 'mod2',
    phase: 1,
    number: 2,
    shortTitle: 'Ohm, KCL/KVL & Dividers',
    title: 'Resistive Circuits, Dividers, Dependent Sources & Metering',
    weekRef: 'Weeks 1–2 · Assignments 1–2',
    dorfRef: 'Brightspace Mod 2',
    description:
      'Ohm’s law, KCL/KVL multimeter checks, series/parallel reductions, VDR/CDR, dependent source networks, and voltmeter/ammeter loading effects.',
    targetDrills: 5,
    badgeName: 'Golden Ohm Seal',
    badgeSubtitle: 'Mastered dependent resistive networks and practical metering',
    subjects: [
      { id: 'circuits', label: '1. Resistive & Dependent Sources' },
      { id: 'metering', label: '2. Voltmeter & Ammeter Lab' },
    ],
  },
  {
    id: 'mod3',
    phase: 1,
    number: 3,
    shortTitle: 'Nodal & Mesh + Lasso',
    title: 'Node Voltage & Mesh Current Analysis (Supernodes/Supermeshes)',
    weekRef: 'Weeks 3–4 · Assignments 2–3',
    dorfRef: 'Brightspace Mod 3',
    description:
      'Ground selection, Supernode & Supermesh Lasso identification, coupled CCVS/VCCS/VCVS substitution, and extended 3-node/4-mesh equations.',
    targetDrills: 5,
    badgeName: 'Supernode Matrix Crest',
    badgeSubtitle: 'Mastered coupled supernode and supermesh linear systems',
    subjects: [
      { id: 'nodal-standard', label: '1. Standard Nodal KCL' },
      { id: 'nodal-supernode', label: '2. Supernode Analysis' },
      { id: 'mesh-supermesh', label: '3. Mesh & Supermesh Analysis' },
    ],
  },
  {
    id: 'mod4',
    phase: 1,
    number: 4,
    shortTitle: 'Theorems & Thévenin',
    title: 'Source Transformation, Superposition, Thévenin/Norton & Max Power',
    weekRef: 'Weeks 4–5 · Assignments 3–5',
    dorfRef: 'Brightspace Mod 4',
    description:
      'Source transformation, superposition with dependent sources, 5-resistor bridge V_OC/I_SC, 1V/1A test source R_Th (including negative R_Th), and DC max power.',
    targetDrills: 5,
    badgeName: 'Thévenin Equivalent Crest',
    badgeSubtitle: 'Mastered bridge equivalents and active test-source networks',
    subjects: [
      { id: 'superposition', label: '1. Superposition Principle' },
      { id: 'thevenin-indep', label: '2. Thévenin & Max Power' },
      { id: 'thevenin-dep', label: '3. Dependent Test-Source R_Th' },
    ],
  },
  {
    id: 'mod5',
    phase: 2,
    number: 5,
    shortTitle: 'Storage & Initial Conditions',
    title: 'Energy Storage Elements, Switching & Initial Conditions (0⁻, 0⁺, ∞)',
    weekRef: 'Weeks 6 & 8 · Assignments 6–7',
    dorfRef: 'Brightspace Mod 5',
    description:
      'Capacitor open / inductor short steady states, continuity laws v_C(0⁺)=v_C(0⁻) & i_L(0⁺)=i_L(0⁻), discontinuous i_C(0⁺)/v_L(0⁺), and multi-storage equilibrium.',
    targetDrills: 5,
    badgeName: 'Continuity Equilibrium Crest',
    badgeSubtitle: 'Mastered multi-storage switching and initial-condition continuity',
    subjects: [
      { id: 'lc-basic', label: '1. Single-Pair LC Switching' },
      { id: 'assign7-multi-storage', label: '2. Multi-Storage Equilibrium' },
    ],
  },
  {
    id: 'mod6',
    phase: 2,
    number: 6,
    shortTitle: 'RL/RC Complete & Phasors',
    title: 'Complete Response of RL/RC Circuits & Sinusoidal Phasor Basics',
    weekRef: 'Weeks 8 & 10 · Assignment 8',
    dorfRef: 'Brightspace Mod 6',
    description:
      'Post-switch Thévenin R_Th & V_Th, time constant τ, complete response x(t) = x(∞)+[x(0⁺)−x(∞)]e^(−t/τ), stored energy w_C(t), and time-to-phasor conversion.',
    targetDrills: 5,
    badgeName: 'Transient Response Crest',
    badgeSubtitle: 'Mastered complete first-order transient and stored-energy analysis',
    subjects: [
      { id: 'RC', label: '1. First-Order RC Transients' },
      { id: 'RL', label: '2. First-Order RL Transients' },
    ],
  },
  {
    id: 'mod7',
    phase: 2,
    number: 7,
    shortTitle: 'Sinusoidal RLC Steady-State',
    title: 'Steady-State Response of RLC Circuits under Sinusoidal Excitation',
    weekRef: 'Week 9 · Frequency Domain',
    dorfRef: 'Brightspace Mod 7',
    description:
      'Complex impedances (Z_L = jωL, Z_C = 1/jωC), second-order RLC damping regimes (α vs. ω₀), resonance, and frequency-domain nodal/mesh RLC phasor bridges.',
    targetDrills: 5,
    badgeName: 'Resonance Phasor Crest',
    badgeSubtitle: 'Mastered sinusoidal RLC phasor and second-order damping regimes',
    subjects: [
      { id: 'phasor-rlc', label: '1. Sinusoidal RLC Phasor Network' },
      { id: 'damping', label: '2. Second-Order RLC (α vs. ω₀)' },
    ],
  },
  {
    id: 'mod8',
    phase: 2,
    number: 8,
    shortTitle: 'AC Power Analysis (I & II)',
    title: 'Steady-State AC Power Analysis (Parts I & II)',
    weekRef: 'Weeks 11–12 · Power & PF',
    dorfRef: 'Brightspace Mod 8',
    description:
      'Average power P, reactive power Q, complex power S = ½VI*, power factor & PF correction capacitor sizing, complex Tellegen balance, and conjugate load matching.',
    targetDrills: 5,
    badgeName: 'Complex Power Crown',
    badgeSubtitle: 'Mastered AC complex power, PF correction, and conjugate matching',
    subjects: [
      { id: 'ac-power', label: '1. Complex Power & Matching' },
      { id: 'pf-correction', label: '2. PF Correction Capacitor Sizing' },
    ],
  },
];

export const INITIAL_PROGRESS: AppProgress = {
  mod1: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod2: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod3: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod4: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod5: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod6: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod7: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  mod8: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
};

export function getDifficultyTier(streak: number): DifficultyTier {
  if (streak <= 0) return 1;
  if (streak === 1) return 2;
  if (streak === 2) return 3;
  if (streak === 3) return 4;
  if (streak === 4) return 5;
  return 6;
}

export interface RarityTheme {
  quality: 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary' | 'Artifact';
  name: string;
  subtitle: string;
  color: string;
  borderColor: string;
  bgHex: string;
}

export const TIER_RARITY_COLORS: Record<DifficultyTier, RarityTheme> = {
  1: {
    quality: 'Common',
    name: 'Tier 1 · Common — Foundation',
    subtitle: 'Core definitions & clean sign practice',
    color: '#C8BFA8',
    borderColor: '#7D7362',
    bgHex: '#312922',
  },
  2: {
    quality: 'Uncommon',
    name: 'Tier 2 · Uncommon — Standard Drill',
    subtitle: 'Randomized polarities & dual-element couplings',
    color: '#88B38A',
    borderColor: '#5D8560',
    bgHex: '#283327',
  },
  3: {
    quality: 'Rare',
    name: 'Tier 3 · Rare — Intermediate',
    subtitle: 'Dependent source traps & reversed references',
    color: '#7FA8C4',
    borderColor: '#567B96',
    bgHex: '#232D36',
  },
  4: {
    quality: 'Epic',
    name: 'Tier 4 · Epic — Pre-Assignment',
    subtitle: 'Multi-node / supermesh / mixed theorem synthesis',
    color: '#AE8CC2',
    borderColor: '#816294',
    bgHex: '#2E2534',
  },
  5: {
    quality: 'Legendary',
    name: 'Tier 5 · Legendary — Assignment Benchmark',
    subtitle: 'Matches full ELG 2138 Assignment complexity (Subject completion)',
    color: '#D4956A',
    borderColor: '#A86E47',
    bgHex: '#36281F',
  },
  6: {
    quality: 'Artifact',
    name: 'Tier 6 · Artifact — Beyond-Assignment Honours',
    subtitle: 'Exceeds assignment complexity — solve across subjects to claim Mastery Seal!',
    color: '#D6BE82',
    borderColor: '#AA9259',
    bgHex: '#352E20',
  },
};

export const TIER_INFO: Record<
  DifficultyTier,
  { name: string; subtitle: string; badgeClass: string; rarity: RarityTheme }
> = {
  1: {
    name: TIER_RARITY_COLORS[1].name,
    subtitle: TIER_RARITY_COLORS[1].subtitle,
    badgeClass: 'skewl-plaque font-mono-eng',
    rarity: TIER_RARITY_COLORS[1],
  },
  2: {
    name: TIER_RARITY_COLORS[2].name,
    subtitle: TIER_RARITY_COLORS[2].subtitle,
    badgeClass: 'skewl-plaque font-mono-eng',
    rarity: TIER_RARITY_COLORS[2],
  },
  3: {
    name: TIER_RARITY_COLORS[3].name,
    subtitle: TIER_RARITY_COLORS[3].subtitle,
    badgeClass: 'skewl-plaque font-mono-eng',
    rarity: TIER_RARITY_COLORS[3],
  },
  4: {
    name: TIER_RARITY_COLORS[4].name,
    subtitle: TIER_RARITY_COLORS[4].subtitle,
    badgeClass: 'skewl-plaque font-mono-eng',
    rarity: TIER_RARITY_COLORS[4],
  },
  5: {
    name: TIER_RARITY_COLORS[5].name,
    subtitle: TIER_RARITY_COLORS[5].subtitle,
    badgeClass: 'skewl-plaque font-mono-eng',
    rarity: TIER_RARITY_COLORS[5],
  },
  6: {
    name: TIER_RARITY_COLORS[6].name,
    subtitle: TIER_RARITY_COLORS[6].subtitle,
    badgeClass: 'skewl-stamp-seal font-bold',
    rarity: TIER_RARITY_COLORS[6],
  },
};

export function getSubjectStreak(progress: ModuleProgress | undefined, subjectId: string): number {
  return progress?.subStreaks?.[subjectId] ?? 0;
}

export function getSubjectLives(progress: ModuleProgress | undefined, subjectId: string): number {
  const raw = progress?.subLives?.[subjectId];
  if (typeof raw !== 'number' || Number.isNaN(raw)) return MAX_SECTION_LIVES;
  return Math.max(0, Math.min(MAX_SECTION_LIVES, Math.round(raw)));
}

export function pickNaturalVariety(tier: DifficultyTier): boolean {
  if (tier <= 1) return false;
  if (tier === 2) return Math.random() < 0.25;
  return Math.random() < 0.35;
}

export interface SectionRef {
  moduleId: ModuleId;
  moduleMeta: ModuleMeta;
  subject: ModuleSubjectMeta;
}

export function getAllSectionsOrdered(): SectionRef[] {
  const list: SectionRef[] = [];
  for (const mod of CURRICULUM_MODULES) {
    for (const subject of mod.subjects) {
      list.push({ moduleId: mod.id, moduleMeta: mod, subject });
    }
  }
  return list;
}

export function getNextSection(modId: ModuleId, subjectId: string): SectionRef | null {
  const ordered = getAllSectionsOrdered();
  const idx = ordered.findIndex(
    (s) => s.moduleId === modId && s.subject.id === subjectId,
  );
  if (idx < 0 || idx + 1 >= ordered.length) return null;
  return ordered[idx + 1];
}

export function getModuleSubjectCompletion(
  meta: { subjects: Array<{ id: string }>; targetDrills: number },
  progress: ModuleProgress | undefined,
): {
  completedSubjects: number;
  totalSubjects: number;
  earnedNotches: number;
  requiredNotches: number;
  allCompleted: boolean;
} {
  const totalSubjects = meta.subjects.length;
  const requiredNotches = totalSubjects * meta.targetDrills;
  let completedSubjects = 0;
  let earnedNotches = 0;
  for (const subj of meta.subjects) {
    const sStreak = getSubjectStreak(progress, subj.id);
    if (sStreak >= meta.targetDrills) completedSubjects++;
    earnedNotches += Math.min(sStreak, meta.targetDrills);
  }
  return {
    completedSubjects,
    totalSubjects,
    earnedNotches,
    requiredNotches,
    allCompleted: totalSubjects > 0 && completedSubjects === totalSubjects,
  };
}

export function isModuleCompleted(meta: ModuleMeta, progress: ModuleProgress | undefined): boolean {
  return getModuleSubjectCompletion(meta, progress).allCompleted;
}

export function isNumericClose(
  actual: number,
  expected: number,
  relTol = 0.04,
  absTol = 0.1,
): boolean {
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
  const diff = Math.abs(actual - expected);
  if (diff <= Math.max(absTol, relTol * Math.abs(expected))) return true;

  // ADHD-friendly rounding/truncation tolerance:
  // Accept if student rounded, floored, ceiled, or truncated to 1 decimal, 2 decimals, or 2-3 sig figs.
  const eps = 1e-9;
  const candidates = [
    Math.round(expected),
    Math.trunc(expected),
    Math.floor(expected),
    Math.ceil(expected),
    Math.round(expected * 10) / 10,
    Math.trunc(expected * 10) / 10,
    Math.floor(expected * 10) / 10,
    Math.ceil(expected * 10) / 10,
    Math.round(expected * 100) / 100,
    Math.trunc(expected * 100) / 100,
    Math.floor(expected * 100) / 100,
    Math.ceil(expected * 100) / 100,
    Number(expected.toPrecision(2)),
    Number(expected.toPrecision(3)),
  ];

  return candidates.some((cand) => Number.isFinite(cand) && Math.abs(actual - cand) <= eps);
}

export function formatCleanNumber(val: number, maxDecimals = 2): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Number(val.toFixed(maxDecimals));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function roundClean(val: number, decimals = 3): number {
  const f = Math.pow(10, decimals);
  const r = Math.round(val * f) / f;
  return Math.abs(r) < 1e-10 ? 0 : r;
}

export function normalizeAngleDeg(deg: number): number {
  let a = ((deg % 360) + 360) % 360;
  if (a > 180) a -= 360;
  if (Math.abs(a + 180) < 1e-6) a = 180;
  return a;
}
