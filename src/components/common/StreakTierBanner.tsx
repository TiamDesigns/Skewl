import React from 'react';
import {
  Award,
  CheckCircle2,
  Flame,
  Heart,
  RotateCcw,
  ShieldAlert,
  Stamp,
} from 'lucide-react';
import {
  getDifficultyTier,
  getModuleSubjectCompletion,
  getSubjectStreak,
  TIER_INFO,
  TIER_RARITY_COLORS,
} from '../../engine/progression';
import type { ModuleProgress } from '../../engine/types';
import { EngText } from './EngText';

export interface BannerSubjectMeta {
  id: string;
  label: string;
  shortTitle?: string;
}

export interface BannerModuleMeta {
  number: number;
  title: string;
  shortTitle: string;
  badgeName: string;
  targetDrills: number;
  subjects: BannerSubjectMeta[];
}

interface StreakTierBannerProps {
  meta: BannerModuleMeta;
  progress: ModuleProgress;
  activeSubjectId: string;
  onSelectSubject: (subjectId: string) => void;
  lives: number;
  maxLives: number;
  useEngText?: boolean;
  justLostLife?: boolean;
  justReset?: boolean;
  justUnlockedBadge?: boolean;
}

export const StreakTierBanner: React.FC<StreakTierBannerProps> = ({
  meta,
  progress,
  activeSubjectId,
  onSelectSubject,
  lives,
  maxLives,
  useEngText = true,
  justLostLife = false,
  justReset = false,
  justUnlockedBadge = false,
}) => {
  const activeSubject = meta.subjects.find((s) => s.id === activeSubjectId) ?? meta.subjects[0];
  const subStreak = getSubjectStreak(progress, activeSubject?.id ?? '');
  const tier = getDifficultyTier(subStreak);
  const tierInfo = TIER_INFO[tier];
  const activeRarity = TIER_RARITY_COLORS[tier];
  const completion = getModuleSubjectCompletion(meta, progress);

  return (
    <div className="skewl-card p-3 sm:p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* MMO Rarity Tier Badge */}
          <span
            style={{
              backgroundColor: activeRarity.bgHex,
              borderColor: activeRarity.borderColor,
              color: activeRarity.color,
              boxShadow: '0 2px 0 var(--tactile-shadow)',
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-[1.5px] text-[11px] font-mono-eng font-bold tracking-wide"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{tierInfo.name}</span>
          </span>

          {/* Section Lives Meter */}
          <div
            className="inline-flex items-center gap-1 px-2.5 py-1 skewl-plaque"
            title={`Section lives: ${lives}/${maxLives}. Losing all ${maxLives} restarts this section at Tier 1.`}
          >
            {Array.from({ length: maxLives }, (_, idx) => {
              const alive = idx < lives;
              return (
                <Heart
                  key={idx}
                  className="w-3.5 h-3.5 transition-transform"
                  style={{
                    color: alive ? 'var(--accent-terracotta)' : 'var(--text-muted)',
                    fill: alive ? 'var(--accent-terracotta)' : 'transparent',
                    opacity: alive ? 1 : 0.35,
                  }}
                />
              );
            })}
            <span className="ml-1 text-[11px] font-mono-eng tabular-nums font-bold">
              {lives}/{maxLives}
            </span>
          </div>
        </div>

        {/* Right: Streak Meter */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-1"
            title="Each notch scales difficulty: Tier 1 -> Tier 5 (Mastery) -> Tier 6 (Honours)"
          >
            {[1, 2, 3, 4, 5].map((step) => {
              const filled = subStreak >= step;
              const notchTier = (step + 1) as 2 | 3 | 4 | 5 | 6;
              const notchColor = TIER_RARITY_COLORS[notchTier === 6 ? 5 : notchTier];
              return (
                <div
                  key={step}
                  style={
                    filled
                      ? {
                          backgroundColor: notchColor.color,
                          borderColor: notchColor.borderColor,
                          boxShadow: '0 1px 0 var(--tactile-shadow)',
                        }
                      : {
                          backgroundColor: 'var(--bg-app)',
                          borderColor: 'var(--border-color)',
                        }
                  }
                  className="w-5 h-2.5 rounded-[4px] border-[1.5px] transition-colors"
                />
              );
            })}
          </div>

          <span
            style={{
              backgroundColor: activeRarity.bgHex,
              borderColor: activeRarity.borderColor,
              color: activeRarity.color,
              boxShadow: '0 2px 0 var(--tactile-shadow)',
            }}
            className="px-2.5 py-0.5 rounded-lg border-[1.5px] text-xs font-mono-eng tabular-nums font-bold"
          >
            {activeRarity.quality} · {subStreak}/5{subStreak > 5 ? '+' : ''}
          </span>
        </div>
      </div>

      {/* Per-Subject Streaks Breakdown Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono-eng font-bold uppercase tracking-wider opacity-70 mr-1">
            Sections ({completion.completedSubjects}/{completion.totalSubjects}):
          </span>
          {meta.subjects.map((subj) => {
            const sStreak = getSubjectStreak(progress, subj.id);
            const sDone = sStreak >= meta.targetDrills;
            const sRarity = TIER_RARITY_COLORS[getDifficultyTier(sStreak)];
            const isActive = subj.id === activeSubject?.id;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => onSelectSubject(subj.id)}
                style={{
                  backgroundColor: isActive ? sRarity.bgHex : 'var(--bg-app)',
                  borderColor: isActive ? sRarity.borderColor : 'var(--border-color)',
                  color: isActive || sStreak > 0 ? sRarity.color : 'var(--text-muted)',
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border text-[11px] font-mono-eng tabular-nums font-semibold transition-colors hover:opacity-100"
              >
                {sDone && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                <span>
                  {useEngText ? (
                    <EngText text={subj.label.replace(/^\d+\.\s*/, '')} />
                  ) : (
                    subj.label.replace(/^\d+\.\s*/, '')
                  )}
                </span>
                <span className="opacity-85">[{sStreak}/5]</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {completion.allCompleted && !progress.badgeEarned && (
            <span
              className="skewl-stamp-seal text-[11px] font-semibold"
              style={{ borderColor: TIER_RARITY_COLORS[6].color, color: TIER_RARITY_COLORS[6].color }}
            >
              <Stamp className="w-3 h-3" />
              <span>All Sections Clear · Clear Tier 6 for "{meta.badgeName}"</span>
            </span>
          )}
          {progress.badgeEarned && (
            <span
              className="skewl-stamp-seal text-[11px] font-bold"
              style={{ borderColor: TIER_RARITY_COLORS[6].color, color: TIER_RARITY_COLORS[6].color }}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Seal Earned: {meta.badgeName}</span>
            </span>
          )}
        </div>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1.5 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 opacity-80 font-mono-eng tabular-nums">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>
            Clear <strong className="tabular-nums">5/5</strong> in each section · Wrong answers cost 1 life (0/{maxLives} lives restarts the section).
          </span>
        </div>
        <span className="text-[10px] font-mono-eng opacity-70">
          {tierInfo.subtitle}
        </span>
      </div>

      {justLostLife && !justReset && (
        <div
          className="rounded-lg skewl-surface-soft border-[1.5px] px-3 py-2 text-xs font-semibold flex items-center gap-2 font-mono-eng tabular-nums"
          style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
        >
          <Heart className="w-4 h-4 shrink-0" />
          <span>
            −1 Life ({lives}/{maxLives} remaining). Inspect the worked step-by-step explanation below before continuing!
          </span>
        </div>
      )}

      {justReset && (
        <div
          className="rounded-lg skewl-surface-soft border-[1.5px] px-3 py-2 text-xs font-semibold flex items-center gap-2 font-mono-eng tabular-nums"
          style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span>
            Out of lives — section streak restarted at 0/5 (Tier 1 · Common) with {maxLives}/{maxLives} fresh lives.
          </span>
        </div>
      )}

      {justUnlockedBadge && (
        <div
          className="rounded-lg skewl-plaque px-3 py-2 text-xs font-bold flex items-center gap-2"
          style={{ borderColor: TIER_RARITY_COLORS[6].color, color: TIER_RARITY_COLORS[6].color }}
        >
          <Award className="w-4 h-4 shrink-0" />
          <span>
            Artifact Mastery Unlocked: You mastered every section and claimed "{meta.badgeName}"!
          </span>
        </div>
      )}
    </div>
  );
};
