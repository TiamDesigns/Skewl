import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import {
  addDaysIso,
  getLocalDateIso,
  parseLocalIsoDate,
  type StudyPlannerState,
} from './studyPlanner';

export type ReminderPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const REMINDER_ID_MIN = 10000;
const REMINDER_ID_MAX = 19999;

function parseScheduledDateTime(dateIso: string, timeHHMM: string): Date {
  const d = parseLocalIsoDate(dateIso);
  const [hhStr, mmStr] = (timeHHMM || '09:00').split(':');
  const hh = Math.max(0, Math.min(23, Number(hhStr) || 9));
  const mm = Math.max(0, Math.min(59, Number(mmStr) || 0));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0);
}

export async function checkReminderPermissionStatus(): Promise<ReminderPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestReminderPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted';
    } catch {
      return false;
    }
  }
  if (typeof Notification === 'undefined') return false;
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  } catch {
    return false;
  }
}

export async function syncPlannerReminders(
  state: StudyPlannerState,
): Promise<{ scheduledCount: number; mode: 'native-android' | 'web' | 'none' }> {
  if (typeof window === 'undefined') {
    return { scheduledCount: 0, mode: 'none' };
  }

  const now = new Date();
  const todayIso = getLocalDateIso(now);

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        return { scheduledCount: 0, mode: 'native-android' };
      }

      const pending = await LocalNotifications.getPending();
      const staleIds = pending.notifications
        .filter((n) => n.id >= REMINDER_ID_MIN && n.id <= REMINDER_ID_MAX)
        .map((n) => ({ id: n.id }));
      if (staleIds.length > 0) {
        await LocalNotifications.cancel({ notifications: staleIds });
      }

      const notifications: LocalNotificationSchema[] = [];
      let nextId = REMINDER_ID_MIN;

      // 1. Module completion goals (2 days before, 1 day before, and target due date)
      for (const goal of state.goals) {
        if (goal.completed || !goal.reminderEnabled) continue;
        const offsets: Array<[number, string]> = [
          [-2, 'In 2 days'],
          [-1, 'Tomorrow'],
          [0, 'Due today'],
        ];
        for (const [offset, tag] of offsets) {
          const targetDate = addDaysIso(goal.dueDate, offset);
          const fireAt = parseScheduledDateTime(targetDate, goal.reminderTime || '09:00');
          if (fireAt.getTime() <= now.getTime() + 15000) continue;
          notifications.push({
            id: nextId++,
            title: `Skewl Goal · ${goal.courseCode}`,
            body: `${tag}: Complete "${goal.title}" by ${goal.dueDate}.`,
            schedule: { at: fireAt },
          });
          if (nextId > REMINDER_ID_MAX) break;
        }
        if (nextId > REMINDER_ID_MAX) break;
      }

      // 2. Exam countdown reminders (7d, 3d, 1d before, and 08:00 exam morning)
      for (const exam of state.exams) {
        if (!exam.reminderEnabled) continue;
        const offsets: Array<[number, string]> = [
          [-7, '1 week away'],
          [-3, '3 days away'],
          [-1, 'Tomorrow'],
          [0, 'Exam today'],
        ];
        for (const [offset, tag] of offsets) {
          const targetDate = addDaysIso(exam.examDate, offset);
          const fireAt = parseScheduledDateTime(targetDate, offset === 0 ? '08:00' : '09:00');
          if (fireAt.getTime() <= now.getTime() + 15000) continue;
          notifications.push({
            id: nextId++,
            title: `Exam Reminder · ${exam.courseCode}`,
            body: `${exam.title} (${tag}${exam.examTime ? ` at ${exam.examTime}` : ''}).`,
            schedule: { at: fireAt },
          });
          if (nextId > REMINDER_ID_MAX) break;
        }
        if (nextId > REMINDER_ID_MAX) break;
      }

      // 3. Daily study plan summary reminders across upcoming 14 days
      const sessionsByDate = new Map<string, string[]>();
      for (const sess of state.planSessions) {
        if (sess.completed || sess.date < todayIso) continue;
        const list = sessionsByDate.get(sess.date) ?? [];
        list.push(`${sess.courseCode}: ${sess.topicLabel} (${sess.minutes}m)`);
        sessionsByDate.set(sess.date, list);
      }

      const sortedDates = Array.from(sessionsByDate.keys()).sort().slice(0, 14);
      for (const dateIso of sortedDates) {
        if (nextId > REMINDER_ID_MAX) break;
        const items = sessionsByDate.get(dateIso) ?? [];
        const fireAt = parseScheduledDateTime(dateIso, state.preferredReminderTime || '09:00');
        if (fireAt.getTime() <= now.getTime() + 15000) continue;
        notifications.push({
          id: nextId++,
          title: `Skewl Study Plan (${items.length} task${items.length > 1 ? 's' : ''})`,
          body: items.slice(0, 2).join(' · '),
          schedule: { at: fireAt },
        });
      }

      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
      }
      return { scheduledCount: notifications.length, mode: 'native-android' };
    } catch {
      return { scheduledCount: 0, mode: 'native-android' };
    }
  }

  // Desktop / Web browser fallback notification for items due today
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    const dueTodayGoals = state.goals.filter(
      (g) => !g.completed && g.reminderEnabled && g.dueDate === todayIso,
    );
    const examsToday = state.exams.filter((e) => e.reminderEnabled && e.examDate === todayIso);
    const todayTasks = state.planSessions.filter((s) => !s.completed && s.date === todayIso);
    const totalToday = dueTodayGoals.length + examsToday.length + todayTasks.length;

    const dedupeKey = `skewl_web_notified_${todayIso}`;
    try {
      if (totalToday > 0 && typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(dedupeKey)) {
        sessionStorage.setItem(dedupeKey, '1');
        new Notification('Skewl Study Reminders', {
          body: `${examsToday.length} exam(s), ${dueTodayGoals.length} module goal(s), ${todayTasks.length} study session(s) scheduled today.`,
        });
      }
    } catch {
      // ignore desktop Notification construction restrictions
    }
    return { scheduledCount: totalToday, mode: 'web' };
  }

  return { scheduledCount: 0, mode: 'none' };
}
