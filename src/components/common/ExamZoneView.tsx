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
import { formatCleanNumber } from '../../engine/curriculum';
import {
  EXAM_PRESETS,
  generateExam,
  gradeExam,
  loadExamHistory,
  saveExamHistoryEntry,
  type ExamGradeReport,
  type ExamHistoryEntry,
  type ExamPresetId,
  type ExamQuestion,
  type GeneratedExam,
} from '../../engine/examGenerator';
import type { ScratchPageData } from '../../engine/scratchpadStore';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { CircuitBuilderCanvas } from './CircuitBuilderCanvas';
import { EngText } from './EngText';

interface ExamZoneViewProps {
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

function isValidNumberInput(raw: string | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '+' || trimmed === '.') return false;
  return Number.isFinite(Number(trimmed));
}

export const ExamZoneView: React.FC<ExamZoneViewProps> = ({ onExit }) => {
  const [phase, setPhase] = useState<'lobby' | 'active' | 'graded'>('lobby');
  const [exam, setExam] = useState<GeneratedExam | null>(null);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [circuitAnswers, setCircuitAnswers] = useState<Record<string, ScratchPageData>>({});
  const [activeQIdx, setActiveQIdx] = useState(0);
  const [stageByQId, setStageByQId] = useState<Record<string, string>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [report, setReport] = useState<ExamGradeReport | null>(null);
  const [history, setHistory] = useState<ExamHistoryEntry[]>(() => loadExamHistory());
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const handleStartExam = (presetId: ExamPresetId) => {
    const nextExam = generateExam(presetId);
    const initialStages: Record<string, string> = {};
    const initialCircuits: Record<string, ScratchPageData> = {};
    for (const q of nextExam.questions) {
      if (q.stages && q.stages.length > 0) {
        initialStages[q.id] = q.stages[0].id;
      }
      if (q.circuitBuildTask) {
        initialCircuits[q.id] = q.circuitBuildTask.starterPage;
      }
    }
    setExam(nextExam);
    setAnswers({});
    setCircuitAnswers(initialCircuits);
    setStageByQId(initialStages);
    setActiveQIdx(0);
    setElapsedSeconds(0);
    setReport(null);
    setConfirmAbandon(false);
    setPhase('active');
  };

  const completeness = useMemo(() => {
    if (!exam) {
      return {
        totalFields: 0,
        filledFields: 0,
        allComplete: false,
        incompleteQuestions: [] as number[],
      };
    }
    let totalFields = 0;
    let filledFields = 0;
    const incompleteQuestions: number[] = [];

    for (const q of exam.questions) {
      const qAns = answers[q.id] ?? {};
      let qOk = true;
      for (const f of q.fields) {
        totalFields += 1;
        if (isValidNumberInput(qAns[f.id])) {
          filledFields += 1;
        } else {
          qOk = false;
        }
      }
      if (!qOk) incompleteQuestions.push(q.number);
    }

    return {
      totalFields,
      filledFields,
      allComplete: totalFields > 0 && filledFields === totalFields,
      incompleteQuestions,
    };
  }, [exam, answers]);

  const handleAnswerChange = (qId: string, fieldId: string, value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        ...(prev[qId] ?? {}),
        [fieldId]: value,
      },
    }));
  };

  const handleSubmitExam = () => {
    if (!exam || !completeness.allComplete) return;
    const graded = gradeExam(exam, answers, elapsedSeconds, circuitAnswers);
    const updatedHistory = saveExamHistoryEntry(graded);
    setReport(graded);
    setHistory(updatedHistory);
    setPhase('graded');
  };

  const activeQuestion: ExamQuestion | null =
    exam && exam.questions[activeQIdx] ? exam.questions[activeQIdx] : null;

  const getDisplayNetlist = (q: ExamQuestion) => {
    if (!q.stages || q.stages.length === 0) return q.netlist;
    const selectedId = stageByQId[q.id] ?? q.stages[0].id;
    return q.stages.find((s) => s.id === selectedId)?.netlist ?? q.netlist;
  };

  if (phase === 'lobby') {
    return (
      <div className="space-y-5">
        <div className="skewl-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5" style={{ color: 'var(--accent-gold)' }} />
              <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">
                ELG 2138 Exam Zone Simulator
              </h2>
            </div>
            <p className="text-xs sm:text-sm opacity-80 max-w-2xl">
              Strict closed-book simulation across Dorf &amp; Svoboda Ch. 1–5 and Ch. 7–11 (§11.2–§11.8).
              Zero hints are shown during an exam, and every numeric field across all questions must
              be completed before grading and step-by-step solutions unlock.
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
          {EXAM_PRESETS.map((preset) => (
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
                  <span>{preset.questionCount} multi-part questions</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {preset.durationMinutes} min suggested
                  </span>
                  <span>·</span>
                  <span>No Hints</span>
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
            <h3 className="text-sm font-display-ghibli font-bold">Recent Exam Attempts</h3>
          </div>

          {history.length === 0 ? (
            <div className="skewl-plaque p-3 text-xs opacity-70">
              No graded exams yet. Launch a Midterm, Final, or Mini-Exam above to record your first
              attempt.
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

  if (phase === 'active' && exam && activeQuestion) {
    const suggestedSecs = exam.durationMinutes * 60;
    const overtime = elapsedSeconds > suggestedSecs;

    return (
      <div className="space-y-4">
        {/* Top Exam Status & Navigation Bar */}
        <div className="skewl-card p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono-eng uppercase tracking-wider opacity-70">
                Closed-Book Simulation · Hints Disabled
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
                title={`Suggested duration: ${exam.durationMinutes} minutes`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatDuration(elapsedSeconds)}</span>
                <span className="opacity-60">/ {exam.durationMinutes}m</span>
              </div>

              <div className="skewl-plaque px-2.5 py-1 text-xs font-mono-eng font-bold tabular-nums">
                {completeness.filledFields}/{completeness.totalFields} fields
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

          {/* Question Selector Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {exam.questions.map((q, idx) => {
              const qAns = answers[q.id] ?? {};
              const qComplete = q.fields.every((f) => isValidNumberInput(qAns[f.id]));
              const isCurrent = idx === activeQIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveQIdx(idx)}
                  style={
                    isCurrent
                      ? { borderColor: 'var(--accent-gold)', backgroundColor: 'var(--bg-surface-soft)' }
                      : qComplete
                        ? { borderColor: 'var(--accent)' }
                        : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-mono-eng font-bold ${
                    isCurrent ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <span>Q{q.number}</span>
                  {qComplete ? (
                    <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  ) : (
                    <span className="text-[10px] opacity-65">({q.points}pt)</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Question Workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-7 skewl-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span
                  className="inline-block text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  Question {activeQuestion.number} of {exam.questions.length} ·{' '}
                  {activeQuestion.topicBadge}
                </span>
                <h3 className="text-base font-display-ghibli font-bold">
                  <EngText text={activeQuestion.title} />
                </h3>
              </div>
              <span className="skewl-stamp-seal text-[10px] font-mono-eng font-bold">
                {activeQuestion.points} PTS
              </span>
            </div>

            <p className="text-xs sm:text-sm opacity-90">
              <EngText text={activeQuestion.prompt} />
            </p>

            {!activeQuestion.circuitBuildTask &&
              activeQuestion.stages &&
              activeQuestion.stages.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeQuestion.stages.map((st) => {
                  const selected =
                    (stageByQId[activeQuestion.id] ?? activeQuestion.stages![0].id) === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setStageByQId((prev) => ({ ...prev, [activeQuestion.id]: st.id }))
                      }
                      className={`px-2.5 py-1 skewl-tactile-btn text-xs font-mono-eng font-bold ${
                        selected ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            )}

            <CircuitSchematicSVG
              netlist={getDisplayNetlist(activeQuestion)}
              solved={activeQuestion.solved}
              showSolvedValues={false}
              registerActive={true}
            />

            {activeQuestion.circuitBuildTask && (
              <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-bold font-display-ghibli">
                  Interactive Circuit Build — {activeQuestion.circuitBuildTask.title}
                </div>
                <p className="text-[11px] opacity-80">
                  <EngText text={activeQuestion.circuitBuildTask.prompt} />
                </p>
                <CircuitBuilderCanvas
                  task={activeQuestion.circuitBuildTask}
                  value={
                    circuitAnswers[activeQuestion.id] ?? activeQuestion.circuitBuildTask.starterPage
                  }
                  onChange={(next) =>
                    setCircuitAnswers((prev) => ({ ...prev, [activeQuestion.id]: next }))
                  }
                />
              </div>
            )}
          </div>

          <div className="xl:col-span-5 skewl-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-display-ghibli font-bold">Answer Sheet</h4>
              <span className="text-[11px] font-mono-eng opacity-70">
                Use Scratch Pad (top bar) for rough work
              </span>
            </div>

            <div className="space-y-3">
              {activeQuestion.fields.map((field) => {
                const val = answers[activeQuestion.id]?.[field.id] ?? '';
                const valid = isValidNumberInput(val);
                return (
                  <label key={field.id} className="block space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>
                        <EngText text={field.label} />
                      </span>
                      <span className="font-mono-eng opacity-70">Unit: {field.unit}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={val}
                        onChange={(e) =>
                          handleAnswerChange(activeQuestion.id, field.id, e.target.value)
                        }
                        placeholder="Enter numeric value..."
                        className="flex-1 px-3 py-2 rounded-lg border text-sm font-mono-eng skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
                        style={{
                          borderColor: valid ? 'var(--accent)' : 'var(--border-color)',
                        }}
                      />
                      <span className="text-xs font-mono-eng font-bold w-14 shrink-0 text-right opacity-80">
                        {field.unit}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                disabled={activeQIdx === 0}
                onClick={() => setActiveQIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                disabled={activeQIdx >= exam.questions.length - 1}
                onClick={() => setActiveQIdx((i) => Math.min(exam.questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold disabled:opacity-35"
              >
                <span>Next Question</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="skewl-plaque p-3 space-y-2.5">
              {!completeness.allComplete ? (
                <div className="flex items-start gap-2 text-xs opacity-85">
                  <ShieldAlert
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: 'var(--accent-gold)' }}
                  />
                  <span>
                    Complete all numeric fields before grading. Incomplete questions:{' '}
                    <strong className="font-mono-eng">
                      {completeness.incompleteQuestions.map((n) => `Q${n}`).join(', ')}
                    </strong>
                    .
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>All {completeness.totalFields} fields filled. Ready to submit for grading.</span>
                </div>
              )}

              <button
                type="button"
                disabled={!completeness.allComplete}
                onClick={handleSubmitExam}
                className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs sm:text-sm font-bold disabled:opacity-40"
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
              Graded Exam Report · Official Walkthroughs Unlocked
            </div>
            <h2 className="text-lg sm:text-xl font-display-ghibli font-bold">{report.examTitle}</h2>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-eng opacity-80">
              <span>
                Score: <strong>{report.earnedPoints}</strong> / {report.totalPoints} pts (
                <strong>{report.percent}%</strong>)
              </span>
              <span>·</span>
              <span>
                Letter Grade: <strong style={{ color: 'var(--accent-gold)' }}>{report.letterGrade}</strong>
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

        <div className="space-y-4">
          {exam.questions.map((q) => {
            const qGrade = report.questionGrades.find((g) => g.questionId === q.id);
            const hasSolvedVoltages = Object.keys(q.solved.nodeVoltages ?? {}).length > 0;
            return (
              <div key={q.id} className="skewl-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span
                      className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                      style={{ color: 'var(--accent-gold)' }}
                    >
                      Question {q.number} · {q.topicBadge}
                    </span>
                    <h3 className="text-base font-display-ghibli font-bold">
                      <EngText text={q.title} />
                    </h3>
                  </div>
                  <span
                    className="skewl-stamp-seal text-xs font-mono-eng font-bold"
                    style={{
                      borderColor:
                        qGrade && qGrade.pointsEarned === q.points
                          ? 'var(--accent)'
                          : 'var(--accent-gold)',
                    }}
                  >
                    {qGrade?.pointsEarned ?? 0} / {q.points} PTS
                  </span>
                </div>

                <p className="text-xs opacity-85">
                  <EngText text={q.prompt} />
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-6 space-y-2">
                    {q.stages && q.stages.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {q.stages.map((st) => {
                          const selected =
                            (stageByQId[q.id] ?? q.stages![0].id) === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() =>
                                setStageByQId((prev) => ({ ...prev, [q.id]: st.id }))
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-mono-eng font-bold border ${
                                selected ? 'skewl-accent-bg text-white border-transparent' : 'skewl-surface-soft'
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <CircuitSchematicSVG
                      netlist={getDisplayNetlist(q)}
                      solved={q.solved}
                      showSolvedValues={hasSolvedVoltages}
                      registerActive={false}
                    />
                  </div>

                  <div className="lg:col-span-6 space-y-3">
                    <div className="skewl-plaque p-3 space-y-2">
                      <div className="text-[10px] font-mono-eng uppercase font-bold opacity-75">
                        Field-by-Field Grading
                      </div>
                      {qGrade?.fieldResults.map((fr) => (
                        <div
                          key={fr.field.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs py-1 border-b last:border-b-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center gap-1.5 font-semibold">
                            {fr.correct ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--accent)' }}
                              />
                            ) : (
                              <XCircle
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--accent-terracotta)' }}
                              />
                            )}
                            <span>
                              <EngText text={fr.field.label} />
                            </span>
                          </div>
                          <div className="font-mono-eng tabular-nums text-[11px]">
                            <span>Yours: </span>
                            <strong>
                              {fr.rawInput || '—'} {fr.field.unit}
                            </strong>
                            <span className="mx-1.5 opacity-50">|</span>
                            <span>Key: </span>
                            <strong style={{ color: 'var(--accent-gold)' }}>
                              {formatCleanNumber(fr.field.expected, 3)} {fr.field.unit}
                            </strong>
                          </div>
                        </div>
                      ))}
                      {qGrade?.circuitGrade && (
                        <div
                          className="pt-2 mt-1 border-t text-xs space-y-1"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-semibold">
                              {qGrade.circuitGrade.correct ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: 'var(--accent)' }}
                                />
                              ) : (
                                <XCircle
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: 'var(--accent-terracotta)' }}
                                />
                              )}
                              <span>Circuit Equivalent Build</span>
                            </div>
                            <span
                              className="font-mono-eng font-bold text-[11px]"
                              style={{
                                color: qGrade.circuitGrade.correct
                                  ? 'var(--accent)'
                                  : 'var(--accent-terracotta)',
                              }}
                            >
                              {qGrade.circuitGrade.correct ? 'Pass ✓' : 'Needs Fix'}
                            </span>
                          </div>
                          <p className="text-[11px] opacity-85">
                            <EngText text={qGrade.circuitGrade.summary} />
                          </p>
                          {qGrade.circuitGrade.details.length > 0 && (
                            <ul className="list-disc list-inside text-[10px] opacity-75 space-y-0.5">
                              {qGrade.circuitGrade.details.map((d, di) => (
                                <li key={di}>
                                  <EngText text={d} />
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="skewl-plaque p-3 space-y-1.5">
                      <div className="text-[10px] font-mono-eng uppercase font-bold opacity-75">
                        Official Solution Steps
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-xs leading-relaxed">
                        {q.solutionSteps.map((step, i) => (
                          <li key={i}>
                            <EngText text={step} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};
