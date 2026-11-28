import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  HelpCircle,
  ListChecks,
  Play,
  RefreshCw,
  RotateCcw,
  Terminal,
  XCircle,
} from 'lucide-react';
import { gradeArmSubroutine } from '../../engine/ceg3136/armSimulator';
import { gradeCCode } from '../../engine/ceg3136/cGrader';
import { formatHex32 } from '../../engine/ceg3136/curriculum';
import { gradeCegTraceQuestion } from '../../engine/ceg3136/examGenerator';
import { generateCegPracticeQuestion } from '../../engine/ceg3136/generators';
import type {
  ActiveCodeContextData,
  ArmFlags,
  CegModuleId,
  CegPracticeQuestion,
  CegQuestionModeFilter,
  CodeGradeResult,
} from '../../engine/ceg3136/types';
import type { DifficultyTier } from '../../engine/types';
import { useActiveCode } from './ActiveCodeContext';
import { ArchInlineText, CodeBlockView, MemoryByteTable } from './CodeBlockView';
import { RegisterBitfieldDiagram } from './RegisterBitfieldDiagram';

interface CegPracticeViewProps {
  moduleId: CegModuleId;
  subjectId: string;
  tier: DifficultyTier;
  drillTrigger: number;
  onRecordAttempt: (subjectId: string, correct: boolean) => void;
  onNextQuestion: () => void;
}

export const CegPracticeView: React.FC<CegPracticeViewProps> = ({
  moduleId,
  subjectId,
  tier,
  drillTrigger,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const { setActiveCode } = useActiveCode();
  const [modeFilter, setModeFilter] = useState<CegQuestionModeFilter>('all');
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());
  const [question, setQuestion] = useState<CegPracticeQuestion>(() =>
    generateCegPracticeQuestion(moduleId, subjectId, tier, 'all'),
  );

  const [hintOpen, setHintOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [revealedSolution, setRevealedSolution] = useState(false);

  // MCQ state
  const [selectedMcq, setSelectedMcq] = useState<string | null>(null);

  // Trace state
  const [traceInputs, setTraceInputs] = useState<Record<string, string>>({});
  const [traceFlags, setTraceFlags] = useState<ArmFlags>({ N: 0, Z: 0, C: 0, V: 0 });
  const [traceDetails, setTraceDetails] = useState<string[]>([]);

  // Code state
  const [codeValue, setCodeValue] = useState('');
  const [codeResult, setCodeResult] = useState<CodeGradeResult | null>(null);

  const loadNewQuestion = (nextFilter = modeFilter) => {
    const q = generateCegPracticeQuestion(moduleId, subjectId, tier, nextFilter, seenIds);
    setSeenIds((prev) => {
      const copy = new Set(prev);
      copy.add(q.id);
      if (copy.size > 40) copy.clear();
      return copy;
    });
    setQuestion(q);
    setHintOpen(false);
    setSubmitted(false);
    setIsCorrect(false);
    setRevealedSolution(false);
    setSelectedMcq(null);
    setTraceInputs({});
    setTraceFlags({ N: 0, Z: 0, C: 0, V: 0 });
    setTraceDetails([]);
    setCodeValue(q.kind === 'code' ? q.starterCode : '');
    setCodeResult(null);
  };

  useEffect(() => {
    loadNewQuestion(modeFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, subjectId, drillTrigger]);

  // Register active problem code in Scratchpad Trace Workbench
  const activeCodePayload: ActiveCodeContextData | null = useMemo(() => {
    if (question.kind === 'mcq' && question.codeBlock) {
      return {
        title: question.topicTag,
        language: question.codeBlock.language,
        code: question.codeBlock.code,
        initialMemory: question.memoryTable?.entries,
        endianness: question.memoryTable?.endianness,
        allowAutoStep: true,
      };
    }
    if (question.kind === 'trace') {
      return {
        title: question.topicTag,
        language: question.codeBlock.language,
        code: question.codeBlock.code,
        initialRegs: question.initialRegs,
        initialMemory: question.initialMemory,
        endianness: question.endianness,
        allowAutoStep: true,
      };
    }
    if (question.kind === 'code') {
      if (question.disassemblyRef) {
        return {
          title: question.title,
          language: 'arm',
          code: question.disassemblyRef,
          allowAutoStep: true,
        };
      }
      return {
        title: question.title,
        language: question.language,
        code: codeValue || question.starterCode,
        allowAutoStep: true,
      };
    }
    return null;
  }, [question, codeValue]);

  useEffect(() => {
    setActiveCode(activeCodePayload);
    return () => setActiveCode(null);
  }, [activeCodePayload, setActiveCode]);

  const handleFilterChange = (next: CegQuestionModeFilter) => {
    setModeFilter(next);
    loadNewQuestion(next);
  };

  const handleSubmitMcq = () => {
    if (question.kind !== 'mcq' || !selectedMcq || submitted) return;
    const ok = selectedMcq === question.correctId;
    setSubmitted(true);
    setIsCorrect(ok);
    onRecordAttempt(subjectId, ok);
  };

  const handleSubmitTrace = () => {
    if (question.kind !== 'trace' || submitted) return;
    const res = gradeCegTraceQuestion(question, traceInputs, traceFlags);
    setSubmitted(true);
    setIsCorrect(res.correct);
    setTraceDetails(res.details);
    onRecordAttempt(subjectId, res.correct);
  };

  const handleTestOrSubmitCode = (recordScore: boolean) => {
    if (question.kind !== 'code') return;
    const res =
      question.language === 'arm'
        ? gradeArmSubroutine(codeValue, question.armTests ?? [], Boolean(question.aapcsCheck))
        : gradeCCode(codeValue, question);
    setCodeResult(res);
    if (recordScore && !submitted) {
      setSubmitted(true);
      setIsCorrect(res.passed);
      onRecordAttempt(subjectId, res.passed);
    }
  };

  const handleRevealCodeSolution = () => {
    setRevealedSolution(true);
    if (!submitted) {
      setSubmitted(true);
      setIsCorrect(false);
      onRecordAttempt(subjectId, false);
    }
  };

  const codeLineCount = Math.max(6, codeValue.split(/\r?\n/).length);

  return (
    <div className="space-y-4">
      {/* Mode Filter & Controls Bar */}
      <div className="skewl-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Mixed Drills', ListChecks],
              ['mcq', 'MCQs', HelpCircle],
              ['trace', 'Trace Drills', Terminal],
              ['code', 'Coding', Code2],
            ] as const
          ).map(([id, lbl, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleFilterChange(id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 skewl-tactile-btn text-xs font-bold ${
                modeFilter === id ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-85'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{lbl}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="skewl-stamp-seal text-[10px] font-bold"
            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
          >
            {question.topicTag}
          </span>
          <button
            type="button"
            onClick={() => setHintOpen((h) => !h)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
          >
            <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
            <span>{hintOpen ? 'Hide Hint' : 'Hint'}</span>
          </button>
          <button
            type="button"
            onClick={() => loadNewQuestion(modeFilter)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
            title="Skip / Generate a fresh question"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {hintOpen && (
        <div
          className="skewl-plaque p-3 text-xs flex items-start gap-2"
          style={{ borderColor: 'var(--accent-gold)' }}
        >
          <HelpCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
          <div>
            <strong className="font-mono-eng uppercase text-[10px] mr-1.5">Hint:</strong>
            <ArchInlineText text={question.hint} />
          </div>
        </div>
      )}

      {/* =====================================================================
          MCQ VIEW
         ===================================================================== */}
      {question.kind === 'mcq' && (
        <div className="skewl-card p-4 sm:p-5 space-y-4">
          <div className="space-y-3">
            <div className="text-sm sm:text-base font-semibold leading-relaxed">
              <ArchInlineText text={question.prompt} />
            </div>

            {question.registerMap && <RegisterBitfieldDiagram spec={question.registerMap} />}
            {question.codeBlock && (
              <CodeBlockView
                code={question.codeBlock.code}
                language={question.codeBlock.language}
                title={question.codeBlock.title}
              />
            )}
            {question.memoryTable && (
              <MemoryByteTable
                endianness={question.memoryTable.endianness}
                entries={question.memoryTable.entries}
              />
            )}
          </div>

          <div className="space-y-2">
            {question.options.map((opt) => {
              const selected = selectedMcq === opt.id;
              const isRightOpt = submitted && opt.id === question.correctId;
              const isWrongPicked = submitted && selected && opt.id !== question.correctId;

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedMcq(opt.id)}
                  style={
                    isRightOpt
                      ? {
                          borderColor: 'var(--accent)',
                          backgroundColor: 'rgba(92, 141, 98, 0.14)',
                        }
                      : isWrongPicked
                        ? {
                            borderColor: 'var(--accent-terracotta)',
                            backgroundColor: 'rgba(200, 90, 72, 0.14)',
                          }
                        : selected
                          ? {
                              borderColor: 'var(--accent-gold)',
                              backgroundColor: 'var(--bg-surface-soft)',
                            }
                          : undefined
                  }
                  className="w-full text-left p-3 skewl-tactile-btn skewl-surface flex items-start gap-3 transition-colors"
                >
                  <span
                    className="w-6 h-6 rounded border flex items-center justify-center font-mono-eng text-xs font-bold uppercase shrink-0"
                    style={{
                      borderColor: selected ? 'var(--accent-gold)' : 'var(--border-color)',
                      color: selected ? 'var(--accent-gold)' : undefined,
                    }}
                  >
                    {opt.id}
                  </span>
                  <div className="flex-1 text-xs sm:text-sm font-medium space-y-1">
                    <ArchInlineText text={opt.label} />
                    {submitted && question.optionNotes?.[opt.id] && (
                      <div className="text-[11px] opacity-75 font-mono-eng">
                        → {question.optionNotes[opt.id]}
                      </div>
                    )}
                  </div>
                  {isRightOpt && (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                  )}
                  {isWrongPicked && (
                    <XCircle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--accent-terracotta)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {!submitted ? (
              <button
                type="button"
                disabled={!selectedMcq}
                onClick={handleSubmitMcq}
                className="px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold disabled:opacity-40"
              >
                Check Answer
              </button>
            ) : (
              <button
                type="button"
                onClick={onNextQuestion}
                className="inline-flex items-center gap-1.5 px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
              >
                <span>Next Question</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {submitted && (
            <div
              className="skewl-plaque p-3.5 space-y-1.5 text-xs"
              style={{
                borderColor: isCorrect ? 'var(--accent)' : 'var(--accent-terracotta)',
              }}
            >
              <div
                className="font-bold flex items-center gap-1.5"
                style={{ color: isCorrect ? 'var(--accent)' : 'var(--accent-terracotta)' }}
              >
                {isCorrect ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                <span>
                  {isCorrect
                    ? 'Correct! Streak +1.'
                    : `Incorrect — Answer is ${question.correctId.toUpperCase()}. −1 Life.`}
                </span>
              </div>
              <p className="leading-relaxed opacity-90">
                <ArchInlineText text={question.explanation} />
              </p>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TRACE DRILL VIEW
         ===================================================================== */}
      {question.kind === 'trace' && (
        <div className="skewl-card p-4 sm:p-5 space-y-4">
          <div className="text-sm sm:text-base font-semibold leading-relaxed">
            <ArchInlineText text={question.prompt} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-6 space-y-3">
              <CodeBlockView
                code={question.codeBlock.code}
                language={question.codeBlock.language}
                title={question.codeBlock.title}
              />

              {(question.initialRegs || question.initialArray) && (
                <div className="skewl-plaque p-3 space-y-1.5 font-mono-eng text-xs">
                  <div className="text-[10px] uppercase font-bold opacity-75">Initial State</div>
                  {question.initialRegs && (
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(question.initialRegs).map(([r, v]) => (
                        <span key={r} className="px-2 py-0.5 rounded border skewl-surface">
                          {r}={formatHex32(v)}
                        </span>
                      ))}
                    </div>
                  )}
                  {question.initialArray && (
                    <div>
                      Array initial: <strong>{`{${question.initialArray.join(', ')}}`}</strong>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 space-y-3">
              <div className="skewl-plaque p-3.5 space-y-3">
                <div className="text-xs font-mono-eng font-bold uppercase opacity-75">
                  Trace Outputs
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {question.fields.map((f) => (
                    <label key={f.id} className="block space-y-1 text-xs">
                      <span className="font-bold block">{f.label}</span>
                      <input
                        type="text"
                        disabled={submitted}
                        value={traceInputs[f.id] ?? ''}
                        onChange={(e) =>
                          setTraceInputs((prev) => ({ ...prev, [f.id]: e.target.value }))
                        }
                        placeholder={f.placeholder ?? ''}
                        className="w-full px-2.5 py-1.5 rounded-lg border font-mono-eng skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                  ))}
                </div>

                {question.askFlags && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-xs font-bold">Final xPSR Condition Flags (click to toggle)</div>
                    <div className="flex flex-wrap gap-2">
                      {(['N', 'Z', 'C', 'V'] as const).map((fk) => (
                        <button
                          key={fk}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setTraceFlags((prev) => ({ ...prev, [fk]: prev[fk] ? 0 : 1 }))
                          }
                          className="px-3 py-1.5 skewl-tactile-btn font-mono-eng text-xs font-bold"
                          style={
                            traceFlags[fk]
                              ? {
                                  backgroundColor: 'var(--accent)',
                                  borderColor: 'var(--accent)',
                                  color: '#fff',
                                }
                              : undefined
                          }
                        >
                          {fk} = {traceFlags[fk]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-1">
                  {!submitted ? (
                    <button
                      type="button"
                      onClick={handleSubmitTrace}
                      className="px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                    >
                      Check Trace
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onNextQuestion}
                      className="inline-flex items-center gap-1.5 px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                    >
                      <span>Next Question</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {submitted && (
                <div
                  className="skewl-plaque p-3.5 space-y-2 text-xs"
                  style={{
                    borderColor: isCorrect ? 'var(--accent)' : 'var(--accent-terracotta)',
                  }}
                >
                  <div
                    className="font-bold flex items-center gap-1.5"
                    style={{ color: isCorrect ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                  >
                    {isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                    <span>{isCorrect ? 'Trace Exact! Streak +1.' : 'Trace Mismatch — −1 Life.'}</span>
                  </div>
                  <div className="font-mono-eng text-[11px] space-y-0.5">
                    {traceDetails.map((d, i) => (
                      <div key={i}>{d}</div>
                    ))}
                  </div>
                  <ol className="list-decimal list-inside space-y-1 opacity-90 pt-1">
                    {question.solutionSteps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          CODING PROBLEM VIEW (C & ARM T32)
         ===================================================================== */}
      {question.kind === 'code' && (
        <div className="skewl-card p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-display-ghibli font-bold">{question.title}</h3>
            <p className="text-xs sm:text-sm opacity-90 leading-relaxed">
              <ArchInlineText text={question.prompt} />
            </p>
          </div>

          {question.registerMap && <RegisterBitfieldDiagram spec={question.registerMap} />}
          {question.disassemblyRef && (
            <CodeBlockView
              code={question.disassemblyRef}
              language="arm"
              title="Reference Disassembly"
            />
          )}

          {/* Code Editor with Line Numbers */}
          <div
            className="rounded-lg border-[1.5px] overflow-hidden"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--schematic-bg)' }}
          >
            <div
              className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-eng skewl-surface-soft"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span className="font-bold">
                {question.language === 'arm'
                  ? 'ARM Cortex-M T32 Assembly Editor'
                  : 'Embedded C99 Editor'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCodeValue(question.starterCode);
                  setCodeResult(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border skewl-surface text-[10px] font-bold"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Skeleton</span>
              </button>
            </div>

            <div className="flex font-mono-eng text-xs leading-[1.6]">
              <div
                aria-hidden="true"
                className="select-none py-2.5 px-2 text-right opacity-45 border-r shrink-0 tabular-nums"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {Array.from({ length: codeLineCount }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                rows={Math.min(18, Math.max(8, codeLineCount + 1))}
                value={codeValue}
                onChange={(e) => setCodeValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = `${codeValue.slice(0, start)}  ${codeValue.slice(end)}`;
                    setCodeValue(next);
                    requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
                  }
                }}
                spellCheck={false}
                className="flex-1 w-full p-2.5 bg-transparent focus:outline-none resize-y font-mono-eng text-xs leading-[1.6]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!submitted ? (
              <>
                <button
                  type="button"
                  onClick={() => handleTestOrSubmitCode(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 skewl-tactile-btn skewl-surface text-xs font-bold"
                  style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Dry-Run Tests</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTestOrSubmitCode(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Submit &amp; Grade</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevealCodeSolution}
                  className="inline-flex items-center gap-1 px-3 py-2 skewl-tactile-btn skewl-surface-soft text-xs font-bold ml-auto"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Reveal Model Solution</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onNextQuestion}
                className="inline-flex items-center gap-1.5 px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
              >
                <span>Next Question</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Unit Test Results */}
          {codeResult && (
            <div
              className="skewl-plaque p-3.5 space-y-2.5 text-xs"
              style={{
                borderColor: codeResult.passed ? 'var(--accent)' : 'var(--accent-terracotta)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span
                  className="flex items-center gap-1.5"
                  style={{ color: codeResult.passed ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                >
                  {codeResult.passed ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  <span>
                    {codeResult.compileError
                      ? 'Compilation / Execution Error'
                      : `${codeResult.passedCount} / ${codeResult.totalCount} Unit Tests Passed`}
                  </span>
                </span>
                {codeResult.aapcsNote && (
                  <span
                    className="px-2 py-0.5 rounded border font-mono-eng text-[10px]"
                    style={{
                      borderColor: codeResult.aapcsPassed ? 'var(--accent)' : 'var(--accent-terracotta)',
                      color: codeResult.aapcsPassed ? 'var(--accent)' : 'var(--accent-terracotta)',
                    }}
                  >
                    {codeResult.aapcsNote}
                  </span>
                )}
              </div>

              {codeResult.compileError ? (
                <div
                  className="p-2 rounded border font-mono-eng text-[11px]"
                  style={{ borderColor: 'var(--accent-terracotta)' }}
                >
                  {codeResult.compileError}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {codeResult.results.map((r, i) => (
                    <div
                      key={i}
                      className="p-2 rounded border skewl-surface space-y-1 font-mono-eng text-[11px]"
                      style={{
                        borderColor: r.passed ? 'var(--accent)' : 'var(--accent-terracotta)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>{r.name}</span>
                        <span style={{ color: r.passed ? 'var(--accent)' : 'var(--accent-terracotta)' }}>
                          {r.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      {!r.passed && (
                        <div className="opacity-85 text-[10px]">
                          Expected: <strong>{r.expected}</strong> | Actual: <strong>{r.actual}</strong>
                        </div>
                      )}
                      {r.diagnostic && (
                        <div className="text-[10px]" style={{ color: 'var(--accent-gold)' }}>
                          {r.diagnostic}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(submitted || revealedSolution) && (
            <div className="space-y-2">
              <CodeBlockView
                code={question.modelSolution}
                language={question.language}
                title="Model Solution"
              />
              <div className="skewl-plaque p-3 text-xs space-y-1.5">
                <div className="font-bold">Explanation:</div>
                <p className="opacity-90">
                  <ArchInlineText text={question.explanation} />
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
