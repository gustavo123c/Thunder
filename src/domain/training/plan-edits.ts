/**
 * Changes the runner makes to a plan: add, remove, duplicate, reorder or move sessions and
 * set a session's steps. Every function returns a new plan (the input is never mutated) and
 * keeps each week's sessions in day order. A session the runner touches is marked `edited`.
 *
 * Also builds a plan from scratch: easy 30-minute runs on the chosen weekdays, for the
 * runner to change.
 */
import type { RunnerGoal } from '../types/profile';
import { type PlanSession, type PlanWeek, planWeekAt, type TrainingPlan } from './training-plan';
import type { TrainingLevel } from './workout-generator';
import type { Workout } from './workout-model';

function byDay(a: PlanSession, b: PlanSession): number {
  return a.dayOffset - b.dayOffset;
}

function mapWeeks(plan: TrainingPlan, fn: (week: PlanWeek) => PlanWeek): TrainingPlan {
  return { ...plan, weeks: plan.weeks.map(fn) };
}

export function findSession(plan: TrainingPlan, key: string): PlanSession | null {
  for (const week of plan.weeks) {
    const session = week.sessions.find((s) => s.key === key);
    if (session) return session;
  }
  return null;
}

/** A key no session of the plan uses yet ("u1", "u2"…); keys of done sessions stay valid. */
export function newSessionKey(plan: TrainingPlan): string {
  let max = 0;
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      const match = /^u(\d+)$/.exec(session.key);
      if (match) max = Math.max(max, Number(match[1]));
    }
  }
  return `u${max + 1}`;
}

/** First and last day offset of a plan week (1-based). */
export function weekDays(week: number): { first: number; last: number } {
  return { first: (week - 1) * 7, last: (week - 1) * 7 + 6 };
}

export function updateSession(
  plan: TrainingPlan,
  key: string,
  patch: Partial<Omit<PlanSession, 'key'>>,
): TrainingPlan {
  return mapWeeks(plan, (week) => ({
    ...week,
    sessions: week.sessions
      .map((s) => (s.key === key ? { ...s, ...patch, edited: true } : s))
      .sort(byDay),
  }));
}

/** Sets the steps of a session: from now on it is run as written. */
export function setSessionWorkout(plan: TrainingPlan, key: string, workout: Workout): TrainingPlan {
  return updateSession(plan, key, { workout });
}

export function removeSession(plan: TrainingPlan, key: string): TrainingPlan {
  return mapWeeks(plan, (week) => ({
    ...week,
    sessions: week.sessions.filter((s) => s.key !== key),
  }));
}

/** Adds a session to the plan week its day falls in. Ignored outside the plan. */
export function addSession(
  plan: TrainingPlan,
  session: Omit<PlanSession, 'key' | 'edited'>,
): TrainingPlan {
  const weekNumber = planWeekAt(session.dayOffset);
  const added: PlanSession = { ...session, key: newSessionKey(plan), edited: true };
  return mapWeeks(plan, (week) =>
    week.week === weekNumber ? { ...week, sessions: [...week.sessions, added].sort(byDay) } : week,
  );
}

/**
 * A copy of the session on the next day of the same week (the same day when it is the last
 * one). The copy gets its own key and is never marked done.
 */
export function duplicateSession(plan: TrainingPlan, key: string): TrainingPlan {
  const session = findSession(plan, key);
  if (!session) return plan;
  const { last } = weekDays(planWeekAt(session.dayOffset));
  const { key: _key, edited: _edited, ...rest } = session;
  return addSession(plan, { ...rest, dayOffset: Math.min(session.dayOffset + 1, last) });
}

/** Moves a session to another day; it changes week when the day is in another week. */
export function moveSession(plan: TrainingPlan, key: string, dayOffset: number): TrainingPlan {
  const session = findSession(plan, key);
  const target = planWeekAt(dayOffset);
  if (!session || !plan.weeks.some((w) => w.week === target)) return plan;
  if (session.dayOffset === dayOffset) return plan;
  const moved: PlanSession = { ...session, dayOffset, edited: true };
  return mapWeeks(plan, (week) => {
    const others = week.sessions.filter((s) => s.key !== key);
    return { ...week, sessions: week.week === target ? [...others, moved].sort(byDay) : others };
  });
}

/**
 * Drag and drop inside a week: the sessions change order and take the days in the order
 * they had (Tue/Thu/Sat stay Tue/Thu/Sat). Sessions whose day changed are marked edited.
 */
export function reorderWeek(
  plan: TrainingPlan,
  weekNumber: number,
  from: number,
  to: number,
): TrainingPlan {
  return mapWeeks(plan, (week) => {
    if (week.week !== weekNumber) return week;
    const sessions = [...week.sessions].sort(byDay);
    if (from === to || from < 0 || to < 0 || from >= sessions.length || to >= sessions.length) {
      return week;
    }
    const days = sessions.map((s) => s.dayOffset);
    const [moved] = sessions.splice(from, 1);
    sessions.splice(to, 0, moved!);
    return {
      ...week,
      sessions: sessions.map((s, i) =>
        s.dayOffset === days[i] ? s : { ...s, dayOffset: days[i]!, edited: true },
      ),
    };
  });
}

/** Whether the plan differs from the version it started as. */
export function isPlanChanged(plan: TrainingPlan, original: TrainingPlan | null): boolean {
  return original !== null && JSON.stringify(plan.weeks) !== JSON.stringify(original.weeks);
}

// ---------------------------------------------------------------------------
// Plan from scratch
// ---------------------------------------------------------------------------

export const MANUAL_PLAN_WEEKS = { min: 1, max: 24 } as const;
export const MANUAL_SESSION_MINUTES = 30;

export type ManualPlanRequest = {
  name: string;
  goal: RunnerGoal;
  level: TrainingLevel;
  weeks: number;
  /** Weekdays to run, 0 = Sunday … 6 = Saturday. */
  weekdays: readonly number[];
  /** Weekday of the start date (0 = Sunday). */
  startWeekday: number;
};

/** Easy 30-minute runs on the chosen weekdays of every week; the runner edits from there. */
export function manualTrainingPlan(request: ManualPlanRequest): TrainingPlan {
  const weekCount = Math.min(
    MANUAL_PLAN_WEEKS.max,
    Math.max(MANUAL_PLAN_WEEKS.min, Math.round(request.weeks)),
  );
  // Days into each plan week, in order (the plan week starts on the start date).
  const days = [...new Set(request.weekdays)]
    .filter((d) => d >= 0 && d <= 6)
    .map((d) => (d - request.startWeekday + 7) % 7)
    .sort((a, b) => a - b);
  const weeks: PlanWeek[] = [];
  for (let week = 1; week <= weekCount; week += 1) {
    weeks.push({
      week,
      kind: 'build',
      sessions: days.map((day, index) => ({
        key: `${week}-${index + 1}`,
        dayOffset: (week - 1) * 7 + day,
        type: 'easy',
        durationMin: MANUAL_SESSION_MINUTES,
      })),
    });
  }
  return { name: request.name.trim(), goal: request.goal, level: request.level, weeks };
}
