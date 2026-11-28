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
import { formatHex32, parseNumericToken } from '../../engine/ceg3136/curriculum';
import {
  generateCegGuidedExercise,
  generateCegSectionExample,
  getCegSectionLesson,
} from '../../engine/ceg3136/lessons';
import type { CegExampleTier, CegGuidedStep, CegModuleId } from '../../engine/ceg3136/types';
import { MathTex } from '../common/MathTex';
import { useActiveCode } from './ActiveCodeContext';
import { ArchInlineText, CodeBlockView, MemoryByteTable } from './CodeBlockView';
import { RegisterBitfieldDiagram } from './RegisterBitfieldDiagram';

interface CegSectionLessonViewProps {
  moduleId: CegModuleId;
  moduleNumber: number;
  subjectId: string;
  subjectLabel: string;
  streak: number;
  onStartPractice: () => void;
}

export const CegSectionLessonView: React.FC<CegSectionLessonViewProps> = ({
  moduleId,
  moduleNumber,
  subjectId,
  subjectLabel,
  streak,
  onStartPractice,
}) => {
  const { setActiveCode } = useActiveCode();
  const lesson = useMemo(() => getCegSectionLesson(moduleId, subjectId), [moduleId, subjectId]);

  const [animIdx, setAnimIdx] = useState(0);
  const [exampleTier, setExampleTier] = useState<CegExampleTier>(1);
  const [exampleSeed, setExampleSeed] = useState(0);
  const [revealedSteps, setRevealedSteps] = useState(1);

  const [guidedSeed, setGuidedSeed] = useState(0);
  const [guidedChoiceById, setGuidedChoiceById] = useState<Record<string, string>>({});
  const [guidedTextById, setGuidedTextById] = useState<Record<string, string>>({});
  const [guidedStatusById, setGuidedStatusById] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [guidedHintOpenById, setGuidedHintOpenById] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setAnimIdx(0);
    setExampleTier(1);
    setRevealedSteps(1);
    setGuidedChoiceById({});
    setGuidedTextById({});
    setGuidedStatusById({});
    setGuidedHintOpenById({});
  }, [moduleId, subjectId]);

  const examplesByTier = useMemo(
    () => [
      generateCegSectionExample(moduleId, subjectId, 1, exampleSeed),
      generateCegSectionExample(moduleId, subjectId, 2, exampleSeed),
      generateCegSectionExample(moduleId, subjectId, 3, exampleSeed),
    ],
    [moduleId, subjectId, exampleSeed],
  );

  const activeExample = examplesByTier[exampleTier - 1] ?? examplesByTier[0];
  useEffect(() => {
    setRevealedSteps(1);
  }, [activeExample]);

  const guidedExercise = useMemo(
    () => generateCegGuidedExercise(moduleId, subjectId, guidedSeed),
    [moduleId, subjectId, guidedSeed],
  );

  const safeFrame = lesson.walkthroughFrames[animIdx] ?? lesson.walkthroughFrames[0];

  // Register walkthrough or worked example code in Trace Workbench context
  useEffect(() => {
    const snippet =
      activeExample.codeBlock ??
      safeFrame?.codeBlock ??
      lesson.readingSections.find((s) => s.codeBlock)?.codeBlock;
    if (snippet) {
      setActiveCode({
        title: `${lesson.title}`,
        language: snippet.language,
        code: snippet.code,
        allowAutoStep: true,
      });
    } else {
      setActiveCode(null);
    }
    return () => setActiveCode(null);
  }, [activeExample, safeFrame, lesson, setActiveCode]);

  const allExampleStepsRevealed = revealedSteps >= activeExample.solutionSteps.length;
  const guidedSolvedCount = guidedExercise.steps.filter(
    (s) => guidedStatusById[s.id] === 'correct',
  ).length;
  const allGuidedSolved =
    guidedExercise.steps.length > 0 && guidedSolvedCount === guidedExercise.steps.length;

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCheckGuidedStep = (step: CegGuidedStep) => {
    if (step.kind === 'choice') {
      const picked = guidedChoiceById[step.id];
      if (!picked) return;
      const ok = picked === step.correctOptionId;
      setGuidedStatusById((prev) => ({ ...prev, [step.id]: ok ? 'correct' : 'wrong' }));
      return;
    }

    const raw = (guidedTextById[step.id] ?? '').trim();
    const exp = (step.expectedValue ?? '').trim();
    let ok = false;
    if (step.acceptFormat === 'hex') {
      const pUser = parseNumericToken(raw);
      const pExp = parseNumericToken(exp);
      ok = pUser !== null && pExp !== null && (pUser >>> 0) === (pExp >>> 0);
    } else if (step.acceptFormat === 'dec') {
      const pUser = parseNumericToken(raw);
      const pExp = parseNumericToken(exp);
      ok = pUser !== null && pExp !== null && pUser === pExp;
    } else {
      ok = raw.toUpperCase() === exp.toUpperCase();
    }
    setGuidedStatusById((prev) => ({ ...prev, [step.id]: ok ? 'correct' : 'wrong' }));
  };

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div className="skewl-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-eng">
              <span
                className="px-2 py-0.5 rounded border font-bold uppercase"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                Quest {moduleNumber} · {subjectLabel}
              </span>
              <span className="opacity-70">Streak: {streak}</span>
              <span className="inline-flex items-center gap-1 opacity-80">
                <BookOpen className="w-3 h-3" />
                {lesson.textbookRef}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">{lesson.title}</h2>
            <p className="text-xs sm:text-sm opacity-80">{lesson.subtitle}</p>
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
            ['ceg-lesson-reading', '1. Lecture Reading'],
            ['ceg-lesson-walkthrough', '2. Step-by-Step Walkthrough'],
            ['ceg-lesson-examples', '3. Worked Examples (3)'],
            ['ceg-lesson-guided', '4. Guided Exercise (No Penalty)'],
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

      {/* SECTION 1: LECTURE READING & THEORY */}
      <section id="ceg-lesson-reading" className="skewl-card p-4 sm:p-5 space-y-4">
        <div
          className="flex items-center gap-2 border-b pb-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
          <h3 className="text-base font-display-ghibli font-bold">
            1. Lecture Grounding &amp; Architecture Reference
          </h3>
        </div>

        <div className="skewl-plaque p-3.5 text-xs sm:text-sm leading-relaxed">
          <ArchInlineText text={lesson.summary} />
        </div>

        <div className="space-y-3">
          {lesson.readingSections.map((sec, idx) => (
            <div key={idx} className="skewl-plaque p-3.5 space-y-2.5">
              <h4
                className="text-sm font-display-ghibli font-bold"
                style={{ color: 'var(--accent-gold)' }}
              >
                {sec.heading}
              </h4>
              {sec.paragraphs.map((p, pIdx) => (
                <p key={pIdx} className="text-xs sm:text-sm leading-relaxed opacity-90">
                  <ArchInlineText text={p} />
                </p>
              ))}
              {sec.registerMap && <RegisterBitfieldDiagram spec={sec.registerMap} />}
              {sec.codeBlock && (
                <CodeBlockView
                  code={sec.codeBlock.code}
                  language={sec.codeBlock.language}
                  title={sec.codeBlock.title}
                />
              )}
              {sec.formula && (
                <div
                  className="p-2.5 rounded-lg border skewl-surface space-y-1"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="text-[10px] font-mono-eng uppercase font-bold opacity-70">
                    {sec.formula.label}
                  </div>
                  <MathTex tex={sec.formula.tex} block />
                  {sec.formula.note && (
                    <p className="text-[11px] opacity-75">
                      <ArchInlineText text={sec.formula.note} />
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
                  <ArchInlineText text={sec.callout} />
                </div>
              )}
            </div>
          ))}
        </div>

        {lesson.referenceTable && (
          <div className="skewl-plaque p-3.5 space-y-2">
            <div className="text-xs font-mono-eng font-bold uppercase opacity-80">
              {lesson.referenceTable.title}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b font-mono-eng text-[11px]"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    {lesson.referenceTable.columns.map((col, idx) => (
                      <th key={idx} className="py-1.5 pr-3">
                        {col}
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
                          {cell}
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
              <span>Essential Formulas &amp; Identities</span>
            </div>
            <div className="space-y-2">
              {lesson.keyFormulas.map((f, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded border skewl-surface space-y-1"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="text-[11px] font-bold">{f.label}</div>
                  <MathTex tex={f.tex} block />
                  {f.note && <div className="text-[11px] opacity-75">{f.note}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="skewl-plaque p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase opacity-80">
                <ListChecks className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Step-by-Step Analysis Method</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                {lesson.methodSteps.map((s, idx) => (
                  <li key={idx}>
                    <ArchInlineText text={s} />
                  </li>
                ))}
              </ol>
            </div>

            <div className="skewl-plaque p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase opacity-80">
                <AlertTriangle
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--accent-terracotta)' }}
                />
                <span>Common Exam Pitfalls</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-xs leading-relaxed opacity-90">
                {lesson.commonPitfalls.map((pit, idx) => (
                  <li key={idx}>
                    <ArchInlineText text={pit} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: STEP-BY-STEP WALKTHROUGH */}
      <section id="ceg-lesson-walkthrough" className="skewl-card p-4 sm:p-5 space-y-3">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
              <h3 className="text-base font-display-ghibli font-bold">
                2. {lesson.walkthroughTitle}
              </h3>
            </div>
            <p className="text-xs opacity-75">{lesson.walkthroughSubtitle}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={animIdx === 0}
              onClick={() => setAnimIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2.5 py-1 skewl-plaque text-[11px] font-mono-eng font-bold tabular-nums">
              Step {animIdx + 1} of {lesson.walkthroughFrames.length}
            </span>
            <button
              type="button"
              disabled={animIdx >= lesson.walkthroughFrames.length - 1}
              onClick={() =>
                setAnimIdx((i) => Math.min(lesson.walkthroughFrames.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {lesson.walkthroughFrames.map((fr, idx) => (
            <button
              key={fr.id}
              type="button"
              onClick={() => setAnimIdx(idx)}
              className={`px-2.5 py-1 skewl-tactile-btn text-xs font-bold ${
                idx === animIdx ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80'
              }`}
            >
              {fr.stepLabel}
            </button>
          ))}
        </div>

        {safeFrame && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 skewl-plaque p-3.5 space-y-2.5">
              <span
                className="skewl-stamp-seal text-[10px] font-mono-eng font-bold"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                {safeFrame.badge}
              </span>
              <p className="text-xs sm:text-sm leading-relaxed">
                <ArchInlineText text={safeFrame.caption} />
              </p>
              {safeFrame.formulaTex && (
                <div
                  className="p-2 rounded border skewl-surface"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <MathTex tex={safeFrame.formulaTex} block />
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-2">
              {safeFrame.codeBlock && (
                <CodeBlockView
                  code={safeFrame.codeBlock.code}
                  language={safeFrame.codeBlock.language}
                  highlightLine={safeFrame.highlightLine}
                />
              )}
              {safeFrame.registerMap && <RegisterBitfieldDiagram spec={safeFrame.registerMap} />}
              {safeFrame.memory && (
                <MemoryByteTable endianness="little" entries={safeFrame.memory} />
              )}
              {(safeFrame.regs || safeFrame.flags) && (
                <div className="skewl-plaque p-3 space-y-2 font-mono-eng text-xs">
                  {safeFrame.regs && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {Object.entries(safeFrame.regs).map(([rk, rv]) => (
                        <div
                          key={rk}
                          className="px-2 py-1 rounded border skewl-surface flex items-center justify-between gap-2"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="font-bold opacity-75">{rk}</span>
                          <span className="font-bold" style={{ color: 'var(--accent-gold)' }}>
                            {rv}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {safeFrame.flags && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[10px] uppercase opacity-75">xPSR Flags:</span>
                      {(['N', 'Z', 'C', 'V'] as const).map((fk) => (
                        <span
                          key={fk}
                          className="px-2 py-0.5 rounded border text-[11px] font-bold"
                          style={
                            safeFrame.flags![fk]
                              ? {
                                  backgroundColor: 'var(--accent)',
                                  borderColor: 'var(--accent)',
                                  color: '#fff',
                                }
                              : { borderColor: 'var(--border-color)' }
                          }
                        >
                          {fk}={safeFrame.flags![fk]}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 3: WORKED EXAMPLES (TIERS 1-3) */}
      <section id="ceg-lesson-examples" className="skewl-card p-4 sm:p-5 space-y-4">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <h3 className="text-base font-display-ghibli font-bold">
              3. Worked Examples (Tiers 1–3)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([1, 2, 3] as CegExampleTier[]).map((t) => (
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
              title="Regenerate fresh values for examples"
            >
              <RefreshCw className="w-3 h-3" />
              <span>New Numbers</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-display-ghibli font-bold">{activeExample.title}</h4>
          <p className="text-xs sm:text-sm opacity-90">
            <ArchInlineText text={activeExample.prompt} />
          </p>
          {activeExample.registerMap && (
            <RegisterBitfieldDiagram spec={activeExample.registerMap} />
          )}
          {activeExample.codeBlock && (
            <CodeBlockView
              code={activeExample.codeBlock.code}
              language={activeExample.codeBlock.language}
            />
          )}
        </div>

        <div className="skewl-plaque p-3.5 space-y-3">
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
                    setRevealedSteps((r) => Math.min(activeExample.solutionSteps.length, r + 1))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  <Eye className="w-3 h-3" />
                  <span>Reveal Next Step</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setRevealedSteps(
                    allExampleStepsRevealed ? 1 : activeExample.solutionSteps.length,
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
              >
                {allExampleStepsRevealed ? (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>Collapse</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" />
                    <span>Show All</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-2 text-xs leading-relaxed">
            {activeExample.solutionSteps.slice(0, revealedSteps).map((step, idx) => (
              <li key={idx}>
                <ArchInlineText text={step} />
              </li>
            ))}
          </ol>

          {allExampleStepsRevealed && (
            <div
              className="p-2.5 rounded-lg border text-xs font-mono-eng font-bold"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              Final Answer: {activeExample.finalAnswer}
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: ZERO-PENALTY GUIDED EXERCISE */}
      <section id="ceg-lesson-guided" className="skewl-card p-4 sm:p-5 space-y-4">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h3 className="text-base font-display-ghibli font-bold">
              4. Guided Quick-Check (Zero Life Penalty)
            </h3>
            <p className="text-xs opacity-75">
              Check your intuition before entering the 3-life Mastery Drills.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 skewl-plaque text-[11px] font-mono-eng font-bold">
              {guidedSolvedCount}/{guidedExercise.steps.length} complete
            </span>
            <button
              type="button"
              onClick={() => {
                setGuidedSeed((s) => s + 1);
                setGuidedChoiceById({});
                setGuidedTextById({});
                setGuidedStatusById({});
                setGuidedHintOpenById({});
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
            >
              <RefreshCw className="w-3 h-3" />
              <span>New Variant</span>
            </button>
          </div>
        </div>

        <p className="text-xs opacity-90">{guidedExercise.prompt}</p>
        {guidedExercise.registerMap && (
          <RegisterBitfieldDiagram spec={guidedExercise.registerMap} />
        )}

        <div className="space-y-3">
          {guidedExercise.steps.map((step, idx) => {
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                  <span>
                    Step {idx + 1}: <ArchInlineText text={step.prompt} />
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setGuidedHintOpenById((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{hintOpen ? 'Hide Hint' : 'Hint'}</span>
                  </button>
                </div>

                {hintOpen && (
                  <div className="p-2 rounded border skewl-surface text-[11px] opacity-85">
                    {step.hint}
                  </div>
                )}

                {step.kind === 'choice' && step.options ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {step.options.map((opt) => {
                      const picked = guidedChoiceById[step.id] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setGuidedChoiceById((prev) => ({ ...prev, [step.id]: opt.id }))
                          }
                          className={`px-3 py-1.5 skewl-tactile-btn text-xs font-semibold ${
                            picked ? 'skewl-accent-bg text-white' : 'skewl-surface'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleCheckGuidedStep(step)}
                      className="px-3 py-1.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
                    >
                      Check
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={guidedTextById[step.id] ?? ''}
                      onChange={(e) =>
                        setGuidedTextById((prev) => ({ ...prev, [step.id]: e.target.value }))
                      }
                      placeholder={step.placeholder ?? 'Answer...'}
                      className="px-3 py-1.5 rounded-lg border text-xs font-mono-eng skewl-surface w-40"
                    />
                    <button
                      type="button"
                      onClick={() => handleCheckGuidedStep(step)}
                      className="px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                    >
                      Check
                    </button>
                  </div>
                )}

                {status === 'correct' && (
                  <div
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      <ArchInlineText text={step.explanation} />
                    </span>
                  </div>
                )}
                {status === 'wrong' && (
                  <div
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: 'var(--accent-terracotta)' }}
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Not quite — check the hint or verify with format {formatHex32(0).slice(0, 2)}.</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {allGuidedSolved && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 skewl-plaque">
            <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
              All guided steps passed! You&apos;re ready for the Mastery Drills.
            </span>
            <button
              type="button"
              onClick={onStartPractice}
              className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              <span>Start Practice Drills</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
