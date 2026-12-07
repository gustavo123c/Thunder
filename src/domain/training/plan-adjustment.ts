/**
 * Suggests lightening the next 7 days of the plan when the recent signs say so. It only
 * suggests: the runner sees the before/after and accepts or ignores it.
 *
 * Signs (the last 7 days):
 * - missed sessions: 2 or more planned sessions not done;
 * - fatigue: post-run feedback asking for something lighter, or two runs that felt too hard
 *   (out of breath / pace too hard);
 * - pain: an open pain of moderate level or more in a region that running loads, or a run
 *   that ended with pain.
 *
 * Changes (only sessions not done, not written or moved by the runner, not adjusted before):
 * - fatigue, pain, or 3+ missed sessions: quality sessions become easy runs (same length);
 * - every other session gets one step shorter (60 → 45 min, 30 → 20 min…);
 * - fatigue or pain: the long run moves one day later when that day is free.
 *
 * Feedback and pains are health data: callers pass them only with the runner's consent.
 */
import { type PainEntry, painLevel } from '../health/body-regions';
import { isRunningRegion } from './pain-load';
import type { FeedbackIssue, NextPreference } from './run-feedback';
import { dayOffset, type PlanSession, planWeekAt, type TrainingPlan } from './training-plan';
import { type RunWorkoutType, WORKOUT_DURATIONS, type WorkoutDuration } from './workout-generator';

export const ADJUSTMENT_WINDOW_DAYS = 7;
export const MISSED_THRESHOLD = 2;

/** Session types with hard efforts, swapped for an easy run when the runner needs rest. */
const QUALITY_TYPES: readonly RunWorkoutType[] = [
  'intervals',
  'fartlek',
  'tempo',
  'hills',
  'progressive',
];

export type RecentFeedback = {
  createdAt: string;
  issues: readonly FeedbackIssue[];
  nextPreference?: NextPreference | null;
};

export type AdjustmentReason =
  { kind: 'missed'; count: number } | { kind: 'fatigue' } | { kind: 'pain'; pains: PainEntry[] };

export type SessionShape = Pick<PlanSession, 'dayOffset' | 'type' | 'durationMin'>;

export type SessionChange = { key: string; before: SessionShape; after: SessionShape };

export type PlanAdjustment = { reasons: AdjustmentReason[]; changes: SessionChange[] };

export type AdjustmentInput = {
  plan: TrainingPlan;
  startDate: string;
  completed: readonly string[];
  today: Date;
  /** Post-run feedback (any age; only the last 7 days count). Empty without consent. */
  feedback: readonly RecentFeedback[];
  /** Open pains. Empty without consent. */
  pains: readonly PainEntry[];
};

/** One step shorter on the generator's scale; 20 min stays 20 min. */
export function shorterDuration(minutes: WorkoutDuration): WorkoutDuration {
  const index = WORKOUT_DURATIONS.indexOf(minutes);
  return index > 0 ? WORKOUT_DURATIONS[index - 1]! : WORKOUT_DURATIONS[0];
}

function allSessions(plan: TrainingPlan): PlanSession[] {
  return plan.weeks.flatMap((week) => week.sessions);
}

function lastPlanDay(plan: TrainingPlan): number {
  const weeks = plan.weeks.map((w) => w.week);
  return weeks.length === 0 ? -1 : Math.max(...weeks) * 7 - 1;
}

function reasonsFor(input: AdjustmentInput, todayOffset: number): AdjustmentReason[] {
  const done = new Set(input.completed);
  const reasons: AdjustmentReason[] = [];

  const missed = allSessions(input.plan).filter(
    (s) =>
      s.dayOffset >= Math.max(0, todayOffset - ADJUSTMENT_WINDOW_DAYS) &&
      s.dayOffset < todayOffset &&
      !done.has(s.key),
  ).length;
  if (missed >= MISSED_THRESHOLD) reasons.push({ kind: 'missed', count: missed });

  const since = new Date(input.today);
  since.setDate(since.getDate() - ADJUSTMENT_WINDOW_DAYS);
  const recent = input.feedback.filter((f) => {
    const at = new Date(f.createdAt);
    return at.getTime() >= since.getTime() && at.getTime() <= input.today.getTime();
  });
  const askedLighter = recent.some((f) => f.nextPreference === 'lighter');
  const tooHard = recent.filter(
    (f) => f.issues.includes('breath') || f.issues.includes('pace_hard'),
  ).length;
  if (askedLighter || tooHard >= 2) reasons.push({ kind: 'fatigue' });

  const pains = input.pains.filter(
    (p) => isRunningRegion(p.region) && painLevel(p.intensity) !== 'mild',
  );
  const painAfterRun = recent.some((f) => f.issues.includes('pain'));
  if (pains.length > 0 || painAfterRun) reasons.push({ kind: 'pain', pains });

  return reasons;
}

function shape(session: PlanSession): SessionShape {
  return { dayOffset: session.dayOffset, type: session.type, durationMin: session.durationMin };
}

function sameShape(a: SessionShape, b: SessionShape): boolean {
  return a.dayOffset === b.dayOffset && a.type === b.type && a.durationMin === b.durationMin;
}

/** The suggestion for the next 7 days, or null when nothing calls for one. */
export function suggestPlanAdjustment(input: AdjustmentInput): PlanAdjustment | null {
  const todayOffset = dayOffset(input.startDate, input.today);
  const reasons = reasonsFor(input, todayOffset);
  if (reasons.length === 0) return null;

  const has = (kind: AdjustmentReason['kind']) => reasons.some((r) => r.kind === kind);
  const missed = reasons.find((r) => r.kind === 'missed');
  const needsRest =
    has('fatigue') || has('pain') || (missed?.kind === 'missed' && missed.count >= 3);
  const pushLong = has('fatigue') || has('pain');

  const done = new Set(input.completed);
  const sessions = allSessions(input.plan);
  const busyDays = new Set(sessions.map((s) => s.dayOffset));
  const lastDay = lastPlanDay(input.plan);
  const windowEnd = todayOffset + ADJUSTMENT_WINDOW_DAYS - 1;

  const changes: SessionChange[] = [];
  for (const session of sessions) {
    if (session.dayOffset < Math.max(0, todayOffset) || session.dayOffset > windowEnd) continue;
    if (done.has(session.key) || session.edited || session.adjusted || session.workout) continue;

    const before = shape(session);
    const after: SessionShape = { ...before };
    if (needsRest && QUALITY_TYPES.includes(session.type)) {
      after.type = 'easy';
    } else {
      after.durationMin = shorterDuration(session.durationMin);
    }
    if (pushLong && session.type === 'long') {
      const next = session.dayOffset + 1;
      if (next <= lastDay && !busyDays.has(next)) {
        after.dayOffset = next;
        busyDays.add(next);
      }
    }
    if (!sameShape(before, after)) changes.push({ key: session.key, before, after });
  }

  return changes.length > 0 ? { reasons, changes } : null;
}

/**
 * The plan with the accepted changes. A session the runner changed since the suggestion
 * was made (or that no longer exists) is left as it is. Changed sessions are marked
 * `adjusted`, never `edited`, so they are still generated on the day.
 */
export function applyPlanAdjustment(plan: TrainingPlan, adjustment: PlanAdjustment): TrainingPlan {
  const byKey = new Map(adjustment.changes.map((c) => [c.key, c]));
  const moved: PlanSession[] = [];
  const weeks = plan.weeks.map((week) => {
    const sessions: PlanSession[] = [];
    for (const session of week.sessions) {
      const change = byKey.get(session.key);
      if (!change || session.edited || !sameShape(shape(session), change.before)) {
        sessions.push(session);
        continue;
      }
      const next: PlanSession = { ...session, ...change.after, adjusted: true };
      if (planWeekAt(next.dayOffset) === week.week) sessions.push(next);
      else moved.push(next);
    }
    return { ...week, sessions };
  });
  for (const session of moved) {
    const week = weeks.find((w) => w.week === planWeekAt(session.dayOffset));
    week?.sessions.push(session);
  }
  return {
    ...plan,
    weeks: weeks.map((w) => ({
      ...w,
      sessions: [...w.sessions].sort((a, b) => a.dayOffset - b.dayOffset),
    })),
  };
}
