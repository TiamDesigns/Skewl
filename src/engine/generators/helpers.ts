import type { DifficultyTier } from '../types';

export function randChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randBool(prob = 0.5): boolean {
  return Math.random() < prob;
}

export function roundClean(val: number, decimals = 4): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(val * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function scaleForTier(base: number, tier: DifficultyTier): number {
  if (tier <= 1) return base;
  if (tier <= 3) return roundClean(base * 1.5, 2);
  return roundClean(base * 2, 2);
}

let uidCounter = 0;

export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${uidCounter}`;
}
