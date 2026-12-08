import { planWeekAt, type PlanSession, type TrainingPlan } from './training-plan';

/**
 * What the training tab highlights from the active plan today:
 * - `today`: a session planned for today that is not done yet;
 * - `next`: today's session is done, the next one is shown (it can be started early);
 * - `rest`: nothing planned today, with the next session when there is one;
 * - `over`: the plan has ended or has no session ahead.
 */
export type PlanToday =
  | { kind: 'today'; session: PlanSession }
  | { kind: 'next'; session: PlanSession }
  | { kind: 'rest'; next: PlanSession }
  | { kind: 'over' };

export function planToday(
  plan: TrainingPlan,
  todayOffset: number,
  done: ReadonlySet<string>,
): PlanToday {
  if (planWeekAt(todayOffset) > plan.weeks.length) return { kind: 'over' };
  const sessions = plan.weeks
    .flatMap((week) => week.sessions)
    .slice()
    .sort((a, b) => a.dayOffset - b.dayOffset);
  const todays = sessions.filter((s) => s.dayOffset === todayOffset);
  const pendingToday = todays.find((s) => !done.has(s.key));
  if (pendingToday) return { kind: 'today', session: pendingToday };
  const next = sessions.find((s) => s.dayOffset > todayOffset && !done.has(s.key));
  if (!next) return { kind: 'over' };
  return todays.length > 0 ? { kind: 'next', session: next } : { kind: 'rest', next };
}
