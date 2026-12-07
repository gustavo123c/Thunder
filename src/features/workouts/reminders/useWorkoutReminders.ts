import { useEffect } from 'react';

import { usePlan } from '../hooks/usePlan';
import { useReminderSettings } from '../store/reminder-settings.store';
import { syncWorkoutReminders } from './schedule';

/**
 * Keeps the daily reminders in step with the active plan: any edit, restore, switch of the
 * active plan or session marked done changes the plan data and reschedules them. Mounted
 * once, in the tabs layout.
 */
export function useWorkoutReminders(userId: string) {
  const { data: plan } = usePlan(userId);
  const enabled = useReminderSettings((s) => s.enabled);
  const time = useReminderSettings((s) => s.time);
  const loaded = plan !== undefined;

  useEffect(() => {
    // Wait for the plans to load: scheduling "no plan" first would cancel and redo everything.
    if (!loaded) return;
    syncWorkoutReminders(plan, { enabled, time }).catch(() => undefined);
  }, [loaded, plan, enabled, time]);
}
