import type { CourseDefinition } from '../courses/registry';
import { CURRICULUM_MODULES, getModuleSubjectCompletion, getSubjectStreak } from './curriculum';
import { CEG_CURRICULUM_MODULES, getCegModuleSubjectCompletion } from './ceg3136/curriculum';
import type { CegProgress } from './ceg3136/types';
import type { AppProgress } from './types';

export const STUDY_PLANNER_STORAGE_KEY = 'skewl_study_planner_v1';

export interface StudyGoal {
  id: string;
  courseId: string;
  courseCode: string;
  moduleId?: string;
  subjectId?: string;
  title: string;
  dueDate: string; // YYYY-MM-DD (local date)
  completed: boolean;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM (24h)
  createdAt: number;
}

export interface CalendarExam {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  accentHex: string;
  title: string;
  examDate: string; // YYYY-MM-DD
  examTime?: string; // HH:MM
  checkedTopicKeys: string[];
  customTopics: string[];
  reminderEnabled: boolean;
  createdAt: number;
}

export interface StudyPlanSession {
  id: string;
  date: string; // YYYY-MM-DD
  examId: string;
  examTitle: string;
  courseId: string;
  courseCode: string;
  accentHex: string;
  moduleId?: string;
  subjectId?: string;
  topicKey?: string;
  topicLabel: string;
  minutes: number;
  kind: 'learn' | 'practice' | 'review';
  completed: boolean;
}

export interface StudyPlannerState {
  goals: StudyGoal[];
  exams: CalendarExam[];
  planSessions: StudyPlanSession[];
  planGeneratedAt: number | null;
  dailyStudyMinutes: number;
  preferredReminderTime: string; // HH:MM
}

export interface CourseExamTopicOption {
  key: string;
  label: string;
  courseId: string;
  moduleId?: string;
  subjectId?: string;
  parentModuleKey?: string;
  completed: boolean;
}

export interface GeneratedStudyPlanResult {
  sessions: StudyPlanSession[];
  warnings: string[];
  coveredExamCount: number;
}

export const DEFAULT_STUDY_PLANNER_STATE: StudyPlannerState = {
  goals: [],
  exams: [],
  planSessions: [],
  planGeneratedAt: null,
  dailyStudyMinutes: 90,
  preferredReminderTime: '09:00',
};

export function getLocalDateIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalIsoDate(iso: string): Date {
  const parts = iso.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const d = parseLocalIsoDate(iso);
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateIso(d);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseLocalIsoDate(fromIso);
  const b = parseLocalIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

export function loadStudyPlannerState(): StudyPlannerState {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_STUDY_PLANNER_STATE };
  }
  try {
    const raw = localStorage.getItem(STUDY_PLANNER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDY_PLANNER_STATE };
    const parsed = JSON.parse(raw);
    return {
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      planSessions: Array.isArray(parsed.planSessions) ? parsed.planSessions : [],
      planGeneratedAt: typeof parsed.planGeneratedAt === 'number' ? parsed.planGeneratedAt : null,
      dailyStudyMinutes:
        typeof parsed.dailyStudyMinutes === 'number' && parsed.dailyStudyMinutes >= 20
          ? parsed.dailyStudyMinutes
          : DEFAULT_STUDY_PLANNER_STATE.dailyStudyMinutes,
      preferredReminderTime:
        typeof parsed.preferredReminderTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.preferredReminderTime)
          ? parsed.preferredReminderTime
          : DEFAULT_STUDY_PLANNER_STATE.preferredReminderTime,
    };
  } catch {
    return { ...DEFAULT_STUDY_PLANNER_STATE };
  }
}

export function saveStudyPlannerState(state: StudyPlannerState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STUDY_PLANNER_STORAGE_KEY, JSON.stringify(state));
}

export function getCourseTopicOptions(
  course: CourseDefinition,
  circuitProgress: AppProgress,
  cegProgress?: CegProgress,
): CourseExamTopicOption[] {
  if (course.engine === 'circuit-theory-1') {
    const opts: CourseExamTopicOption[] = [];
    for (const mod of CURRICULUM_MODULES) {
      const modProg = circuitProgress[mod.id];
      const modComp = getModuleSubjectCompletion(mod, modProg);
      const modKey = `${course.id}:${mod.id}`;
      opts.push({
        key: modKey,
        label: `Mod ${mod.number} · ${mod.shortTitle}`,
        courseId: course.id,
        moduleId: mod.id,
        completed: modComp.allCompleted || Boolean(modProg?.badgeEarned),
      });
      for (const subj of mod.subjects) {
        const streak = getSubjectStreak(modProg, subj.id);
        opts.push({
          key: `${course.id}:${mod.id}:${subj.id}`,
          label: `Mod ${mod.number} → ${subj.label}`,
          courseId: course.id,
          moduleId: mod.id,
          subjectId: subj.id,
          parentModuleKey: modKey,
          completed: streak >= mod.targetDrills,
        });
      }
    }
    return opts;
  }

  if (course.engine === 'comp-arch-2') {
    const opts: CourseExamTopicOption[] = [];
    for (const mod of CEG_CURRICULUM_MODULES) {
      const modProg = cegProgress?.[mod.id];
      const modComp = getCegModuleSubjectCompletion(mod, modProg);
      const modKey = `${course.id}:${mod.id}`;
      opts.push({
        key: modKey,
        label: `Mod ${mod.number} · ${mod.shortTitle}`,
        courseId: course.id,
        moduleId: mod.id,
        completed: modComp.allCompleted || Boolean(modProg?.badgeEarned),
      });
      for (const subj of mod.subjects) {
        const streak = getSubjectStreak(modProg, subj.id);
        opts.push({
          key: `${course.id}:${mod.id}:${subj.id}`,
          label: `Mod ${mod.number} → ${subj.label}`,
          courseId: course.id,
          moduleId: mod.id,
          subjectId: subj.id,
          parentModuleKey: modKey,
          completed: streak >= mod.targetDrills,
        });
      }
    }
    return opts;
  }

  return (course.topics ?? []).map((t) => ({
    key: `${course.id}:topic:${t.id}`,
    label: t.title,
    courseId: course.id,
    completed: t.completed,
  }));
}

interface InternalExamTask {
  exam: CalendarExam;
  topicKey?: string;
  moduleId?: string;
  subjectId?: string;
  label: string;
  minutes: number;
  kind: 'learn' | 'practice' | 'review';
}

/**
 * Generates a balanced, conflict-aware multi-course study plan from today up to
 * each upcoming exam's date. Spreads study sessions across available days while
 * accounting for overlapping course exams (reducing non-exam study load on exam days
 * and prioritizing earlier exams while still interleaving concurrent courses).
 */
export function generateBalancedStudyPlan(params: {
  exams: CalendarExam[];
  courses: CourseDefinition[];
  circuitProgress: AppProgress;
  cegProgress?: CegProgress;
  todayIso?: string;
  dailyStudyMinutes?: number;
}): GeneratedStudyPlanResult {
  const todayIso = params.todayIso ?? getLocalDateIso();
  const maxDailyMin = Math.max(30, Math.min(480, params.dailyStudyMinutes ?? 90));
  const warnings: string[] = [];

  const upcomingExams = [...params.exams]
    .filter((ex) => diffDaysIso(todayIso, ex.examDate) >= 0)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  if (upcomingExams.length === 0) {
    return {
      sessions: [],
      warnings: ['Add at least one upcoming exam date to build a study plan.'],
      coveredExamCount: 0,
    };
  }

  const courseById = new Map(params.courses.map((c) => [c.id, c]));
  const topicOptionMap = new Map<string, CourseExamTopicOption>();
  for (const c of params.courses) {
    for (const opt of getCourseTopicOptions(c, params.circuitProgress, params.cegProgress)) {
      topicOptionMap.set(opt.key, opt);
    }
  }

  // Build per-exam study queues
  const queueByExamId = new Map<string, InternalExamTask[]>();
  const allExamDatesSet = new Set(upcomingExams.map((ex) => ex.examDate));

  for (const ex of upcomingExams) {
    const daysAvail = diffDaysIso(todayIso, ex.examDate);
    if (daysAvail === 0) {
      warnings.push(
        `${ex.courseCode} (${ex.title}) is today — scheduled a focused last-minute review slot.`,
      );
    }

    const tasks: InternalExamTask[] = [];
    const seenLabels = new Set<string>();
    const checkedKeys = ex.checkedTopicKeys ?? [];

    // Filter out redundant whole-module key if specific sub-sections inside that module were also checked
    const checkedSet = new Set(checkedKeys);
    const expandedKeys: string[] = [];
    for (const key of checkedKeys) {
      const opt = topicOptionMap.get(key);
      if (!opt) continue;
      if (!opt.parentModuleKey && opt.moduleId) {
        const hasChildChecked = Array.from(checkedSet).some((other) =>
          other.startsWith(`${key}:`),
        );
        if (hasChildChecked) continue;
      }
      expandedKeys.push(key);
    }

    for (const key of expandedKeys) {
      const opt = topicOptionMap.get(key);
      if (!opt) continue;
      seenLabels.add(opt.label);
      tasks.push({
        exam: ex,
        topicKey: key,
        moduleId: opt.moduleId,
        subjectId: opt.subjectId,
        label: opt.label,
        minutes: opt.completed ? 20 : 45,
        kind: opt.completed ? 'review' : 'learn',
      });
    }

    for (const custom of ex.customTopics ?? []) {
      const clean = custom.trim();
      if (!clean || seenLabels.has(clean)) continue;
      seenLabels.add(clean);
      tasks.push({
        exam: ex,
        label: clean,
        minutes: 40,
        kind: 'practice',
      });
    }

    if (tasks.length === 0) {
      const course = courseById.get(ex.courseId);
      const fallbackPrefix = course ? `${course.code} ` : '';
      tasks.push(
        {
          exam: ex,
          label: `${fallbackPrefix}Core Concepts & Problem Walkthrough`,
          minutes: 45,
          kind: 'learn',
        },
        {
          exam: ex,
          label: `${fallbackPrefix}Timed Practice Problems`,
          minutes: 45,
          kind: 'practice',
        },
      );
    }

    // Reserve a dedicated final pre-exam consolidated review session
    tasks.push({
      exam: ex,
      moduleId: tasks[0]?.moduleId,
      subjectId: tasks[0]?.subjectId,
      label: `Cumulative Mock Review · ${ex.title}`,
      minutes: 30,
      kind: 'review',
    });

    queueByExamId.set(ex.id, tasks);
  }

  const latestExamDate = upcomingExams[upcomingExams.length - 1].examDate;
  const totalHorizonDays = Math.max(1, diffDaysIso(todayIso, latestExamDate) + 1);
  const sessions: StudyPlanSession[] = [];
  let seq = 1;
  let lastPickedExamId: string | null = null;

  for (let dayOffset = 0; dayOffset < totalHorizonDays; dayOffset++) {
    const dateIso = addDaysIso(todayIso, dayOffset);

    // Exams that still have pending tasks and whose exam date is >= today in loop
    const eligibleExams = upcomingExams.filter(
      (ex) => diffDaysIso(dateIso, ex.examDate) >= 0 && (queueByExamId.get(ex.id)?.length ?? 0) > 0,
    );
    if (eligibleExams.length === 0) continue;

    // Check remaining load across eligible exams to pace smoothly (avoid front-load cramming)
    let totalRemainingMinutes = 0;
    let maxDaysLeft = 1;
    let maxUrgentRate = 0;
    for (const ex of eligibleExams) {
      const q = queueByExamId.get(ex.id) ?? [];
      const qMin = q.reduce((s, t) => s + t.minutes, 0);
      totalRemainingMinutes += qMin;
      const daysUntilEx = Math.max(1, diffDaysIso(dateIso, ex.examDate));
      if (daysUntilEx > maxDaysLeft) maxDaysLeft = daysUntilEx;
      maxUrgentRate = Math.max(maxUrgentRate, Math.ceil(qMin / daysUntilEx));
    }

    const paceTarget = Math.max(
      Math.ceil(totalRemainingMinutes / maxDaysLeft),
      maxUrgentRate,
    );

    // Account for other course exams happening ON this calendar date (preserve energy/bandwidth)
    const hasExamOnThisDay = allExamDatesSet.has(dateIso);
    let dayBudget = Math.min(maxDailyMin, Math.max(30, paceTarget));
    if (hasExamOnThisDay) {
      dayBudget = Math.max(30, Math.round(dayBudget * 0.5));
    }

    let usedMinutes = 0;
    const pickedTodayExamIds = new Set<string>();

    while (usedMinutes < dayBudget) {
      const remainingBudget = dayBudget - usedMinutes;

      // Score eligible exams by urgency = remainingTaskMin / max(0.75, daysUntilExam)
      // plus gentle rotation bonus so concurrent courses interleave cleanly
      let chosenExam: CalendarExam | null = null;
      let bestScore = -Infinity;

      for (const ex of eligibleExams) {
        const q = queueByExamId.get(ex.id);
        if (!q || q.length === 0) continue;

        const daysUntil = diffDaysIso(dateIso, ex.examDate);
        // Never schedule non-review heavy work on the day of an exam itself unless it's its final review
        if (daysUntil === 0 && q.length > 1) {
          // still allow review task on exam day if nothing else
        }
        const remMin = q.reduce((s, t) => s + t.minutes, 0);
        const urgency = remMin / Math.max(0.75, daysUntil);
        const alreadyPickedPenalty = pickedTodayExamIds.has(ex.id) ? 0.55 : 1;
        const interleaveBonus = ex.id === lastPickedExamId ? 0.88 : 1.08;
        const imminentDayBeforeBoost = daysUntil <= 1 ? 1.55 : 1;
        const score = urgency * alreadyPickedPenalty * interleaveBonus * imminentDayBeforeBoost;

        if (score > bestScore) {
          bestScore = score;
          chosenExam = ex;
        }
      }

      if (!chosenExam) break;
      const queue = queueByExamId.get(chosenExam.id)!;

      // Keep the very last review task as the final step when other tasks remain
      const nextTask = queue[0];
      if (usedMinutes > 0 && nextTask.minutes > remainingBudget + 15) {
        break;
      }

      queue.shift();
      usedMinutes += nextTask.minutes;
      pickedTodayExamIds.add(chosenExam.id);
      lastPickedExamId = chosenExam.id;

      sessions.push({
        id: `sp-${dateIso}-${seq++}`,
        date: dateIso,
        examId: chosenExam.id,
        examTitle: chosenExam.title,
        courseId: chosenExam.courseId,
        courseCode: chosenExam.courseCode,
        accentHex: chosenExam.accentHex,
        moduleId: nextTask.moduleId,
        subjectId: nextTask.subjectId,
        topicKey: nextTask.topicKey,
        topicLabel: nextTask.label,
        minutes: nextTask.minutes,
        kind: nextTask.kind,
        completed: false,
      });

      // Avoid dumping an entire queue onto one day if later days are still available unless behind pace
      if (usedMinutes >= dayBudget) break;
    }
  }

  // Check if any tasks couldn't fit before an exam date inside the daily study cap
  for (const ex of upcomingExams) {
    const leftover = queueByExamId.get(ex.id) ?? [];
    if (leftover.length > 0) {
      warnings.push(
        `${ex.courseCode} (${ex.title} on ${ex.examDate}) had ${leftover.length} extra topics exceeding ${maxDailyMin} min/day — final crunch review slots added.`,
      );
      const fallbackDate =
        diffDaysIso(todayIso, ex.examDate) > 0 ? addDaysIso(ex.examDate, -1) : todayIso;
      for (const task of leftover) {
        sessions.push({
          id: `sp-overflow-${seq++}`,
          date: fallbackDate,
          examId: ex.id,
          examTitle: ex.title,
          courseId: ex.courseId,
          courseCode: ex.courseCode,
          accentHex: ex.accentHex,
          moduleId: task.moduleId,
          subjectId: task.subjectId,
          topicKey: task.topicKey,
          topicLabel: task.label,
          minutes: task.minutes,
          kind: task.kind,
          completed: false,
        });
      }
    }
  }

  sessions.sort((a, b) => a.date.localeCompare(b.date));

  return {
    sessions,
    warnings,
    coveredExamCount: upcomingExams.length,
  };
}

export function getUpcomingRemindersSummary(
  state: StudyPlannerState,
  todayIso = getLocalDateIso(),
): {
  goalsDueSoon: StudyGoal[];
  examsSoon: CalendarExam[];
  todaySessions: StudyPlanSession[];
} {
  const goalsDueSoon = state.goals.filter((g) => {
    if (g.completed) return false;
    const d = diffDaysIso(todayIso, g.dueDate);
    return d <= 3;
  });

  const examsSoon = state.exams.filter((ex) => {
    const d = diffDaysIso(todayIso, ex.examDate);
    return d >= 0 && d <= 7;
  });

  const todaySessions = state.planSessions.filter((s) => !s.completed && s.date === todayIso);
  return { goalsDueSoon, examsSoon, todaySessions };
}
