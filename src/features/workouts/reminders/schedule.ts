/**
 * Daily workout reminders: turns the active plan into local notifications (one per day
 * with a session, at the chosen time) and keeps them in sync with the plan.
 */
import { planReminders, type ReminderTime } from '@/domain/training/reminders';
import { formatReminderBody } from '@/lib/format';
import {
  cancelScheduledNotifications,
  type LocalNotification,
  replaceScheduledNotifications,
} from '@/services/notifications/notifications';

import type { SavedPlan } from '../api/plans.api';
import { sessionMinutes, sessionTitle } from '../plan-session';
import { useReminderSettings } from '../store/reminder-settings.store';

export const REMINDER_PREFIX = 'workout-reminder:';

type PlanForReminders = Pick<SavedPlan, 'startDate' | 'plan' | 'completed'>;

export function reminderNotifications(
  plan: PlanForReminders,
  time: ReminderTime,
  now: Date,
): LocalNotification[] {
  return planReminders(plan.plan, plan.startDate, plan.completed, now, time).map(
    ({ at, sessions }) => {
      const [first, ...others] = sessions;
      return {
        // One id per calendar day, so a day is never reminded twice.
        id: `${REMINDER_PREFIX}${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`,
        at,
        title: 'Treino de hoje',
        body: formatReminderBody(sessionTitle(first!), sessionMinutes(first!, null), others.length),
      };
    },
  );
}

// What was last sent to the OS, so re-renders with the same plan don't reschedule.
let lastSignature: string | null = null;

// Each replace cancels then schedules; two of them running at once could leave the older
// list's reminders behind (e.g. one for a session just marked done). Run them in order.
let queue: Promise<void> = Promise.resolve();
function serially(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Schedules the reminders for `plan` (none when disabled or without a plan). Safe to call
 * often: nothing happens unless the result changed.
 */
export async function syncWorkoutReminders(
  plan: PlanForReminders | null,
  settings: { enabled: boolean; time: ReminderTime },
  now: Date = new Date(),
): Promise<void> {
  const items = settings.enabled && plan ? reminderNotifications(plan, settings.time, now) : [];
  const signature = JSON.stringify(items.map((i) => [i.id, i.at.getTime(), i.body]));
  if (signature === lastSignature) return;
  // Nothing was ever scheduled and nothing is wanted: don't even load the module.
  if (lastSignature === null && items.length === 0 && !settings.enabled) {
    lastSignature = signature;
    return;
  }
  lastSignature = signature;
  await serially(() => replaceScheduledNotifications(REMINDER_PREFIX, items));
}

/** Removes every workout reminder on sign out (the preference itself stays on the device). */
export async function cancelWorkoutReminders(): Promise<void> {
  // Turned off → already cancelled when it was turned off; don't load the module for nothing.
  if (!useReminderSettings.getState().enabled) return;
  lastSignature = JSON.stringify([]);
  await serially(() => cancelScheduledNotifications(REMINDER_PREFIX));
}

/** Test helper: forget what was scheduled. */
export function resetReminderSync(): void {
  lastSignature = null;
}
