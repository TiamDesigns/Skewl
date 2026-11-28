import React, { useEffect } from 'react';
import { ArrowRight, Award, BookOpen, HeartCrack, RefreshCw, Sparkles } from 'lucide-react';
export interface SectionModalNextRef {
  moduleId: string;
  moduleMeta: {
    number: number;
    shortTitle: string;
  };
  subject: {
    id: string;
    label: string;
  };
}

interface SectionCompleteModalProps {
  open: boolean;
  completedSectionTitle: string;
  moduleNumber: number;
  badgeEarned: boolean;
  badgeName: string;
  courseCode?: string;
  nextSection: SectionModalNextRef | null;
  onGoToNextSection: (next: SectionModalNextRef) => void;
  onStayInSection: () => void;
}

export const SectionCompleteModal: React.FC<SectionCompleteModalProps> = ({
  open,
  completedSectionTitle,
  moduleNumber,
  badgeEarned,
  badgeName,
  courseCode = 'ELG 2138',
  nextSection,
  onGoToNextSection,
  onStayInSection,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onStayInSection();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onStayInSection]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onStayInSection();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
    >
      <div
        className="w-full max-w-md skewl-card p-5 sm:p-6 space-y-4"
        role="dialog"
        aria-modal="true"
        aria-label="Section Completed"
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl border-[1.5px] flex items-center justify-center shrink-0 skewl-surface-soft"
            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
          >
            {badgeEarned ? <Award className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
          </div>
          <div>
            <div
              className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-gold)' }}
            >
              Quest {moduleNumber} · Section Complete (5/5)
            </div>
            <h2 className="text-lg font-display-ghibli font-bold leading-snug mt-0.5">
              {completedSectionTitle.replace(/^\d+\.\s*/, '')} Mastered!
            </h2>
          </div>
        </div>

        <p className="text-xs opacity-85 leading-relaxed">
          You cleared all 5 assignment-level challenges for this section with your lives intact.
          {badgeEarned ? ` Quest seal "${badgeName}" is also unlocked!` : ''}
        </p>

        {nextSection ? (
          <div
            className="skewl-plaque p-3 space-y-1 text-xs"
            style={{ borderColor: 'var(--accent)' }}
          >
            <div className="text-[10px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
              Up Next
            </div>
            <div className="font-display-ghibli font-bold">
              Quest {nextSection.moduleMeta.number} ·{' '}
              {nextSection.subject.label.replace(/^\d+\.\s*/, '')}
            </div>
            <div className="text-[11px] opacity-75">{nextSection.moduleMeta.shortTitle}</div>
          </div>
        ) : (
          <div
            className="skewl-plaque p-3 text-xs font-bold"
            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
          >
            All {courseCode} curriculum sections completed! You can continue practicing Honours Tier 6 challenges anytime.
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          {nextSection && (
            <button
              type="button"
              onClick={() => onGoToNextSection(nextSection)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              <span>Continue to Next Section</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onStayInSection}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
          >
            <span>{nextSection ? 'Stay Here (Tier 6 Honours)' : 'Continue'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface OutOfLivesModalProps {
  open: boolean;
  sectionTitle: string;
  onReviewLesson: () => void;
  onRestartPractice: () => void;
}

export const OutOfLivesModal: React.FC<OutOfLivesModalProps> = ({
  open,
  sectionTitle,
  onReviewLesson,
  onRestartPractice,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
      <div
        className="w-full max-w-md skewl-card p-5 sm:p-6 space-y-4"
        role="dialog"
        aria-modal="true"
        aria-label="Out of Lives — Section Restarted"
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl border-[1.5px] flex items-center justify-center shrink-0 skewl-surface-soft"
            style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
          >
            <HeartCrack className="w-5 h-5" />
          </div>
          <div>
            <div
              className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-terracotta)' }}
            >
              Out of Lives (0/3)
            </div>
            <h2 className="text-lg font-display-ghibli font-bold leading-snug mt-0.5">
              Section Restarted: {sectionTitle.replace(/^\d+\.\s*/, '')}
            </h2>
          </div>
        </div>

        <p className="text-xs opacity-85 leading-relaxed">
          All 3 lives were used on this section, so your section streak reset to{' '}
          <strong className="font-mono-eng">0/5 (Tier 1)</strong> and your{' '}
          <strong className="font-mono-eng">3/3</strong> lives are restored. Review the lesson &amp;
          worked examples or jump right back in!
        </p>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={onReviewLesson}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Review Lesson &amp; Examples</span>
          </button>
          <button
            type="button"
            onClick={onRestartPractice}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Restart Practice (Tier 1)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
