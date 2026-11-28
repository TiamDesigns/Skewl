import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Play,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  CEG_EXAM_PRESETS,
  generateCegExam,
  gradeCegExam,
  loadCegExamHistory,
  saveCegExamHistoryEntry,
  type CegExamAnswerMap,
  type CegExamGradeReport,
  type CegExamHistoryEntry,
  type CegExamPresetId,
  type GeneratedCegExam,
} from '../../engine/ceg3136/examGenerator';
import { formatHex32 } from '../../engine/ceg3136/curriculum';
import { useActiveCode } from './ActiveCodeContext';
import { ArchInlineText, CodeBlockView, MemoryByteTable } from './CodeBlockView';
import { RegisterBitfieldDiagram } from './RegisterBitfieldDiagram';

interface CegExamZoneViewProps {
  onExit: () => void;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CegExamZoneView: React.FC<CegExamZoneViewProps> = ({ onExit }) => {
  const { setActiveCode } = useActiveCode();
  const [phase, setPhase] = useState<'lobby' | 'active' | 'graded'>('lobby');
  const [exam, setExam] = useState<GeneratedCegExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, CegExamAnswerMap>>({});
  const [activeQIdx, setActiveQIdx] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [report, setReport] = useState<CegExamGradeReport | null>(null);
  const [history, setHistory] = useState<CegExamHistoryEntry[]>(() => loadCegExamHistory());
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const activeItem = exam && exam.questions[activeQIdx] ? exam.questions[activeQIdx] : null;

  // Register active exam question into Scratchpad with allowAutoStep = false (closed-book!)
  useEffect(() => {
    if (phase !== 'active' || !activeItem) {
      setActiveCode(null);
      return;
    }
    const q = activeItem.question;
    if (q.kind === 'mcq' && q.codeBlock) {
      setActiveCode({
        title: `Exam Q${activeItem.number}`,
        language: q.codeBlock.language,
        code: q.codeBlock.code,
        initialMemory: q.memoryTable?.entries,
        endianness: q.memoryTable?.endianness,
        allowAutoStep: false,
      });
    } else if (q.kind === 'trace') {
      setActiveCode({
        title: `Exam Q${activeItem.number}`,
        language: q.codeBlock.language,
        code: q.codeBlock.code,
        initialRegs: q.initialRegs,
        initialMemory: q.initialMemory,
        endianness: q.endianness,
        allowAutoStep: false,
      });
    } else if (q.kind === 'code' && q.disassemblyRef) {
      setActiveCode({
        title: `Exam Q${activeItem.number}`,
        language: 'arm',
        code: q.disassemblyRef,
        allowAutoStep: false,
      });
    } else {
      setActiveCode(null);
    }
    return () => setActiveCode(null);
  }, [phase, activeItem, setActiveCode]);

  const handleStartExam = (presetId: CegExamPresetId) => {
    const nextExam = generateCegExam(presetId);
    const initAnswers: Record<string, CegExamAnswerMap> = {};
    for (const item of nextExam.questions) {
      if (item.question.kind === 'code') {
        initAnswers[item.question.id] = { codeText: item.question.starterCode };
      } else if (item.question.kind === 'trace') {
        initAnswers[item.question.id] = {
          traceFields: {},
          traceFlags: { N: 0, Z: 0, C: 0, V: 0 },
        };
      }
    }
    setExam(nextExam);
    setAnswers(initAnswers);
    setActiveQIdx(0);
    setElapsedSeconds(0);
    setReport(null);
    setConfirmAbandon(false);
    setPhase('active');
  };

  const completeness = useMemo(() => {
    if (!exam) return { answered: 0, total: 0, incompleteNums: [] as number[], allComplete: false };
    let answered = 0;
    const incompleteNums: number[] = [];
    for (const item of exam.questions) {
      const q = item.question;
      const a = answers[q.id];
      let ok = false;
      if (q.kind === 'mcq') ok = Boolean(a?.mcqChoice);
      else if (q.kind === 'trace') {
        ok = q.fields.every((f) => Boolean((a?.traceFields?.[f.id] ?? '').trim()));
      } else {
        ok = Boolean((a?.codeText ?? '').trim());
      }
      if (ok) answered++;
      else incompleteNums.push(item.number);
    }
    return {
      answered,
      total: exam.questions.length,
      incompleteNums,
      allComplete: exam.questions.length > 0 && answered === exam.questions.length,
    };
  }, [exam, answers]);

  const handleSubmitExam = () => {
    if (!exam) return;
    const graded = gradeCegExam(exam, answers, elapsedSeconds);
    const updatedHistory = saveCegExamHistoryEntry(graded);
    setReport(graded);
    setHistory(updatedHistory);
    setPhase('graded');
  };

  if (phase === 'lobby') {
    return (
      <div className="space-y-5">
        <div className="skewl-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5" style={{ color: 'var(--accent-gold)' }} />
              <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">
                CEG 3136 Exam Zone Simulator
              </h2>
            </div>
            <p className="text-xs sm:text-sm opacity-80 max-w-2xl">
              Closed-book Midterm, Final, MCQ Rapid Review, and Coding/Trace Practical simulations
              modeled directly on Prof. Warriner&apos;s Fall 2026 exams. Hints and Trace Pad
              auto-stepping are locked until grading.
            </p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Course</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CEG_EXAM_PRESETS.map((preset) => (
            <div key={preset.id} className="skewl-card p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-display-ghibli font-bold">{preset.title}</h3>
                    <div className="text-xs opacity-75">{preset.subtitle}</div>
                  </div>
                  <span
                    className="skewl-stamp-seal text-[10px] font-mono-eng font-bold shrink-0"
                    style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                  >
                    {preset.totalPoints} PTS
                  </span>
                </div>
                <div className="skewl-plaque p-2.5 text-xs opacity-85">{preset.coverage}</div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-eng opacity-80">
                  <span>{preset.questionCount} questions</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {preset.durationMinutes} min
                  </span>
                  <span>·</span>
                  <span>Closed-Book</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleStartExam(preset.id)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start {preset.title}</span>
              </button>
            </div>
          ))}
        </div>

        <div className="skewl-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <h3 className="text-sm font-display-ghibli font-bold">Recent CEG 3136 Exam Attempts</h3>
          </div>
          {history.length === 0 ? (
            <div className="skewl-plaque p-3 text-xs opacity-70">
              No graded CEG 3136 exams yet. Start an exam preset above to record an attempt.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b font-mono-eng text-[10px] uppercase opacity-70"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <th className="py-1.5 pr-3">Assessment</th>
                    <th className="py-1.5 pr-3">Score</th>
                    <th className="py-1.5 pr-3">Grade</th>
                    <th className="py-1.5 pr-3">Duration</th>
                    <th className="py-1.5">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 8).map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-2 pr-3 font-semibold">{entry.title}</td>
                      <td className="py-2 pr-3 font-mono-eng tabular-nums">
                        {entry.earnedPoints} / {entry.totalPoints} ({entry.percent}%)
                      </td>
                      <td className="py-2 pr-3 font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                        {entry.letterGrade}
                      </td>
                      <td className="py-2 pr-3 font-mono-eng tabular-nums">
                        {formatDuration(entry.elapsedSeconds)}
                      </td>
                      <td className="py-2 opacity-75">
                        {new Date(entry.submittedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'active' && exam && activeItem) {
    const q = activeItem.question;
    const ans = answers[q.id] ?? {};
    const overtime = elapsedSeconds > exam.durationMinutes * 60;

    return (
      <div className="space-y-4">
        <div className="skewl-card p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono-eng uppercase tracking-wider opacity-70">
                Closed-Book Simulation · Hints &amp; Auto-Step Locked
              </div>
              <h2 className="text-base sm:text-lg font-display-ghibli font-bold">{exam.title}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="skewl-plaque px-2.5 py-1 flex items-center gap-1.5 text-xs font-mono-eng font-bold tabular-nums"
                style={{
                  borderColor: overtime ? 'var(--accent-terracotta)' : 'var(--border-color)',
                  color: overtime ? 'var(--accent-terracotta)' : undefined,
                }}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatDuration(elapsedSeconds)}</span>
                <span className="opacity-60">/ {exam.durationMinutes}m</span>
              </div>
              <div className="skewl-plaque px-2.5 py-1 text-xs font-mono-eng font-bold tabular-nums">
                {completeness.answered}/{completeness.total} answered
              </div>
              {!confirmAbandon ? (
                <button
                  type="button"
                  onClick={() => setConfirmAbandon(true)}
                  className="px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
                  style={{ color: 'var(--accent-terracotta)' }}
                >
                  Exit Exam
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPhase('lobby');
                      setExam(null);
                      setConfirmAbandon(false);
                    }}
                    className="px-2 py-1 skewl-tactile-btn text-xs font-bold text-white"
                    style={{ backgroundColor: 'var(--accent-terracotta)' }}
                  >
                    Confirm Exit
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAbandon(false)}
                    className="px-2 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {exam.questions.map((item, idx) => {
              const a = answers[item.question.id];
              const done =
                item.question.kind === 'mcq'
                  ? Boolean(a?.mcqChoice)
                  : item.question.kind === 'trace'
                    ? item.question.fields.every((f) => Boolean((a?.traceFields?.[f.id] ?? '').trim()))
                    : Boolean((a?.codeText ?? '').trim());
              const isCur = idx === activeQIdx;
              return (
                <button
                  key={item.question.id}
                  type="button"
                  onClick={() => setActiveQIdx(idx)}
                  style={
                    isCur
                      ? { borderColor: 'var(--accent-gold)', backgroundColor: 'var(--bg-surface-soft)' }
                      : done
                        ? { borderColor: 'var(--accent)' }
                        : undefined
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-mono-eng font-bold"
                >
                  <span>Q{item.number}</span>
                  {done && <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Exam Question */}
        <div className="skewl-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span
                className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                style={{ color: 'var(--accent-gold)' }}
              >
                Question {activeItem.number} of {exam.questions.length} · {q.topicTag}
              </span>
              {q.kind === 'code' && (
                <h3 className="text-base font-display-ghibli font-bold">{q.title}</h3>
              )}
            </div>
            <span className="skewl-stamp-seal text-[10px] font-mono-eng font-bold">
              {activeItem.points} PTS
            </span>
          </div>

          <p className="text-sm leading-relaxed">
            <ArchInlineText text={q.prompt} />
          </p>

          {q.kind === 'mcq' && (
            <div className="space-y-3">
              {q.registerMap && <RegisterBitfieldDiagram spec={q.registerMap} />}
              {q.codeBlock && (
                <CodeBlockView code={q.codeBlock.code} language={q.codeBlock.language} />
              )}
              {q.memoryTable && (
                <MemoryByteTable
                  endianness={q.memoryTable.endianness}
                  entries={q.memoryTable.entries}
                />
              )}
              <div className="space-y-2">
                {q.options.map((opt) => {
                  const picked = ans.mcqChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: { ...prev[q.id], mcqChoice: opt.id },
                        }))
                      }
                      style={
                        picked
                          ? {
                              borderColor: 'var(--accent-gold)',
                              backgroundColor: 'var(--bg-surface-soft)',
                            }
                          : undefined
                      }
                      className="w-full text-left p-3 skewl-tactile-btn skewl-surface flex items-start gap-3"
                    >
                      <span className="w-6 h-6 rounded border flex items-center justify-center font-mono-eng text-xs font-bold uppercase shrink-0">
                        {opt.id}
                      </span>
                      <span className="text-xs sm:text-sm font-medium">
                        <ArchInlineText text={opt.label} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {q.kind === 'trace' && (
            <div className="space-y-3">
              <CodeBlockView code={q.codeBlock.code} language={q.codeBlock.language} />
              {(q.initialRegs || q.initialArray) && (
                <div className="skewl-plaque p-2.5 font-mono-eng text-xs flex flex-wrap gap-2">
                  {q.initialRegs &&
                    Object.entries(q.initialRegs).map(([rk, rv]) => (
                      <span key={rk} className="px-2 py-0.5 rounded border skewl-surface">
                        {rk}={formatHex32(rv)}
                      </span>
                    ))}
                  {q.initialArray && <span>Array: {`{${q.initialArray.join(', ')}}`}</span>}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {q.fields.map((f) => (
                  <label key={f.id} className="block space-y-1 text-xs">
                    <span className="font-bold block">{f.label}</span>
                    <input
                      type="text"
                      value={ans.traceFields?.[f.id] ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: {
                            ...prev[q.id],
                            traceFields: {
                              ...(prev[q.id]?.traceFields ?? {}),
                              [f.id]: e.target.value,
                            },
                          },
                        }))
                      }
                      placeholder={f.placeholder ?? ''}
                      className="w-full px-2.5 py-1.5 rounded-lg border font-mono-eng skewl-surface"
                    />
                  </label>
                ))}
              </div>
              {q.askFlags && (
                <div className="flex flex-wrap gap-2">
                  {(['N', 'Z', 'C', 'V'] as const).map((fk) => {
                    const cur = ans.traceFlags?.[fk] ?? 0;
                    return (
                      <button
                        key={fk}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => {
                            const prevF = prev[q.id]?.traceFlags ?? { N: 0, Z: 0, C: 0, V: 0 };
                            return {
                              ...prev,
                              [q.id]: {
                                ...prev[q.id],
                                traceFlags: { ...prevF, [fk]: cur ? 0 : 1 },
                              },
                            };
                          })
                        }
                        className="px-3 py-1.5 skewl-tactile-btn font-mono-eng text-xs font-bold"
                        style={
                          cur
                            ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
                            : undefined
                        }
                      >
                        {fk} = {cur}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {q.kind === 'code' && (
            <div className="space-y-3">
              {q.registerMap && <RegisterBitfieldDiagram spec={q.registerMap} />}
              {q.disassemblyRef && (
                <CodeBlockView
                  code={q.disassemblyRef}
                  language="arm"
                  title="Disassembly Reference"
                />
              )}
              <textarea
                rows={10}
                value={ans.codeText ?? q.starterCode}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: { ...prev[q.id], codeText: e.target.value },
                  }))
                }
                spellCheck={false}
                className="w-full p-3 rounded-lg border font-mono-eng text-xs leading-relaxed skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>
          )}

          <div
            className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeQIdx === 0}
                onClick={() => setActiveQIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={activeQIdx >= exam.questions.length - 1}
                onClick={() => setActiveQIdx((i) => Math.min(exam.questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-35"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {!completeness.allComplete && (
                <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
                  <ShieldAlert className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>
                    Unanswered: {completeness.incompleteNums.slice(0, 6).map((n) => `Q${n}`).join(', ')}
                    {completeness.incompleteNums.length > 6 ? '…' : ''}
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={handleSubmitExam}
                className="px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
              >
                Submit &amp; Grade Exam
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'graded' && exam && report) {
    return (
      <div className="space-y-5">
        <div className="skewl-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[10px] font-mono-eng uppercase tracking-wider opacity-70">
              Graded CEG 3136 Exam Report · Solutions Unlocked
            </div>
            <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">{report.examTitle}</h2>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-eng opacity-85">
              <span>
                Score: <strong>{report.earnedPoints}</strong> / {report.totalPoints} pts (
                <strong>{report.percent}%</strong>)
              </span>
              <span>·</span>
              <span>
                Grade: <strong style={{ color: 'var(--accent-gold)' }}>{report.letterGrade}</strong>
              </span>
              <span>·</span>
              <span>Time: {formatDuration(report.elapsedSeconds)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleStartExam(exam.presetId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retake New Variant</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase('lobby');
                setExam(null);
                setReport(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exam Lobby</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {exam.questions.map((item) => {
            const q = item.question;
            const gr = report.questionGrades.find((g) => g.questionId === q.id);
            return (
              <div key={q.id} className="skewl-card p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold flex items-center gap-2">
                    {gr?.correct ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <XCircle
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--accent-terracotta)' }}
                      />
                    )}
                    <span>
                      Q{item.number} · {q.topicTag}
                    </span>
                  </div>
                  <span className="skewl-stamp-seal text-[10px] font-mono-eng font-bold">
                    {gr?.pointsEarned ?? 0} / {item.points} PTS
                  </span>
                </div>
                <p className="opacity-90">
                  <ArchInlineText text={q.prompt} />
                </p>
                <div className="skewl-plaque p-2.5 font-mono-eng text-[11px]">{gr?.summary}</div>
                <p className="opacity-85 leading-relaxed">
                  <strong>Solution: </strong>
                  <ArchInlineText text={q.explanation} />
                </p>
                {q.kind === 'code' && (
                  <CodeBlockView
                    code={q.modelSolution}
                    language={q.language}
                    title="Model Solution"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};
