import type { DifficultyTier } from '../../engine/types';

export interface ModuleTrainerProps {
  drillTrigger: number;
  streak: number;
  tier: DifficultyTier;
  lives: number;
  maxLives: number;
  activeSubject: string;
  subStreaks: Record<string, number>;
  onSelectSubject: (subjectId: string) => void;
  onRecordAttempt: (subjectId: string, correct: boolean) => void;
  onNextQuestion: () => void;
}
