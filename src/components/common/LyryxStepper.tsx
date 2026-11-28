import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Eye, Lock, XCircle } from 'lucide-react';

export interface LyryxStepDef {
  id: string;
  title: string;
  subtitle?: string;
  status: 'locked' | 'active' | 'passed' | 'revealed';
  summary?: string;
  errorMessage?: string | null;
  renderBody: () => React.ReactNode;
  onCheck?: () => void;
  checkLabel?: string;
  canCheck?: boolean;
  onRevealAndContinue?: () => void;
}

interface LyryxStepperProps {
  steps: LyryxStepDef[];
  mistakesOnActiveStep?: number;
  headerBadge?: string;
}

export const LyryxStepper: React.FC<LyryxStepperProps> = ({
  steps,
  mistakesOnActiveStep = 0,
  headerBadge,
}) => {
  const [expandedPast, setExpandedPast] = useState<Record<string, boolean>>({});
  const activeIdx = steps.findIndex((s) => s.status === 'active');

  return (
    <div className="space-y-3">
      {/* Compact Step Progress Strip (Lyryx-style progression visibility) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((s, idx) => {
            const passed = s.status === 'passed';
            const revealed = s.status === 'revealed';
            const active = s.status === 'active';
            return (
              <div
                key={s.id}
                style={{
                  borderColor: active
                    ? 'var(--accent-gold)'
                    : passed
                      ? 'var(--accent)'
                      : revealed
                        ? 'var(--accent-terracotta)'
                        : 'var(--border-subtle)',
                  backgroundColor: active
                    ? 'var(--bg-surface-soft)'
                    : passed
                      ? 'rgba(92, 141, 98, 0.14)'
                      : undefined,
                  color: active
                    ? 'var(--accent-gold)'
                    : passed
                      ? 'var(--accent)'
                      : undefined,
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono-eng font-bold ${
                  s.status === 'locked' ? 'opacity-45' : ''
                }`}
                title={s.title}
              >
                <span>{idx + 1}</span>
                {passed && <CheckCircle2 className="w-3 h-3" />}
                {revealed && <Eye className="w-3 h-3" style={{ color: 'var(--accent-terracotta)' }} />}
                {s.status === 'locked' && <Lock className="w-2.5 h-2.5" />}
              </div>
            );
          })}
        </div>
        {headerBadge && (
          <span className="text-[10px] font-mono-eng font-bold opacity-75">{headerBadge}</span>
        )}
      </div>

      {/* Collapsed Completed / Revealed Steps */}
      {steps.map((s, idx) => {
        if (s.status !== 'passed' && s.status !== 'revealed') return null;
        const isExpanded = Boolean(expandedPast[s.id]);
        const passed = s.status === 'passed';
        return (
          <div
            key={s.id}
            className="rounded-lg border skewl-surface-soft overflow-hidden"
            style={{
              borderColor: passed ? 'var(--accent)' : 'var(--accent-gold)',
            }}
          >
            <button
              type="button"
              onClick={() => setExpandedPast((p) => ({ ...p, [s.id]: !p[s.id] }))}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-black/5"
            >
              <div className="flex items-center gap-2 min-w-0">
                {passed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                )}
                <span className="font-bold truncate">
                  Step {idx + 1}: {s.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {s.summary && (
                  <span className="font-mono-eng tabular-nums text-[11px] opacity-85 hidden sm:inline">
                    {s.summary}
                  </span>
                )}
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-65" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-65" />
                )}
              </div>
            </button>
            {isExpanded && (
              <div
                className="px-3 pb-3 pt-2 border-t text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {s.summary && (
                  <div className="sm:hidden mb-2 font-mono-eng tabular-nums text-[11px] font-bold">
                    {s.summary}
                  </div>
                )}
                {s.renderBody()}
              </div>
            )}
          </div>
        );
      })}

      {/* Active Single Step Card */}
      {activeIdx >= 0 && (() => {
        const activeStep = steps[activeIdx];
        return (
          <div
            className="rounded-[10px] border-[1.5px] skewl-surface p-3.5 space-y-3"
            style={{ borderColor: 'var(--accent-gold)' }}
          >
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  Step {activeIdx + 1} of {steps.length}
                </span>
              </div>
              <h4 className="text-sm font-display-ghibli font-bold">{activeStep.title}</h4>
              {activeStep.subtitle && (
                <p className="text-[11px] opacity-80 leading-relaxed">{activeStep.subtitle}</p>
              )}
            </div>

            <div>{activeStep.renderBody()}</div>

            {activeStep.errorMessage && (
              <div
                className="p-2.5 rounded-lg border text-xs flex items-start gap-2 font-semibold"
                style={{
                  borderColor: 'var(--accent-terracotta)',
                  color: 'var(--accent-terracotta)',
                  backgroundColor: 'rgba(200, 90, 72, 0.08)',
                }}
              >
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{activeStep.errorMessage}</span>
              </div>
            )}

            {activeStep.onCheck && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={activeStep.canCheck === false}
                  onClick={activeStep.onCheck}
                  className="flex-1 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold disabled:opacity-40"
                >
                  {activeStep.checkLabel ?? `Check Step ${activeIdx + 1}`}
                </button>
                {mistakesOnActiveStep >= 1 && activeStep.onRevealAndContinue && (
                  <button
                    type="button"
                    onClick={activeStep.onRevealAndContinue}
                    className="inline-flex items-center gap-1 py-2 px-3 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold"
                    style={{ color: 'var(--accent-gold)' }}
                    title="Show this step's answer and unlock the next step"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Show Solution &amp; Continue</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
