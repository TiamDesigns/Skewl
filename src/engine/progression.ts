import type { DifficultyTier, ModuleProgress } from './types';

export const MAX_SECTION_LIVES = 3;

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
    subtitle: 'Matches full Assignment Benchmark complexity (Subject completion)',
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

export function isModuleCompleted(
  meta: { subjects: Array<{ id: string }>; targetDrills: number },
  progress: ModuleProgress | undefined,
): boolean {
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
