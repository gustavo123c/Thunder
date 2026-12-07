/**
 * Multi-week plan towards the profile goal, by rules (no AI). The plan only says
 * which session to run on which day and for how long; the actual workout is built on
 * the day by workout-generator.ts, so it adapts to that day's pains and recent pace.
 *
 * Rules: volume grows ~10% a week, every 4th week is lighter (-25%), race goals
 * (5 km / 10 km / half marathon) taper in the last week (-30%), half-marathon long runs are
 * 1.5x longer; beginners only do fartlek as quality
 * in the first two weeks; the long run is the last session of the week.
 */
import type { RunnerGoal } from '../types/profile';
import type { Workout } from './workout-model';
import {
  type RunWorkoutType,
  type TrainingLevel,
  WORKOUT_DURATIONS,
  type WorkoutDuration,
} from './workout-generator';

export const PLAN_WEEKS = [6, 8, 12, 16] as const;
export type PlanWeeks = (typeof PLAN_WEEKS)[number];

export const PLAN_SESSIONS_PER_WEEK = [2, 3, 4, 5] as const;
export type PlanSessionsPerWeek = (typeof PLAN_SESSIONS_PER_WEEK)[number];

export type PlanWeekKind = 'build' | 'recovery' | 'taper';

export type PlanSession = {
  /** Stable key used to mark the session as done, e.g. "3-2" (week 3, 2nd session). */
  key: string;
  /** Days since the plan start (0 = start date). */
  dayOffset: number;
  type: RunWorkoutType;
  durationMin: WorkoutDuration;
  /**
   * Fixed steps set by the runner. Without it the workout is generated on the day (and
   * follows that day's pains); with it, it is run as written.
   */
  workout?: Workout;
  /** Changed by the runner (steps, day, or added by hand): shown as "Editado". */
  edited?: boolean;
  /**
   * Lightened by an adjustment the runner accepted (plan-adjustment.ts): shown as "Ajustado".
   * Still generated on the day; later suggestions leave it alone.
   */
  adjusted?: boolean;
};

export type PlanWeek = { week: number; kind: PlanWeekKind; sessions: PlanSession[] };

export type TrainingPlan = {
  /** Plans saved before names existed have none; the goal's title is shown instead. */
  name?: string;
  goal: RunnerGoal;
  level: TrainingLevel;
  weeks: PlanWeek[];
};

export type PlanRequest = {
  goal: RunnerGoal;
  level: TrainingLevel;
  weeks: PlanWeeks;
  sessionsPerWeek: PlanSessionsPerWeek;
};

/** Weekday offsets (0 = first day of each plan week) per sessions-per-week count. */
const DAYS: Record<PlanSessionsPerWeek, readonly number[]> = {
  2: [1, 5],
  3: [1, 3, 6],
  4: [1, 2, 4, 6],
  5: [0, 1, 3, 4, 6],
};

/** Quality sessions rotated week by week, per goal. */
const QUALITY: Record<RunnerGoal, readonly RunWorkoutType[]> = {
  complete_5k: ['fartlek', 'intervals', 'progressive'],
  complete_10k: ['tempo', 'fartlek', 'intervals'],
  complete_half: ['tempo', 'progressive', 'fartlek'],
  improve_pace: ['intervals', 'tempo', 'hills'],
  increase_endurance: ['progressive', 'tempo', 'fartlek'],
  lose_weight: ['fartlek', 'progressive', 'hills'],
};

/** Base minutes in week 1 by level. */
const BASE: Record<TrainingLevel, { easy: number; quality: number; long: number }> = {
  beginner: { easy: 25, quality: 25, long: 35 },
  intermediate: { easy: 35, quality: 40, long: 55 },
  advanced: { easy: 45, quality: 50, long: 75 },
};

/** A half marathon needs longer long runs than the other goals. */
const HALF_LONG_FACTOR = 1.5;

const RACE_GOALS: readonly RunnerGoal[] = ['complete_5k', 'complete_10k', 'complete_half'];

export function weekKind(week: number, totalWeeks: number, goal: RunnerGoal): PlanWeekKind {
  if (week === totalWeeks && RACE_GOALS.includes(goal)) return 'taper';
  return week % 4 === 0 ? 'recovery' : 'build';
}

/** Volume multiplier: +10% per build week, recovery and taper drop from the running level. */
export function weekFactor(week: number, totalWeeks: number, goal: RunnerGoal): number {
  let factor = 1;
  for (let w = 1; w <= week; w += 1) {
    const kind = weekKind(w, totalWeeks, goal);
    if (w > 1 && kind === 'build') factor *= 1.1;
    if (w === week && kind === 'recovery') return factor * 0.75;
    if (w === week && kind === 'taper') return factor * 0.7;
  }
  return Math.min(factor, 1.8);
}

/** Nearest duration the workout generator accepts. */
export function snapDuration(minutes: number): WorkoutDuration {
  return WORKOUT_DURATIONS.reduce((best, d) =>
    Math.abs(d - minutes) < Math.abs(best - minutes) ? d : best,
  );
}

function sessionTypes(request: PlanRequest, week: number, kind: PlanWeekKind): RunWorkoutType[] {
  const count = request.sessionsPerWeek;
  const rotation = QUALITY[request.goal];
  const quality = (offset: number): RunWorkoutType => {
    const type = rotation[(week - 1 + offset) % rotation.length]!;
    // Beginners ease in: no intervals or hills in the first two weeks.
    if (request.level === 'beginner' && week <= 2 && type !== 'progressive') return 'fartlek';
    return type;
  };
  const light = kind !== 'build';
  const types: RunWorkoutType[] = [];
  // Last session is the long run (an easy run on 2-session or light weeks).
  const qualityCount = light ? Math.min(1, count - 1) : count >= 4 ? 2 : 1;
  for (let i = 0; i < count - 1; i += 1) {
    types.push(i < qualityCount ? quality(i) : 'easy');
  }
  types.push(count === 2 || light ? 'easy' : 'long');
  // Put quality sessions apart: easy days between them when possible.
  if (qualityCount === 2 && count >= 4) {
    const [q1, q2, ...rest] = types.slice(0, -1);
    return [q1!, ...rest.slice(0, 1), q2!, ...rest.slice(1), types[types.length - 1]!];
  }
  return types;
}

export function generateTrainingPlan(request: PlanRequest): TrainingPlan {
  const base = BASE[request.level];
  const days = DAYS[request.sessionsPerWeek];
  const weeks: PlanWeek[] = [];

  for (let week = 1; week <= request.weeks; week += 1) {
    const kind = weekKind(week, request.weeks, request.goal);
    const factor = weekFactor(week, request.weeks, request.goal);
    const sessions = sessionTypes(request, week, kind).map((type, index): PlanSession => {
      const long = base.long * (request.goal === 'complete_half' ? HALF_LONG_FACTOR : 1);
      const minutes = type === 'long' ? long : type === 'easy' ? base.easy : base.quality;
      return {
        key: `${week}-${index + 1}`,
        dayOffset: (week - 1) * 7 + days[index]!,
        type,
        durationMin: snapDuration(minutes * factor),
      };
    });
    weeks.push({ week, kind, sessions });
  }

  return { goal: request.goal, level: request.level, weeks };
}

/** Plan week (1-based) for a given day offset; 0 before the start, > weeks after the end. */
export function planWeekAt(dayOffset: number): number {
  return dayOffset < 0 ? 0 : Math.floor(dayOffset / 7) + 1;
}

/**
 * The session to run today: today's, or the next one not done yet in the current week
 * (a missed day doesn't push the whole plan). Null when the week is complete or the plan
 * is over.
 */
export function sessionForToday(
  plan: TrainingPlan,
  todayOffset: number,
  done: ReadonlySet<string>,
): PlanSession | null {
  const week = plan.weeks.find((w) => w.week === planWeekAt(todayOffset));
  if (!week) return null;
  const pending = week.sessions.filter((s) => !done.has(s.key));
  return (
    pending.find((s) => s.dayOffset === todayOffset) ??
    pending.find((s) => s.dayOffset > todayOffset) ??
    pending[pending.length - 1] ??
    null
  );
}

/** Local calendar date as "YYYY-MM-DD". */
export function localIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** Whole local days from the plan start to `today` (DST-safe). */
export function dayOffset(startIso: string, today: Date): number {
  const start = fromIso(startIso);
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(today) - utc(start)) / 86_400_000);
}

/** Calendar date of a plan session. */
export function sessionDate(startIso: string, offset: number): Date {
  const date = fromIso(startIso);
  date.setDate(date.getDate() + offset);
  return date;
}
