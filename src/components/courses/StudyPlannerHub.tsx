import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellOff,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardList,
  Clock,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { CourseDefinition } from '../../courses/registry';
import { CURRICULUM_MODULES } from '../../engine/curriculum';
import { CEG_CURRICULUM_MODULES } from '../../engine/ceg3136/curriculum';
import type { CegProgress } from '../../engine/ceg3136/types';
import {
  checkReminderPermissionStatus,
  requestReminderPermission,
  syncPlannerReminders,
  type ReminderPermissionState,
} from '../../engine/reminderService';
import {
  addDaysIso,
  diffDaysIso,
  generateBalancedStudyPlan,
  getCourseTopicOptions,
  getLocalDateIso,
  getUpcomingRemindersSummary,
  type CalendarExam,
  type StudyGoal,
  type StudyPlannerState,
} from '../../engine/studyPlanner';
import type { AppProgress } from '../../engine/types';
import { EngText } from '../common/EngText';

interface StudyPlannerHubProps {
  courses: CourseDefinition[];
  circuitProgress: AppProgress;
  cegProgress?: CegProgress;
  plannerState: StudyPlannerState;
  onChangePlannerState: (next: StudyPlannerState) => void;
  onOpenModule?: (courseId: string, moduleId?: string, subjectId?: string) => void;
  activeTabExternal?: 'calendar' | 'goals' | 'exams' | 'plan';
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatMonthYear(year: number, monthIdx: number): string {
  return new Date(year, monthIdx, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function buildCalendarGridDays(year: number, monthIdx: number): Array<{ iso: string; inMonth: boolean; dayNum: number }> {
  const firstDay = new Date(year, monthIdx, 1);
  const startDow = firstDay.getDay();
  const gridStart = new Date(year, monthIdx, 1 - startDow);
  const cells: Array<{ iso: string; inMonth: boolean; dayNum: number }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      iso: getLocalDateIso(d),
      inMonth: d.getMonth() === monthIdx,
      dayNum: d.getDate(),
    });
  }
  return cells;
}

export const StudyPlannerHub: React.FC<StudyPlannerHubProps> = ({
  courses,
  circuitProgress,
  cegProgress,
  plannerState,
  onChangePlannerState,
  onOpenModule,
  activeTabExternal,
}) => {
  const todayIso = getLocalDateIso();
  const [tab, setTab] = useState<'calendar' | 'goals' | 'exams' | 'plan'>('calendar');

  useEffect(() => {
    if (activeTabExternal) setTab(activeTabExternal);
  }, [activeTabExternal]);

  const nowDate = new Date();
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  // Reminder permission & sync feedback
  const [permState, setPermState] = useState<ReminderPermissionState>('prompt');
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);

  // Goal creation state
  const [goalCourseId, setGoalCourseId] = useState<string>(courses[0]?.id ?? 'elg-2138');
  const [goalOptionKey, setGoalOptionKey] = useState<string>('');
  const [goalCustomTitle, setGoalCustomTitle] = useState<string>('');
  const [goalDueDate, setGoalDueDate] = useState<string>(() => addDaysIso(todayIso, 7));
  const [goalReminderEnabled, setGoalReminderEnabled] = useState(true);
  const [goalReminderTime, setGoalReminderTime] = useState(
    plannerState.preferredReminderTime || '09:00',
  );

  // Exam creation state
  const [examCourseId, setExamCourseId] = useState<string>(courses[0]?.id ?? 'elg-2138');
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState<string>(() => addDaysIso(todayIso, 14));
  const [examTime, setExamTime] = useState('09:00');
  const [examReminderEnabled, setExamReminderEnabled] = useState(true);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [customExamTopicInput, setCustomExamTopicInput] = useState('');

  // Study Plan verification gate
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [allExamsConfirmed, setAllExamsConfirmed] = useState(false);
  const [planWarnings, setPlanWarnings] = useState<string[]>([]);

  useEffect(() => {
    checkReminderPermissionStatus().then(setPermState).catch(() => {});
  }, []);

  const syncWithState = (next: StudyPlannerState) => {
    onChangePlannerState(next);
    syncPlannerReminders(next)
      .then((res) => {
        if (res.mode === 'native-android' && res.scheduledCount > 0) {
          setReminderNotice(`${res.scheduledCount} tablet reminder(s) scheduled`);
        }
      })
      .catch(() => {});
  };

  const handleEnableReminders = async () => {
    const granted = await requestReminderPermission();
    const updatedPerm = await checkReminderPermissionStatus();
    setPermState(updatedPerm);
    if (granted) {
      const res = await syncPlannerReminders(plannerState);
      setReminderNotice(
        res.mode === 'native-android'
          ? `Tablet notifications active (${res.scheduledCount} scheduled)`
          : 'Desktop/Browser reminders enabled',
      );
    } else {
      setReminderNotice(
        'Notification permission blocked or unsupported in this window. Reminders still show inside the Calendar.',
      );
    }
  };

  const goalCourse = courses.find((c) => c.id === goalCourseId) ?? courses[0];
  const goalCourseOptions = useMemo(
    () => (goalCourse ? getCourseTopicOptions(goalCourse, circuitProgress, cegProgress) : []),
    [goalCourse, circuitProgress, cegProgress],
  );

  useEffect(() => {
    if (goalCourseOptions.length > 0 && !goalCourseOptions.some((o) => o.key === goalOptionKey)) {
      setGoalOptionKey(goalCourseOptions[0].key);
    }
  }, [goalCourseOptions, goalOptionKey]);

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalCourse || !goalDueDate) return;
    const chosenOpt = goalCourseOptions.find((o) => o.key === goalOptionKey);
    const cleanTitle =
      goalCustomTitle.trim() ||
      (chosenOpt ? `Complete ${chosenOpt.label}` : `Finish ${goalCourse.code} milestone`);

    const newGoal: StudyGoal = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      courseId: goalCourse.id,
      courseCode: goalCourse.code,
      moduleId: chosenOpt?.moduleId,
      subjectId: chosenOpt?.subjectId,
      title: cleanTitle,
      dueDate: goalDueDate,
      completed: chosenOpt?.completed ?? false,
      reminderEnabled: goalReminderEnabled,
      reminderTime: goalReminderTime || '09:00',
      createdAt: Date.now(),
    };

    const next = { ...plannerState, goals: [...plannerState.goals, newGoal] };
    syncWithState(next);
    setGoalCustomTitle('');
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === examCourseId) ?? courses[0];
    if (!course || !examTitle.trim() || !examDate) return;

    const newExam: CalendarExam = {
      id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      courseId: course.id,
      courseCode: course.code,
      courseTitle: course.title,
      accentHex: course.accentHex,
      title: examTitle.trim(),
      examDate,
      examTime: examTime.trim() || undefined,
      checkedTopicKeys: [],
      customTopics: [],
      reminderEnabled: examReminderEnabled,
      createdAt: Date.now(),
    };

    const next = {
      ...plannerState,
      exams: [...plannerState.exams, newExam].sort((a, b) => a.examDate.localeCompare(b.examDate)),
    };
    syncWithState(next);
    setExamTitle('');
    setEditingExamId(newExam.id);
    setAllExamsConfirmed(false);
  };

  const toggleExamTopicKey = (examId: string, topicKey: string) => {
    const nextExams = plannerState.exams.map((ex) => {
      if (ex.id !== examId) return ex;
      const has = ex.checkedTopicKeys.includes(topicKey);
      return {
        ...ex,
        checkedTopicKeys: has
          ? ex.checkedTopicKeys.filter((k) => k !== topicKey)
          : [...ex.checkedTopicKeys, topicKey],
      };
    });
    syncWithState({ ...plannerState, exams: nextExams });
  };

  const addCustomExamTopic = (examId: string) => {
    const txt = customExamTopicInput.trim();
    if (!txt) return;
    const nextExams = plannerState.exams.map((ex) =>
      ex.id === examId ? { ...ex, customTopics: [...ex.customTopics, txt] } : ex,
    );
    syncWithState({ ...plannerState, exams: nextExams });
    setCustomExamTopicInput('');
  };

  const handleConfirmBuildPlan = () => {
    if (!allExamsConfirmed) return;
    const result = generateBalancedStudyPlan({
      exams: plannerState.exams,
      courses,
      circuitProgress,
      cegProgress,
      todayIso,
      dailyStudyMinutes: plannerState.dailyStudyMinutes,
    });
    setPlanWarnings(result.warnings);
    const next: StudyPlannerState = {
      ...plannerState,
      planSessions: result.sessions,
      planGeneratedAt: Date.now(),
    };
    syncWithState(next);
    setVerifyOpen(false);
    setAllExamsConfirmed(false);
    setTab('plan');
  };

  const calendarCells = useMemo(() => buildCalendarGridDays(calYear, calMonth), [calYear, calMonth]);
  const summary = useMemo(
    () => getUpcomingRemindersSummary(plannerState, todayIso),
    [plannerState, todayIso],
  );

  const selectedDayExams = plannerState.exams.filter((e) => e.examDate === selectedDate);
  const selectedDayGoals = plannerState.goals.filter((g) => g.dueDate === selectedDate);
  const selectedDaySessions = plannerState.planSessions.filter((s) => s.date === selectedDate);

  const groupedSessions = useMemo(() => {
    const map = new Map<string, typeof plannerState.planSessions>();
    for (const sess of plannerState.planSessions) {
      const list = map.get(sess.date) ?? [];
      list.push(sess);
      map.set(sess.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [plannerState.planSessions]);

  const upcomingExamsCount = plannerState.exams.filter(
    (ex) => diffDaysIso(todayIso, ex.examDate) >= 0,
  ).length;

  return (
    <section className="skewl-card p-5 space-y-4" aria-label="Goals, Calendar and Study Planner">
      {/* Header + Reminder Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <h3 className="text-base sm:text-lg font-display-ghibli font-bold">
              Study Calendar, Module Goals &amp; Exam Planner
            </h3>
          </div>
          <p className="text-xs opacity-75">
            Set completion deadlines, check off exam modules, verify all exam dates, and spread out balanced study blocks across every course.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEnableReminders}
            style={
              permState === 'granted'
                ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                : { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
          >
            {permState === 'granted' ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>
              {permState === 'granted' ? 'Tablet Reminders On' : 'Enable Tablet Reminders'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAllExamsConfirmed(false);
              setVerifyOpen(true);
              setTab('plan');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Build Study Plan</span>
          </button>
        </div>
      </div>

      {/* Upcoming Reminder Status Pills */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-eng">
        <span className="skewl-plaque px-2.5 py-1">
          Exams (7d): <strong>{summary.examsSoon.length}</strong>
        </span>
        <span className="skewl-plaque px-2.5 py-1">
          Goals due (3d): <strong>{summary.goalsDueSoon.length}</strong>
        </span>
        <span className="skewl-plaque px-2.5 py-1">
          Today’s plan tasks: <strong>{summary.todaySessions.length}</strong>
        </span>
        {reminderNotice && (
          <span className="text-[11px] font-sans opacity-80">{reminderNotice}</span>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['calendar', 'Calendar', CalendarIcon],
            ['goals', `Module Goals (${plannerState.goals.length})`, Target],
            ['exams', `Exams & Content (${plannerState.exams.length})`, ClipboardList],
            ['plan', `Study Plan (${plannerState.planSessions.length})`, Sparkles],
          ] as const
        ).map(([tId, label, Icon]) => (
          <button
            key={tId}
            type="button"
            onClick={() => setTab(tId)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
              tab === tId ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: CALENDAR */}
      {tab === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-8 skewl-plaque p-3 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="p-1.5 skewl-tactile-btn skewl-surface"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-sm font-display-ghibli font-bold min-w-[145px] text-center">
                  {formatMonthYear(calYear, calMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="p-1.5 skewl-tactile-btn skewl-surface"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCalYear(now.getFullYear());
                  setCalMonth(now.getMonth());
                  setSelectedDate(getLocalDateIso(now));
                }}
                className="px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
              >
                Today
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono-eng uppercase opacity-70">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1 font-bold">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const dayExams = plannerState.exams.filter((e) => e.examDate === cell.iso);
                const dayGoals = plannerState.goals.filter((g) => g.dueDate === cell.iso);
                const daySessions = plannerState.planSessions.filter((s) => s.date === cell.iso);
                const isSelected = cell.iso === selectedDate;
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDate(cell.iso)}
                    style={{
                      borderColor: isSelected
                        ? 'var(--accent-gold)'
                        : isToday
                          ? 'var(--accent)'
                          : 'var(--border-subtle)',
                      backgroundColor: isSelected
                        ? 'var(--bg-surface-soft)'
                        : 'var(--bg-surface)',
                    }}
                    className={`min-h-[68px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                      cell.inMonth ? 'opacity-100' : 'opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-eng font-bold">
                      <span>{cell.dayNum}</span>
                      {isToday && (
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: 'var(--accent)' }}
                        />
                      )}
                    </div>

                    <div className="space-y-0.5 overflow-hidden">
                      {dayExams.slice(0, 2).map((ex) => (
                        <div
                          key={ex.id}
                          className="px-1 py-0.5 rounded text-[9px] font-mono-eng font-bold text-white truncate"
                          style={{ backgroundColor: ex.accentHex || 'var(--accent-terracotta)' }}
                        >
                          EXAM {ex.courseCode}
                        </div>
                      ))}
                      {dayGoals.slice(0, 1).map((g) => (
                        <div
                          key={g.id}
                          className="px-1 py-0.5 rounded text-[9px] font-bold truncate border"
                          style={{
                            borderColor: 'var(--accent-gold)',
                            color: 'var(--accent-gold)',
                          }}
                        >
                          GOAL {g.courseCode}
                        </div>
                      ))}
                      {daySessions.length > 0 && (
                        <div className="text-[9px] font-mono-eng opacity-80 truncate">
                          {daySessions.length} study task{daySessions.length > 1 ? 's' : ''}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Agenda Inspector */}
          <div className="xl:col-span-4 skewl-plaque p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono-eng uppercase opacity-70">Selected Day</div>
                <div className="text-sm font-display-ghibli font-bold">{selectedDate}</div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setGoalDueDate(selectedDate);
                    setTab('goals');
                  }}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                >
                  + Goal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExamDate(selectedDate);
                    setTab('exams');
                  }}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                >
                  + Exam
                </button>
              </div>
            </div>

            {selectedDayExams.length === 0 &&
            selectedDayGoals.length === 0 &&
            selectedDaySessions.length === 0 ? (
              <div className="p-3 rounded-lg border skewl-surface text-xs opacity-70">
                Nothing scheduled on {selectedDate}. Use + Goal or + Exam to schedule an item on this date.
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {selectedDayExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-2.5 rounded-lg border skewl-surface space-y-1"
                    style={{ borderColor: ex.accentHex }}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span style={{ color: ex.accentHex }}>
                        EXAM · {ex.courseCode}
                      </span>
                      {ex.examTime && <span className="font-mono-eng text-[11px]">{ex.examTime}</span>}
                    </div>
                    <div className="font-semibold">
                      {ex.courseId === 'ceg-3136' ? ex.title : <EngText text={ex.title} />}
                    </div>
                    <div className="text-[11px] opacity-75">
                      {ex.checkedTopicKeys.length + ex.customTopics.length} topic(s) on exam checklist
                    </div>
                  </div>
                ))}

                {selectedDayGoals.map((g) => (
                  <div
                    key={g.id}
                    className="p-2.5 rounded-lg border skewl-surface flex items-start justify-between gap-2"
                    style={{ borderColor: 'var(--accent-gold)' }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        syncWithState({
                          ...plannerState,
                          goals: plannerState.goals.map((item) =>
                            item.id === g.id ? { ...item, completed: !item.completed } : item,
                          ),
                        })
                      }
                      className="flex items-start gap-2 text-left flex-1"
                    >
                      {g.completed ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      ) : (
                        <Circle className="w-4 h-4 shrink-0 mt-0.5 opacity-60" />
                      )}
                      <div>
                        <div className="font-bold text-[11px]" style={{ color: 'var(--accent-gold)' }}>
                          GOAL · {g.courseCode}
                        </div>
                        <div className={g.completed ? 'line-through opacity-60' : 'font-semibold'}>
                          {g.courseId === 'ceg-3136' ? g.title : <EngText text={g.title} />}
                        </div>
                      </div>
                    </button>
                    {onOpenModule && (
                      <button
                        type="button"
                        onClick={() => onOpenModule(g.courseId, g.moduleId, g.subjectId)}
                        className="p-1 rounded skewl-surface-soft shrink-0"
                        title="Open Module"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {selectedDaySessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="p-2.5 rounded-lg border skewl-surface flex items-start justify-between gap-2"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        syncWithState({
                          ...plannerState,
                          planSessions: plannerState.planSessions.map((item) =>
                            item.id === sess.id ? { ...item, completed: !item.completed } : item,
                          ),
                        })
                      }
                      className="flex items-start gap-2 text-left flex-1"
                    >
                      {sess.completed ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                      ) : (
                        <Circle className="w-4 h-4 shrink-0 mt-0.5 opacity-60" />
                      )}
                      <div>
                        <div className="text-[10px] font-mono-eng font-bold uppercase opacity-75">
                          {sess.courseCode} · {sess.kind} · {sess.minutes}m
                        </div>
                        <div className={sess.completed ? 'line-through opacity-60' : 'font-semibold'}>
                          {sess.courseId === 'ceg-3136' ? (
                            sess.topicLabel
                          ) : (
                            <EngText text={sess.topicLabel} />
                          )}
                        </div>
                      </div>
                    </button>
                    {onOpenModule && (
                      <button
                        type="button"
                        onClick={() => onOpenModule(sess.courseId, sess.moduleId, sess.subjectId)}
                        className="p-1 rounded skewl-surface-soft shrink-0"
                        title="Jump to Module"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MODULE GOALS */}
      {tab === 'goals' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateGoal} className="skewl-plaque p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
            <div className="md:col-span-3">
              <label className="block font-bold mb-1">Course</label>
              <select
                value={goalCourseId}
                onChange={(e) => setGoalCourseId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border skewl-surface font-semibold"
                style={{ borderColor: 'var(--border-color)' }}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block font-bold mb-1">Module / Section Target</label>
              <select
                value={goalOptionKey}
                onChange={(e) => setGoalOptionKey(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border skewl-surface font-semibold"
                style={{ borderColor: 'var(--border-color)' }}
              >
                {goalCourseOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold mb-1">Complete By Date</label>
              <input
                type="date"
                required
                value={goalDueDate}
                onChange={(e) => setGoalDueDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border skewl-surface font-mono-eng"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>

            <div className="md:col-span-3">
              <label className="block font-bold mb-1">Reminder Time</label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={goalReminderTime}
                  onChange={(e) => setGoalReminderTime(e.target.value)}
                  className="flex-1 px-2 py-2 rounded-lg border skewl-surface font-mono-eng"
                  style={{ borderColor: 'var(--border-color)' }}
                />
                <button
                  type="button"
                  onClick={() => setGoalReminderEnabled((v) => !v)}
                  className={`p-2 skewl-tactile-btn ${
                    goalReminderEnabled ? 'skewl-accent-bg text-white' : 'skewl-surface opacity-70'
                  }`}
                  title={goalReminderEnabled ? 'Tablet reminder ON' : 'Tablet reminder OFF'}
                >
                  {goalReminderEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="md:col-span-9">
              <input
                type="text"
                value={goalCustomTitle}
                onChange={(e) => setGoalCustomTitle(e.target.value)}
                placeholder="Optional custom goal note (e.g. Master Mod 3 Supernode & finish 5/5 drills)"
                className="w-full px-3 py-2 rounded-lg border skewl-surface"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Module Goal</span>
              </button>
            </div>
          </form>

          {plannerState.goals.length === 0 ? (
            <div className="skewl-plaque p-4 text-xs opacity-75">
              No module completion goals set yet. Add a target above like “Complete Mod 4 by Friday” to track progress and receive tablet reminders.
            </div>
          ) : (
            <div className="space-y-2">
              {[...plannerState.goals]
                .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                .map((goal) => {
                  const daysLeft = diffDaysIso(todayIso, goal.dueDate);
                  return (
                    <div
                      key={goal.id}
                      className="skewl-plaque p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          syncWithState({
                            ...plannerState,
                            goals: plannerState.goals.map((g) =>
                              g.id === goal.id ? { ...g, completed: !g.completed } : g,
                            ),
                          })
                        }
                        className="flex items-center gap-2.5 text-left flex-1 min-w-[200px]"
                      >
                        {goal.completed ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                        ) : (
                          <Circle className="w-4 h-4 shrink-0 opacity-60" />
                        )}
                        <div>
                          <div className="font-bold">
                            <span className="font-mono-eng mr-1.5" style={{ color: 'var(--accent-gold)' }}>
                              [{goal.courseCode}]
                            </span>
                            <span className={goal.completed ? 'line-through opacity-55' : ''}>
                              {goal.courseId === 'ceg-3136' ? (
                                goal.title
                              ) : (
                                <EngText text={goal.title} />
                              )}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono-eng opacity-75">
                            Target: {goal.dueDate} ({daysLeft > 0 ? `${daysLeft}d left` : daysLeft === 0 ? 'Due Today' : `${Math.abs(daysLeft)}d overdue`}) · Reminder {goal.reminderEnabled ? `ON @ ${goal.reminderTime}` : 'OFF'}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        {onOpenModule && (
                          <button
                            type="button"
                            onClick={() => onOpenModule(goal.courseId, goal.moduleId, goal.subjectId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface font-bold"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            syncWithState({
                              ...plannerState,
                              goals: plannerState.goals.filter((g) => g.id !== goal.id),
                            })
                          }
                          className="p-1.5 skewl-tactile-btn skewl-surface"
                          style={{ color: 'var(--accent-terracotta)' }}
                          aria-label="Delete goal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EXAMS & EXPECTED CONTENT CHECKLIST */}
      {tab === 'exams' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateExam} className="skewl-plaque p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
            <div className="md:col-span-3">
              <label className="block font-bold mb-1">Course</label>
              <select
                value={examCourseId}
                onChange={(e) => setExamCourseId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border skewl-surface font-semibold"
                style={{ borderColor: 'var(--border-color)' }}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block font-bold mb-1">Exam Name *</label>
              <input
                type="text"
                required
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. Midterm Exam or Final Exam"
                className="w-full px-3 py-2 rounded-lg border skewl-surface"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold mb-1">Exam Date *</label>
              <input
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border skewl-surface font-mono-eng"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-2">
              <div className="flex-1">
                <label className="block font-bold mb-1">Time</label>
                <input
                  type="time"
                  value={examTime}
                  onChange={(e) => setExamTime(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg border skewl-surface font-mono-eng"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </div>
              <button
                type="button"
                onClick={() => setExamReminderEnabled((v) => !v)}
                className={`mt-5 p-2 skewl-tactile-btn ${
                  examReminderEnabled ? 'skewl-accent-bg text-white' : 'skewl-surface opacity-70'
                }`}
                title="Toggle exam reminders"
              >
                {examReminderEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </button>
              <button
                type="submit"
                className="mt-5 inline-flex items-center gap-1 px-3 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </form>

          {plannerState.exams.length === 0 ? (
            <div className="skewl-plaque p-4 text-xs opacity-75">
              No exams added yet. Add exams for your courses above, then check off which modules and subtopics will be covered on each exam.
            </div>
          ) : (
            <div className="space-y-3">
              {plannerState.exams.map((exam) => {
                const course = courses.find((c) => c.id === exam.courseId);
                const isEditing = editingExamId === exam.id;
                const daysLeft = diffDaysIso(todayIso, exam.examDate);
                const checkedCount = exam.checkedTopicKeys.length + exam.customTopics.length;

                return (
                  <div
                    key={exam.id}
                    className="skewl-plaque p-4 space-y-3"
                    style={{ borderColor: exam.accentHex }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-eng">
                          <span className="font-bold" style={{ color: exam.accentHex }}>
                            {exam.courseCode}
                          </span>
                          <span>· {exam.examDate}</span>
                          {exam.examTime && <span>@ {exam.examTime}</span>}
                          <span className="opacity-75">
                            ({daysLeft > 0 ? `in ${daysLeft}d` : daysLeft === 0 ? 'Today' : `${Math.abs(daysLeft)}d ago`})
                          </span>
                        </div>
                        <h4 className="text-sm font-display-ghibli font-bold">
                          {exam.courseId === 'ceg-3136' ? exam.title : <EngText text={exam.title} />}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingExamId(isEditing ? null : exam.id)}
                          className="px-2.5 py-1 skewl-tactile-btn skewl-surface text-xs font-bold"
                        >
                          {isEditing ? 'Hide Checklist' : `Edit Content (${checkedCount})`}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            syncWithState({
                              ...plannerState,
                              exams: plannerState.exams.filter((e) => e.id !== exam.id),
                            })
                          }
                          className="p-1.5 skewl-tactile-btn skewl-surface"
                          style={{ color: 'var(--accent-terracotta)' }}
                          aria-label="Delete exam"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && course && (
                      <div className="pt-2 border-t space-y-3 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[11px] font-mono-eng uppercase font-bold opacity-75">
                          Check Off Modules &amp; Sections Covered on This Exam:
                        </div>

                        {course.engine === 'circuit-theory-1' || course.engine === 'comp-arch-2' ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {(course.engine === 'comp-arch-2'
                              ? CEG_CURRICULUM_MODULES
                              : CURRICULUM_MODULES
                            ).map((mod) => {
                              const modKey = `${course.id}:${mod.id}`;
                              const modChecked = exam.checkedTopicKeys.includes(modKey);
                              return (
                                <div key={mod.id} className="p-2.5 rounded-lg border skewl-surface space-y-1.5">
                                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={modChecked}
                                      onChange={() => toggleExamTopicKey(exam.id, modKey)}
                                    />
                                    <span>
                                      Mod {mod.number} · {mod.shortTitle}
                                    </span>
                                  </label>
                                  <div className="pl-5 space-y-1">
                                    {mod.subjects.map((sub) => {
                                      const subKey = `${course.id}:${mod.id}:${sub.id}`;
                                      return (
                                        <label
                                          key={sub.id}
                                          className="flex items-center gap-2 text-[11px] opacity-85 cursor-pointer"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={exam.checkedTopicKeys.includes(subKey)}
                                            onChange={() => toggleExamTopicKey(exam.id, subKey)}
                                          />
                                          {course.engine === 'comp-arch-2' ? (
                                            <span>{sub.label}</span>
                                          ) : (
                                            <EngText text={sub.label} />
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(course.topics ?? []).map((t) => {
                              const key = `${course.id}:topic:${t.id}`;
                              return (
                                <label
                                  key={t.id}
                                  className="flex items-center gap-2 p-2 rounded border skewl-surface cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={exam.checkedTopicKeys.includes(key)}
                                    onChange={() => toggleExamTopicKey(exam.id, key)}
                                  />
                                  <EngText text={t.title} />
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {exam.customTopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {exam.customTopics.map((ct, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border skewl-surface text-[11px]"
                              >
                                <EngText text={ct} />
                                <button
                                  type="button"
                                  onClick={() =>
                                    syncWithState({
                                      ...plannerState,
                                      exams: plannerState.exams.map((ex) =>
                                        ex.id === exam.id
                                          ? {
                                              ...ex,
                                              customTopics: ex.customTopics.filter((_, i) => i !== idx),
                                            }
                                          : ex,
                                      ),
                                    })
                                  }
                                  className="opacity-65 hover:opacity-100"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={customExamTopicInput}
                            onChange={(e) => setCustomExamTopicInput(e.target.value)}
                            placeholder="Add custom exam topic or chapter note..."
                            className="flex-1 px-2.5 py-1.5 rounded border skewl-surface"
                            style={{ borderColor: 'var(--border-color)' }}
                          />
                          <button
                            type="button"
                            onClick={() => addCustomExamTopic(exam.id)}
                            className="px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                          >
                            Add Topic
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BALANCED STUDY PLANNER + MANDATORY EXAM VERIFICATION GATE */}
      {tab === 'plan' && (
        <div className="space-y-4">
          {verifyOpen && (
            <div
              className="skewl-card p-4 space-y-3"
              style={{ borderColor: 'var(--accent-gold)' }}
            >
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                <div>
                  <h4 className="text-sm font-display-ghibli font-bold">
                    Confirm All Course Exam Dates Before Planning
                  </h4>
                  <p className="text-xs opacity-80">
                    To balance workloads properly and avoid conflicts around other exams, confirm that you have added every upcoming exam date across all of your courses below.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {courses.map((course) => {
                  const courseExams = plannerState.exams.filter(
                    (e) => e.courseId === course.id && diffDaysIso(todayIso, e.examDate) >= 0,
                  );
                  return (
                    <div key={course.id} className="skewl-plaque p-2.5 space-y-1">
                      <div className="font-mono-eng font-bold" style={{ color: course.accentHex }}>
                        {course.code} · {course.title}
                      </div>
                      {courseExams.length === 0 ? (
                        <div className="flex items-center gap-1 text-[11px] opacity-75">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                          <span>No upcoming exams entered</span>
                        </div>
                      ) : (
                        <ul className="space-y-0.5 text-[11px] font-mono-eng">
                          {courseExams.map((ex) => (
                            <li key={ex.id}>
                              • {ex.examDate}: {ex.title}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="skewl-plaque p-2.5 space-y-1 block">
                  <span className="font-bold">Daily Study Cap (minutes/day)</span>
                  <input
                    type="number"
                    min={30}
                    max={480}
                    step={15}
                    value={plannerState.dailyStudyMinutes}
                    onChange={(e) =>
                      syncWithState({
                        ...plannerState,
                        dailyStudyMinutes: Math.max(30, Number(e.target.value) || 90),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border skewl-surface font-mono-eng"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>

                <label className="skewl-plaque p-2.5 space-y-1 block">
                  <span className="font-bold">Daily Reminder Time</span>
                  <input
                    type="time"
                    value={plannerState.preferredReminderTime}
                    onChange={(e) =>
                      syncWithState({
                        ...plannerState,
                        preferredReminderTime: e.target.value || '09:00',
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border skewl-surface font-mono-eng"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer p-2 rounded skewl-surface-soft">
                <input
                  type="checkbox"
                  checked={allExamsConfirmed}
                  onChange={(e) => setAllExamsConfirmed(e.target.checked)}
                />
                <span>
                  I confirm I have entered all upcoming exam dates across my courses (currently {upcomingExamsCount} exam(s)).
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVerifyOpen(false);
                    setTab('exams');
                  }}
                  className="px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                >
                  Add Another Exam First
                </button>
                <button
                  type="button"
                  disabled={!allExamsConfirmed || upcomingExamsCount === 0}
                  onClick={handleConfirmBuildPlan}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Generate Study Plan</span>
                </button>
              </div>
            </div>
          )}

          {planWarnings.length > 0 && (
            <div className="skewl-plaque p-3 space-y-1 text-xs" style={{ borderColor: 'var(--accent-gold)' }}>
              {planWarnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {groupedSessions.length === 0 ? (
            <div className="skewl-plaque p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="opacity-80">
                No study plan generated yet. Click “Build Study Plan” to verify your exam dates and distribute study blocks across your calendar.
              </span>
              <button
                type="button"
                onClick={() => {
                  setAllExamsConfirmed(false);
                  setVerifyOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Verify Exams &amp; Build Plan</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedSessions.map(([dateIso, sessions]) => {
                const totalDayMin = sessions.reduce((s, item) => s + item.minutes, 0);
                return (
                  <div key={dateIso} className="skewl-plaque p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono-eng">
                      <span className="font-bold">
                        {dateIso === todayIso ? `Today (${dateIso})` : dateIso}
                      </span>
                      <span className="inline-flex items-center gap-1 opacity-75">
                        <Clock className="w-3 h-3" />
                        {totalDayMin} min total
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {sessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="p-2 rounded border skewl-surface flex items-center justify-between gap-2 text-xs"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              syncWithState({
                                ...plannerState,
                                planSessions: plannerState.planSessions.map((item) =>
                                  item.id === sess.id
                                    ? { ...item, completed: !item.completed }
                                    : item,
                                ),
                              })
                            }
                            className="flex items-center gap-2 text-left flex-1"
                          >
                            {sess.completed ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                            ) : (
                              <Circle className="w-4 h-4 shrink-0 opacity-60" />
                            )}
                            <div>
                              <span
                                className="font-mono-eng font-bold mr-1.5"
                                style={{ color: sess.accentHex }}
                              >
                                {sess.courseCode}
                              </span>
                              <span className={sess.completed ? 'line-through opacity-55' : 'font-semibold'}>
                                {sess.courseId === 'ceg-3136' ? (
                                  sess.topicLabel
                                ) : (
                                  <EngText text={sess.topicLabel} />
                                )}
                              </span>
                              <span className="ml-2 text-[10px] font-mono-eng uppercase opacity-70">
                                ({sess.kind} · {sess.minutes}m for {sess.examTitle})
                              </span>
                            </div>
                          </button>
                          {onOpenModule && (
                            <button
                              type="button"
                              onClick={() => onOpenModule(sess.courseId, sess.moduleId, sess.subjectId)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold shrink-0"
                            >
                              <span>Study</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
