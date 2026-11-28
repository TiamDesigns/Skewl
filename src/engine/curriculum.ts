import type {
  AppProgress,
  ModuleId,
  ModuleMeta,
  ModuleSubjectMeta,
} from './types';

export {
  MAX_SECTION_LIVES,
  getDifficultyTier,
  TIER_RARITY_COLORS,
  TIER_INFO,
  getSubjectStreak,
  getSubjectLives,
  pickNaturalVariety,
  getModuleSubjectCompletion,
  isModuleCompleted,
  isNumericClose,
  formatCleanNumber,
  roundClean,
  normalizeAngleDeg,
  type RarityTheme,
} from './progression';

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
