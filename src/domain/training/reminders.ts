/**
 * When to remind the runner of a planned session: one local notification per day that has a
 * session in the active plan, at the time the runner chose. Done sessions and days already
 * past are skipped. Only the next days are scheduled (the OS caps pending notifications, e.g.
 * 64 on iOS), and the app schedules them again whenever the plan changes or it opens.
 */
import { type PlanSession, sessionDate, type TrainingPlan } from './training-plan';

export type ReminderTime = { hour: number; minute: number };

export const DEFAULT_REMINDER_TIME: ReminderTime = { hour: 7, minute: 0 };

/** How many days ahead are scheduled each time. */
export const REMINDER_DAYS_AHEAD = 14;

/** Times offered in Settings: every 30 minutes from 05:00 to 22:00. */
export const REMINDER_TIMES: readonly ReminderTime[] = Array.from({ length: 35 }, (_, i) => ({
  hour: 5 + Math.floor(i / 2),
  minute: (i % 2) * 30,
}));

export type PlannedReminder = {
  /** Local date and time the notification fires. */
  at: Date;
  /** Sessions of that day not done yet, in day order (usually one). */
  sessions: PlanSession[];
};

export function isValidReminderTime(time: ReminderTime): boolean {
  return (
    Number.isInteger(time.hour) &&
    Number.isInteger(time.minute) &&
    time.hour >= 0 &&
    time.hour <= 23 &&
    time.minute >= 0 &&
    time.minute <= 59
  );
}

/**
 * Reminders for the plan from `now` to `daysAhead` days later, in date order.
 *
 * @param startDate plan start as "YYYY-MM-DD" (local calendar date)
 * @param completed keys of the sessions already done
 */
export function planReminders(
  plan: TrainingPlan,
  startDate: string,
  completed: ReadonlySet<string> | readonly string[],
  now: Date,
  time: ReminderTime,
  daysAhead: number = REMINDER_DAYS_AHEAD,
): PlannedReminder[] {
  if (!isValidReminderTime(time)) return [];
  const done = completed instanceof Set ? completed : new Set(completed as readonly string[]);
  const until = new Date(now);
  until.setDate(until.getDate() + daysAhead);

  const byDay = new Map<number, PlanSession[]>();
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      if (done.has(session.key)) continue;
      const list = byDay.get(session.dayOffset) ?? [];
      list.push(session);
      byDay.set(session.dayOffset, list);
    }
  }

  const reminders: PlannedReminder[] = [];
  for (const [offset, sessions] of byDay) {
    const at = sessionDate(startDate, offset);
    at.setHours(time.hour, time.minute, 0, 0);
    if (at.getTime() <= now.getTime() || at.getTime() > until.getTime()) continue;
    reminders.push({ at, sessions });
  }
  return reminders.sort((a, b) => a.at.getTime() - b.at.getTime());
}
