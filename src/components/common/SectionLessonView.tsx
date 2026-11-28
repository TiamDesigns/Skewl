import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Lightbulb,
  ListChecks,
  RefreshCw,
  Sigma,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { formatCleanNumber, isNumericClose, normalizeAngleDeg } from '../../engine/curriculum';
import type { Mod1RatePlot } from '../../engine/circuitGenerators';
import {
  buildAnimatedSimplification,
  generateGuidedLessonExercise,
  generateSectionExample,
  getSectionLesson,
  type ExampleTier,
  type GuidedExerciseStep,
  type WorkedExample,
} from '../../engine/sectionLessons';
import { solveCircuit } from '../../engine/solver';
import type { ModuleId } from '../../engine/types';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { EngText } from './EngText';
import { MathTex } from './MathTex';

interface SectionLessonViewProps {
  moduleId: ModuleId;
  moduleNumber: number;
  subjectId: string;
  subjectLabel: string;
  streak: number;
  onStartPractice: () => void;
}

const RatePlotGraphic: React.FC<{ plot: Mod1RatePlot }> = ({ plot }) => {
  const W = 440;
  const H = 190;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const xMax = Math.max(plot.xMax, 1);
  const yMin = plot.yMin;
  const ySpan = Math.max(plot.yMax - plot.yMin, 1);

  const mapX = (x: number) => padL + (x / xMax) * innerW;
  const mapY = (y: number) => padT + innerH - ((y - yMin) / ySpan) * innerH;
  const zeroY = mapY(Math.max(yMin, Math.min(plot.yMax, 0)));

  const linePts = plot.points.map((pt) => `${mapX(pt.x).toFixed(1)},${mapY(pt.y).toFixed(1)}`).join(' ');
  const polyArea =
    plot.shadeArea && plot.points.length >= 2
      ? `${mapX(plot.points[0].x).toFixed(1)},${zeroY.toFixed(1)} ${linePts} ${mapX(
          plot.points[plot.points.length - 1].x,
        ).toFixed(1)},${zeroY.toFixed(1)}`
      : '';

  return (
    <div className="skewl-plaque p-3 space-y-1.5">
      <div className="text-[11px] font-mono-eng font-bold opacity-80">
        <EngText text={plot.title} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[460px] h-auto overflow-visible">
        <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="currentColor" strokeOpacity={0.35} />
        <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="currentColor" strokeOpacity={0.45} />
        {polyArea && <polygon points={polyArea} fill="var(--accent)" fillOpacity={0.18} />}
        {linePts && (
          <polyline
            points={linePts}
            fill="none"
            stroke="var(--accent-gold)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {plot.highlightX !== undefined && plot.highlightY !== undefined && (
          <g>
            <line
              x1={mapX(plot.highlightX)}
              y1={zeroY}
              x2={mapX(plot.highlightX)}
              y2={mapY(plot.highlightY)}
              stroke="var(--accent)"
              strokeDasharray="4 3"
              strokeWidth={1.4}
            />
            <circle
              cx={mapX(plot.highlightX)}
              cy={mapY(plot.highlightY)}
              r={4.5}
              fill="var(--accent)"
              stroke="#fff"
              strokeWidth={1.2}
            />
          </g>
        )}
        <text x={W - padR} y={H - 8} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.75}>
          {plot.xLabel}
        </text>
        <text x={padL + 4} y={padT + 8} textAnchor="start" fontSize={10} fill="currentColor" opacity={0.75}>
          {plot.yLabel}
        </text>
      </svg>
    </div>
  );
};

const ConceptDiagramVisual: React.FC<{
  kind: 'charge-integral' | 'damping-compare' | 'power-triangle';
  step: number;
}> = ({ kind, step }) => {
  if (kind === 'charge-integral') {
    return (
      <div className="skewl-plaque p-3 flex flex-col items-center">
        <svg viewBox="0 0 420 185" className="w-full max-w-[440px] h-auto">
          <line x1={48} y1={145} x2={380} y2={145} stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} />
          <line x1={48} y1={22} x2={48} y2={155} stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} />
          {step >= 2 && (
            <polygon
              points="48,145 320,38 320,145"
              fill="var(--accent)"
              fillOpacity={0.22}
              className="transition-all duration-300"
            />
          )}
          <line x1={48} y1={145} x2={320} y2={38} stroke="var(--accent-gold)" strokeWidth={3} strokeLinecap="round" />
          {step >= 1 && (
            <g>
              <line x1={184} y1={145} x2={184} y2={91.5} stroke="var(--accent)" strokeDasharray="4 3" strokeWidth={1.5} />
              <circle cx={184} cy={91.5} r={5} fill="var(--accent)" />
              <text x={190} y={85} fontSize={11} fontWeight="bold" fill="var(--accent)">
                t = 2s ⇒ 4 mA
              </text>
            </g>
          )}
          {step >= 2 && (
            <text x={235} y={125} fontSize={12} fontWeight="bold" fill="currentColor">
              Area = 16 mC
            </text>
          )}
          {step >= 3 && (
            <rect
              x={210}
              y={18}
              width={175}
              height={32}
              rx={6}
              fill="var(--bg-surface-soft)"
              stroke="var(--accent-gold)"
              strokeWidth={1.5}
            />
          )}
          {step >= 3 && (
            <text x={297} y={38} textAnchor="middle" fontSize={11} fontWeight="bold" fill="var(--accent-gold)">
              Δw = (5 V)(16 mC) = 80 mJ
            </text>
          )}
          <text x={375} y={162} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.75}>
            t (s)
          </text>
          <text x={54} y={24} fontSize={10} fill="currentColor" opacity={0.75}>
            i(t) (mA)
          </text>
        </svg>
      </div>
    );
  }

  if (kind === 'damping-compare') {
    return (
      <div className="skewl-plaque p-3 flex flex-col items-center">
        <svg viewBox="0 0 420 185" className="w-full max-w-[440px] h-auto">
          <line x1={42} y1={120} x2={385} y2={120} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.3} />
          <line x1={42} y1={20} x2={42} y2={165} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.3} />
          <path
            d="M42,35 Q125,95 375,118"
            fill="none"
            stroke={step === 1 ? 'var(--accent-gold)' : 'currentColor'}
            strokeOpacity={step === 1 ? 1 : 0.28}
            strokeWidth={step === 1 ? 3 : 1.6}
          />
          <path
            d="M42,35 Q92,112 245,120 L375,120"
            fill="none"
            stroke={step === 2 ? 'var(--accent)' : 'currentColor'}
            strokeOpacity={step === 2 ? 1 : 0.28}
            strokeWidth={step === 2 ? 3 : 1.6}
          />
          <path
            d="M42,35 C72,155 102,152 132,102 C158,136 184,110 212,124 C238,116 264,122 375,120"
            fill="none"
            stroke={step === 3 ? '#C85A48' : 'currentColor'}
            strokeOpacity={step === 3 ? 1 : 0.28}
            strokeWidth={step === 3 ? 3 : 1.6}
          />
          <text x={295} y={40} fontSize={10} fontWeight="bold" fill="var(--accent-gold)">
            Overdamped (α &gt; ω₀)
          </text>
          <text x={295} y={55} fontSize={10} fontWeight="bold" fill="var(--accent)">
            Critical (α = ω₀)
          </text>
          <text x={295} y={70} fontSize={10} fontWeight="bold" fill="#C85A48">
            Underdamped (α &lt; ω₀)
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="skewl-plaque p-3 flex flex-col items-center">
      <svg viewBox="0 0 420 190" className="w-full max-w-[440px] h-auto">
        <line x1={65} y1={145} x2={340} y2={145} stroke="var(--accent)" strokeWidth={3} />
        <text x={195} y={164} textAnchor="middle" fontSize={11} fontWeight="bold" fill="var(--accent)">
          P = 400 W (Real)
        </text>
        {step < 2 && (
          <>
            <line
              x1={310}
              y1={145}
              x2={310}
              y2={38}
              stroke="var(--accent-gold)"
              strokeWidth={2.6}
              strokeOpacity={step === 1 ? 0.5 : 1}
            />
            <line
              x1={65}
              y1={145}
              x2={310}
              y2={38}
              stroke="currentColor"
              strokeWidth={2.4}
              strokeOpacity={step === 1 ? 0.45 : 0.9}
            />
            <text x={318} y={92} fontSize={11} fontWeight="bold" fill="var(--accent-gold)">
              +Q_lag = 300 var
            </text>
            <text x={170} y={80} fontSize={11} fontWeight="bold" fill="currentColor">
              |S| = 500 VA
            </text>
          </>
        )}
        {step === 1 && (
          <g>
            <line x1={328} y1={38} x2={328} y2={142} stroke="#C85A48" strokeWidth={3} strokeDasharray="5 3" />
            <text x={335} y={122} fontSize={11} fontWeight="bold" fill="#C85A48">
              Q_C = −300
            </text>
          </g>
        )}
        {step >= 2 && (
          <text x={200} y={128} textAnchor="middle" fontSize={12} fontWeight="bold" fill="var(--accent)">
            Q_net = 0 var ⇒ |S_new| = P = 400 VA (Unity PF!)
          </text>
        )}
      </svg>
    </div>
  );
};

export const SectionLessonView: React.FC<SectionLessonViewProps> = ({
  moduleId,
  moduleNumber,
  subjectId,
  subjectLabel,
  streak,
  onStartPractice,
}) => {
  const lesson = useMemo(() => getSectionLesson(moduleId, subjectId), [moduleId, subjectId]);
  const walkthrough = useMemo(
    () => buildAnimatedSimplification(moduleId, subjectId),
    [moduleId, subjectId],
  );

  // Self-paced step-by-step walkthrough index (no auto-play timer)
  const [animIdx, setAnimIdx] = useState(0);

  // Worked examples state (3 tiers + seed refresh + progressive step reveal)
  const [exampleTier, setExampleTier] = useState<ExampleTier>(1);
  const [exampleSeed, setExampleSeed] = useState(0);
  const [revealedSteps, setRevealedSteps] = useState(1);
  const [exampleStageId, setExampleStageId] = useState<string>('');

  // Zero-penalty guided exercise state
  const [guidedSeed, setGuidedSeed] = useState(0);
  const [guidedChoiceById, setGuidedChoiceById] = useState<Record<string, string>>({});
  const [guidedNumericById, setGuidedNumericById] = useState<Record<string, string>>({});
  const [guidedStatusById, setGuidedStatusById] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [guidedHintOpenById, setGuidedHintOpenById] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setAnimIdx(0);
    setExampleTier(1);
    setRevealedSteps(1);
    setGuidedChoiceById({});
    setGuidedNumericById({});
    setGuidedStatusById({});
    setGuidedHintOpenById({});
  }, [moduleId, subjectId]);

  const examplesByTier = useMemo(() => {
    void exampleSeed;
    return [
      generateSectionExample(moduleId, subjectId, 1),
      generateSectionExample(moduleId, subjectId, 2),
      generateSectionExample(moduleId, subjectId, 3),
    ];
  }, [moduleId, subjectId, exampleSeed]);

  const activeExample: WorkedExample = examplesByTier[exampleTier - 1] ?? examplesByTier[0];

  useEffect(() => {
    setRevealedSteps(1);
    if (activeExample.stages && activeExample.stages.length > 0) {
      setExampleStageId(activeExample.stages[0].id);
    } else {
      setExampleStageId('');
    }
  }, [activeExample]);

  const guidedExercise = useMemo(
    () => generateGuidedLessonExercise(moduleId, subjectId, guidedSeed),
    [moduleId, subjectId, guidedSeed],
  );

  const safeAnimFrame = walkthrough.frames[animIdx] ?? walkthrough.frames[0];
  const animSolved = useMemo(() => {
    if (!safeAnimFrame?.netlist) return null;
    try {
      return solveCircuit(safeAnimFrame.netlist);
    } catch {
      return null;
    }
  }, [safeAnimFrame]);

  const activeExampleStage =
    activeExample.stages?.find((s) => s.id === exampleStageId) ?? activeExample.stages?.[0];
  const exampleNetlist = activeExampleStage?.netlist ?? activeExample.netlist;
  const exampleSolved = activeExampleStage?.solved ?? activeExample.solved;
  const allExampleStepsRevealed = revealedSteps >= activeExample.solutionSteps.length;

  const guidedSolvedCount = guidedExercise.steps.filter(
    (s) => guidedStatusById[s.id] === 'correct',
  ).length;
  const allGuidedSolved =
    guidedExercise.steps.length > 0 && guidedSolvedCount === guidedExercise.steps.length;

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCheckGuidedStep = (step: GuidedExerciseStep) => {
    if (step.kind === 'choice') {
      const picked = guidedChoiceById[step.id];
      if (!picked) return;
      const ok = picked === step.correctOptionId;
      setGuidedStatusById((prev) => ({ ...prev, [step.id]: ok ? 'correct' : 'wrong' }));
      return;
    }

    const raw = (guidedNumericById[step.id] ?? '').trim();
    const num = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(num)) {
      setGuidedStatusById((prev) => ({ ...prev, [step.id]: 'wrong' }));
      return;
    }
    const ok = step.isAngle
      ? Math.abs(normalizeAngleDeg(num - step.expected)) <= 3.5
      : isNumericClose(num, step.expected, 0.04, 0.1);
    setGuidedStatusById((prev) => ({ ...prev, [step.id]: ok ? 'correct' : 'wrong' }));
  };

  return (
    <div className="space-y-5">
      {/* Chapter Title & Section Navigation Banner */}
      <div className="skewl-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-eng">
              <span
                className="px-2 py-0.5 rounded border font-bold uppercase"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                Quest {moduleNumber} · <EngText text={subjectLabel} />
              </span>
              <span className="opacity-70">Streak: {streak}</span>
              {lesson.textbookRef && (
                <span className="inline-flex items-center gap-1 opacity-80">
                  <BookOpen className="w-3 h-3" />
                  <EngText text={lesson.textbookRef} />
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">
              <EngText text={lesson.title} />
            </h2>
            <p className="text-xs sm:text-sm opacity-80">
              <EngText text={lesson.subtitle} />
            </p>
          </div>

          <button
            type="button"
            onClick={onStartPractice}
            className="inline-flex items-center gap-2 px-3.5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold shrink-0"
          >
            <span>Go to Practice Drills</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {[
            ['lesson-reading', '1. Chapter Reading'],
            ['lesson-animation', '2. Step-by-Step Walkthrough'],
            ['lesson-examples', '3. Worked Examples (3)'],
            ['lesson-guided', '4. Guided Exercise (No Penalty)'],
          ].map(([anchorId, label]) => (
            <button
              key={anchorId}
              type="button"
              onClick={() => jumpTo(anchorId)}
              className="px-2.5 py-1 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold hover:opacity-100"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: TEXTBOOK READING, FORMULAS & RECIPE */}
      <section id="lesson-reading" className="skewl-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
          <h3 className="text-base font-display-ghibli font-bold">1. Textbook Grounding &amp; Key Theory</h3>
        </div>

        <div className="skewl-plaque p-3.5 text-xs sm:text-sm leading-relaxed">
          <EngText text={lesson.summary} />
        </div>

        {lesson.readingSections && lesson.readingSections.length > 0 && (
          <div className="space-y-3">
            {lesson.readingSections.map((sec, idx) => (
              <div key={idx} className="skewl-plaque p-3.5 space-y-2.5">
                <h4 className="text-sm font-display-ghibli font-bold" style={{ color: 'var(--accent-gold)' }}>
                  <EngText text={sec.heading} />
                </h4>
                {sec.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="text-xs sm:text-sm leading-relaxed opacity-90">
                    <EngText text={p} />
                  </p>
                ))}
                {sec.formula && (
                  <div
                    className="p-2.5 rounded-lg border skewl-surface space-y-1"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div className="text-[10px] font-mono-eng uppercase font-bold opacity-70">
                      <EngText text={sec.formula.label} />
                    </div>
                    <MathTex tex={sec.formula.tex} block />
                    {sec.formula.note && (
                      <p className="text-[11px] opacity-75">
                        <EngText text={sec.formula.note} />
                      </p>
                    )}
                  </div>
                )}
                {sec.callout && (
                  <div
                    className="flex items-start gap-2 p-2.5 rounded-lg border text-xs"
                    style={{
                      borderColor: 'var(--accent)',
                      backgroundColor: 'rgba(92, 141, 98, 0.08)',
                    }}
                  >
                    <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                    <span>
                      <EngText text={sec.callout} />
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {lesson.referenceTable && (
          <div className="skewl-plaque p-3.5 space-y-2">
            <div className="text-xs font-mono-eng font-bold uppercase opacity-80">
              <EngText text={lesson.referenceTable.title} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b font-mono-eng text-[11px]" style={{ borderColor: 'var(--border-color)' }}>
                    {lesson.referenceTable.columns.map((col, idx) => (
                      <th key={idx} className="py-1.5 pr-3">
                        <EngText text={col} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lesson.referenceTable.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-1.5 pr-3 font-mono-eng text-[11px]">
                          <EngText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="skewl-plaque p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase opacity-80">
              <Sigma className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
              <span>Essential Formulas</span>
            </div>
            <div className="space-y-2">
              {lesson.keyFormulas.map((f, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded border skewl-surface space-y-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] font-bold">
                    <EngText text={f.label} />
                  </div>
                  <MathTex tex={f.tex} block />
                  {f.note && (
                    <div className="text-[11px] opacity-75">
                      <EngText text={f.note} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="skewl-plaque p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase opacity-80">
                <ListChecks className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Step-by-Step Solving Method</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                {lesson.methodSteps.map((s, idx) => (
                  <li key={idx}>
                    <EngText text={s} />
                  </li>
                ))}
              </ol>
            </div>

            <div className="skewl-plaque p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase opacity-80">
                <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--accent-terracotta)' }} />
                <span>Common Pitfalls to Avoid</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-xs leading-relaxed opacity-90">
                {lesson.commonPitfalls.map((pit, idx) => (
                  <li key={idx}>
                    <EngText text={pit} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: SELF-PACED STEP-BY-STEP WALKTHROUGH */}
      <section id="lesson-animation" className="skewl-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
              <h3 className="text-base font-display-ghibli font-bold">
                2. <EngText text={walkthrough.title} />
              </h3>
            </div>
            <p className="text-xs opacity-75">
              <EngText text={walkthrough.subtitle} />
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={animIdx === 0}
              onClick={() => setAnimIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-40"
              title="Previous stage"
              aria-label="Previous stage"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2.5 py-1 skewl-plaque text-[11px] font-mono-eng font-bold tabular-nums">
              Step {animIdx + 1} of {walkthrough.frames.length}
            </span>
            <button
              type="button"
              disabled={animIdx >= walkthrough.frames.length - 1}
              onClick={() =>
                setAnimIdx((i) => Math.min(walkthrough.frames.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-40"
              title="Next stage"
              aria-label="Next stage"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {walkthrough.frames.map((fr, idx) => (
            <button
              key={fr.id}
              type="button"
              onClick={() => setAnimIdx(idx)}
              className={`px-2.5 py-1 skewl-tactile-btn text-xs font-bold ${
                idx === animIdx ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80'
              }`}
            >
              <EngText text={fr.stepLabel} />
            </button>
          ))}
        </div>

        {safeAnimFrame && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5 skewl-plaque p-3.5 space-y-2.5">
              <span
                className="skewl-stamp-seal text-[10px] font-mono-eng font-bold"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                <EngText text={safeAnimFrame.badge} />
              </span>
              <p className="text-xs sm:text-sm leading-relaxed">
                <EngText text={safeAnimFrame.caption} />
              </p>
              {safeAnimFrame.equationTex && (
                <div className="p-2 rounded border skewl-surface" style={{ borderColor: 'var(--border-subtle)' }}>
                  <MathTex tex={safeAnimFrame.equationTex} block />
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              {safeAnimFrame.netlist ? (
                <CircuitSchematicSVG
                  netlist={safeAnimFrame.netlist}
                  solved={animSolved}
                  showSolvedValues={false}
                  registerActive={false}
                />
              ) : (
                safeAnimFrame.visualKind && (
                  <ConceptDiagramVisual
                    kind={safeAnimFrame.visualKind}
                    step={safeAnimFrame.visualStep ?? animIdx}
                  />
                )
              )}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: MULTIPLE WORKED EXAMPLES (TIER 1..3 + STEP REVEAL) */}
      <section id="lesson-examples" className="skewl-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <h3 className="text-base font-display-ghibli font-bold">
              3. Worked Examples (Tiers 1–3)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([1, 2, 3] as ExampleTier[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setExampleTier(t)}
                className={`px-2.5 py-1 skewl-tactile-btn text-xs font-bold ${
                  exampleTier === t ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                }`}
              >
                Example {t} (Tier {t})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setExampleSeed((s) => s + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
              title="Regenerate fresh numerical values for all 3 examples"
            >
              <RefreshCw className="w-3 h-3" />
              <span>New Numbers</span>
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <h4 className="text-sm font-display-ghibli font-bold">
            <EngText text={activeExample.title} />
          </h4>
          <p className="text-xs sm:text-sm opacity-90">
            <EngText text={activeExample.prompt} />
          </p>
          {activeExample.givenSummary && (
            <div className="skewl-plaque px-3 py-2 text-xs font-mono-eng">
              <EngText text={activeExample.givenSummary} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {(exampleNetlist || activeExample.plotData) && (
            <div className="lg:col-span-6 space-y-2">
              {activeExample.stages && activeExample.stages.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeExample.stages.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setExampleStageId(st.id)}
                      className={`px-2 py-0.5 skewl-tactile-btn text-[11px] font-mono-eng font-bold ${
                        (activeExampleStage?.id ?? '') === st.id
                          ? 'skewl-accent-bg text-white'
                          : 'skewl-surface-soft'
                      }`}
                    >
                      <EngText text={st.label} />
                    </button>
                  ))}
                </div>
              )}

              {exampleNetlist && (
                <CircuitSchematicSVG
                  netlist={exampleNetlist}
                  solved={exampleSolved}
                  showSolvedValues={
                    allExampleStepsRevealed &&
                    Boolean(exampleSolved?.valid && Object.keys(exampleSolved.nodeVoltages ?? {}).length > 0)
                  }
                  registerActive={false}
                />
              )}

              {activeExample.plotData && <RatePlotGraphic plot={activeExample.plotData} />}
            </div>
          )}

          <div
            className={`${exampleNetlist || activeExample.plotData ? 'lg:col-span-6' : 'lg:col-span-12'} skewl-plaque p-3.5 space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono-eng font-bold uppercase opacity-75">
                Solution Steps ({Math.min(revealedSteps, activeExample.solutionSteps.length)}/
                {activeExample.solutionSteps.length})
              </span>
              <div className="flex items-center gap-1.5">
                {!allExampleStepsRevealed && (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedSteps((n) => Math.min(activeExample.solutionSteps.length, n + 1))
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-accent-bg text-white text-[11px] font-bold"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Next Step</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setRevealedSteps(
                      allExampleStepsRevealed ? 1 : activeExample.solutionSteps.length,
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                >
                  {allExampleStepsRevealed ? (
                    <>
                      <EyeOff className="w-3 h-3" />
                      <span>Collapse</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3 h-3" />
                      <span>Reveal All</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm leading-relaxed">
              {activeExample.solutionSteps.slice(0, revealedSteps).map((step, i) => (
                <li key={i} className="p-2 rounded border skewl-surface" style={{ borderColor: 'var(--border-subtle)' }}>
                  <EngText text={step} />
                </li>
              ))}
            </ol>

            {allExampleStepsRevealed && activeExample.finalAnswers.length > 0 && (
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px] font-mono-eng font-bold uppercase opacity-75">
                  Final Verified Answers
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeExample.finalAnswers.map((ans, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded border font-mono-eng text-xs font-bold"
                      style={{
                        borderColor: 'var(--accent)',
                        backgroundColor: 'rgba(92, 141, 98, 0.12)',
                      }}
                    >
                      <EngText text={ans} />
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 4: ZERO-PENALTY INTERACTIVE GUIDED EXERCISE */}
      <section id="lesson-guided" className="skewl-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-base font-display-ghibli font-bold">
                4. <EngText text={guidedExercise.title} />
              </h3>
              <span
                className="skewl-stamp-seal text-[10px] font-mono-eng font-bold"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                ZERO PENALTY · NO HEARTS LOST
              </span>
            </div>
            <p className="text-xs opacity-75">
              <EngText text={guidedExercise.overview} />
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setGuidedSeed((s) => s + 1);
              setGuidedChoiceById({});
              setGuidedNumericById({});
              setGuidedStatusById({});
              setGuidedHintOpenById({});
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
          >
            <RefreshCw className="w-3 h-3" />
            <span>New Exercise Variant</span>
          </button>
        </div>

        {guidedExercise.baseNetlist && (
          <CircuitSchematicSVG
            netlist={guidedExercise.baseNetlist}
            showSolvedValues={false}
            registerActive={false}
          />
        )}

        <div className="space-y-3">
          {guidedExercise.steps.map((step) => {
            const status = guidedStatusById[step.id];
            const hintOpen = Boolean(guidedHintOpenById[step.id]);
            return (
              <div
                key={step.id}
                className="skewl-plaque p-3.5 space-y-2.5"
                style={{
                  borderColor:
                    status === 'correct'
                      ? 'var(--accent)'
                      : status === 'wrong'
                        ? 'var(--accent-terracotta)'
                        : undefined,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold">
                    <EngText text={step.title} />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setGuidedHintOpenById((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                  >
                    <HelpCircle className="w-3 h-3" style={{ color: 'var(--accent-gold)' }} />
                    <span>{hintOpen ? 'Hide Hint' : 'Hint'}</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm opacity-90">
                  <EngText text={step.prompt} />
                </p>

                {hintOpen && (
                  <div
                    className="p-2 rounded border text-xs flex items-start gap-1.5"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      backgroundColor: 'rgba(212, 163, 89, 0.1)',
                    }}
                  >
                    <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                    <span>
                      <EngText text={step.hint} />
                    </span>
                  </div>
                )}

                {step.stageNetlist && (
                  <CircuitSchematicSVG
                    netlist={step.stageNetlist}
                    showSolvedValues={false}
                    registerActive={false}
                  />
                )}

                {step.kind === 'choice' ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {step.options.map((opt) => {
                        const selected = guidedChoiceById[step.id] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setGuidedChoiceById((prev) => ({ ...prev, [step.id]: opt.id }))
                            }
                            className={`p-2 rounded-lg border text-left text-xs font-semibold transition-colors ${
                              selected ? 'skewl-accent-bg text-white border-transparent' : 'skewl-surface'
                            }`}
                          >
                            <EngText text={opt.label} />
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={!guidedChoiceById[step.id]}
                      onClick={() => handleCheckGuidedStep(step)}
                      className="px-3 py-1 skewl-tactile-btn skewl-surface-soft text-xs font-bold disabled:opacity-40"
                    >
                      Check Step
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={guidedNumericById[step.id] ?? ''}
                      onChange={(e) =>
                        setGuidedNumericById((prev) => ({ ...prev, [step.id]: e.target.value }))
                      }
                      placeholder={`Value (${step.unit || 'number'})`}
                      className="w-40 px-2.5 py-1 rounded border text-xs font-mono-eng skewl-surface"
                      style={{ borderColor: 'var(--border-color)' }}
                    />
                    <span className="text-xs font-mono-eng opacity-75">{step.unit}</span>
                    <button
                      type="button"
                      onClick={() => handleCheckGuidedStep(step)}
                      className="px-3 py-1 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
                    >
                      Check Step
                    </button>
                  </div>
                )}

                {status === 'wrong' && (
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--accent-terracotta)' }}>
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Not quite right — no penalty or heart lost! Try opening the hint above and
                      re-checking signs/units.
                    </span>
                  </div>
                )}

                {status === 'correct' && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Correct!
                        {step.kind === 'numeric' &&
                          ` (Expected ${formatCleanNumber(step.expected, 3)}${step.unit ? ` ${step.unit}` : ''})`}
                      </span>
                    </div>
                    <p className="text-xs opacity-85">
                      <EngText text={step.explanation} />
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {allGuidedSolved && (
          <div
            className="skewl-plaque p-4 flex flex-wrap items-center justify-between gap-3"
            style={{ borderColor: 'var(--accent)' }}
          >
            <div className="space-y-0.5">
              <div className="text-sm font-display-ghibli font-bold" style={{ color: 'var(--accent)' }}>
                Guided Exercise Complete!
              </div>
              <p className="text-xs opacity-80">
                You completed all {guidedExercise.steps.length} guided steps without penalty. Ready to
                test yourself for streak credit?
              </p>
            </div>
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              <span>Start Graded Practice</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
