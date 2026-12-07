/**
 * A generated workout as the sequence of steps the runner follows on the record screen
 * ("Aquecimento", "Tiro 1 de 6", "Recuperação"…), and where the runner is in it. Steps end
 * by time or by distance; the cursor remembers where the current step started, so a
 * distance step that follows a time step is measured from the right point.
 */
import type { RunWorkoutType, WorkoutItem, WorkoutPlan } from '../training/workout-generator';

export type StepKind = 'warmup' | 'work' | 'recovery' | 'steady' | 'cooldown';

export type StepGoal = { type: 'time'; seconds: number } | { type: 'distance'; meters: number };

export type RunStep = {
  kind: StepKind;
  /** "Aquecimento", "Tiro", "Recuperação", "Início leve"… */
  name: string;
  /** Position in a set of repeats ("Tiro 2 de 6"). */
  rep?: { index: number; count: number };
  /** How to run a recovery: "trotando", "caminhando". */
  how?: string;
  /** Pace or effort target, as written in the workout ("4:30 /km", "Esforço 7/10"). */
  target?: string;
  goal: StepGoal;
  /** Expected duration, for the proportions of the progress bar. */
  estimateS: number;
};

const REPEAT_NAME: Partial<Record<RunWorkoutType, string>> = {
  hills: 'Subida',
  tempo: 'Repetição',
};

function capitalize(text: string): string {
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text;
}

function toSeconds(value: string, unit: string): number {
  const n = Number(value.replace(',', '.'));
  return unit === 'min' ? n * 60 : n;
}

/** "400 m" → 400, "1 km" → 1000, "1,5 km" → 1500; null when it isn't a distance. */
function parseDistance(reps: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(m|km)$/.exec(reps.trim());
  if (!match) return null;
  const n = Number(match[1]!.replace(',', '.'));
  return Math.round(match[2] === 'km' ? n * 1000 : n);
}

/** "60 s" → 60, "2 min" → 120; null otherwise. */
function parseTime(reps: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*(s|min)$/.exec(reps.trim());
  return match ? toSeconds(match[1]!, match[2]!) : null;
}

/** "2 min forte + 1 min leve" → work/easy parts. */
function parseCycle(
  reps: string,
): { workS: number; workLabel: string; easyS: number; easyLabel: string } | null {
  const match =
    /^(\d+(?:[.,]\d+)?)\s*(s|min)\s+(.+?)\s*\+\s*(\d+(?:[.,]\d+)?)\s*(s|min)\s+(.+)$/.exec(
      reps.trim(),
    );
  if (!match) return null;
  return {
    workS: toSeconds(match[1]!, match[2]!),
    workLabel: match[3]!,
    easyS: toSeconds(match[4]!, match[5]!),
    easyLabel: match[6]!,
  };
}

/** "Recupere 90 s trotando" / "Desça caminhando" → how to recover. */
function recoveryHow(detail: string): string {
  return /caminhando/.exec(detail)?.[0] ?? /trotando/.exec(detail)?.[0] ?? 'leve';
}

function repeatSteps(
  item: WorkoutItem,
  sets: number,
  blockS: number,
  sessionType: RunWorkoutType | undefined,
): RunStep[] | null {
  const reps = item.reps ?? '';
  const steps: RunStep[] = [];
  const cycle = parseCycle(reps);
  if (cycle) {
    for (let i = 1; i <= sets; i += 1) {
      steps.push({
        kind: 'work',
        name: capitalize(cycle.workLabel),
        rep: { index: i, count: sets },
        target: item.target,
        goal: { type: 'time', seconds: cycle.workS },
        estimateS: cycle.workS,
      });
      steps.push({
        kind: 'recovery',
        name: capitalize(cycle.easyLabel),
        goal: { type: 'time', seconds: cycle.easyS },
        estimateS: cycle.easyS,
      });
    }
    return steps;
  }

  const distanceM = parseDistance(reps);
  const timeS = distanceM === null ? parseTime(reps) : null;
  if (distanceM === null && timeS === null) return null;
  const restS = item.restS ?? 0;
  const repEstimate = timeS ?? Math.max(30, blockS / sets - restS);
  const name = REPEAT_NAME[sessionType ?? 'intervals'] ?? 'Tiro';
  for (let i = 1; i <= sets; i += 1) {
    steps.push({
      kind: 'work',
      name,
      rep: { index: i, count: sets },
      target: item.target,
      goal:
        distanceM !== null
          ? { type: 'distance', meters: distanceM }
          : { type: 'time', seconds: timeS! },
      estimateS: repEstimate,
    });
    if (restS > 0 && i < sets) {
      steps.push({
        kind: 'recovery',
        name: sessionType === 'hills' ? 'Descida' : 'Recuperação',
        how: recoveryHow(item.detail),
        goal: { type: 'time', seconds: restS },
        estimateS: restS,
      });
    }
  }
  return steps;
}

/** The workout as steps to follow while running. Empty for a rest day. */
export function expandWorkout(plan: WorkoutPlan): RunStep[] {
  if (plan.sessionType === 'rest') return [];
  const sessionType = plan.sessionType;
  const steps: RunStep[] = [];

  for (const block of plan.blocks) {
    const blockS = block.minutes * 60;
    if (block.phase === 'warmup' || block.phase === 'cooldown') {
      steps.push({
        kind: block.phase,
        name: block.title,
        target: block.items[0]?.target,
        goal: { type: 'time', seconds: blockS },
        estimateS: blockS,
      });
      continue;
    }

    const main: RunStep[] = [];
    for (const item of block.items) {
      const repeated =
        item.sets && item.sets > 1 && item.reps
          ? repeatSteps(item, item.sets, blockS, sessionType)
          : null;
      if (repeated) main.push(...repeated);
      else if (item.durationMin) {
        main.push({
          kind: 'steady',
          name: item.name,
          target: item.target,
          goal: { type: 'time', seconds: item.durationMin * 60 },
          estimateS: item.durationMin * 60,
        });
      }
    }
    if (main.length === 0 && blockS > 0) {
      main.push({
        kind: 'steady',
        name: block.title,
        goal: { type: 'time', seconds: blockS },
        estimateS: blockS,
      });
    }
    steps.push(...main);
  }
  return steps.filter((step) =>
    step.goal.type === 'time' ? step.goal.seconds > 0 : step.goal.meters > 0,
  );
}

/** Older saved workouts only kept "title + minutes" per block. */
export function stepsFromBlocks(blocks: readonly { title: string; minutes: number }[]): RunStep[] {
  return blocks
    .filter((block) => block.minutes > 0)
    .map((block) => ({
      kind: 'steady' as const,
      name: block.title,
      goal: { type: 'time' as const, seconds: block.minutes * 60 },
      estimateS: block.minutes * 60,
    }));
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export type RunPosition = { activeTimeS: number; distanceM: number };

/** Where the current step started; `index === steps.length` once the workout is over. */
export type StepCursor = { index: number; startTimeS: number; startDistanceM: number };

export const START_CURSOR: StepCursor = { index: 0, startTimeS: 0, startDistanceM: 0 };

function stepDone(step: RunStep, cursor: StepCursor, at: RunPosition): boolean {
  return step.goal.type === 'time'
    ? at.activeTimeS - cursor.startTimeS >= step.goal.seconds
    : at.distanceM - cursor.startDistanceM >= step.goal.meters;
}

/** Moves the cursor past every step that is complete at `at` (several after a GPS gap). */
export function advanceCursor(
  steps: readonly RunStep[],
  cursor: StepCursor,
  at: RunPosition,
): StepCursor {
  let next = cursor;
  while (next.index < steps.length && stepDone(steps[next.index]!, next, at)) {
    const step = steps[next.index]!;
    // The next step starts where this one ended, not at the current reading.
    next =
      step.goal.type === 'time'
        ? {
            index: next.index + 1,
            startTimeS: next.startTimeS + step.goal.seconds,
            startDistanceM: at.distanceM,
          }
        : {
            index: next.index + 1,
            startTimeS: at.activeTimeS,
            startDistanceM: next.startDistanceM + step.goal.meters,
          };
  }
  return next;
}

/**
 * Best guess of the position in the workout for a run that was resumed (app reopened
 * mid-run): replays the steps along time, assuming the run's average pace.
 */
export function estimateCursor(steps: readonly RunStep[], at: RunPosition): StepCursor {
  const paceSPerM = at.distanceM > 0 ? at.activeTimeS / at.distanceM : null;
  let cursor = START_CURSOR;
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]!;
    const lengthS =
      step.goal.type === 'time'
        ? step.goal.seconds
        : paceSPerM
          ? step.goal.meters * paceSPerM
          : step.estimateS;
    if (cursor.startTimeS + lengthS > at.activeTimeS) return cursor;
    const endTimeS = cursor.startTimeS + lengthS;
    cursor = {
      index: i + 1,
      startTimeS: endTimeS,
      startDistanceM: paceSPerM ? endTimeS / paceSPerM : cursor.startDistanceM,
    };
  }
  return cursor;
}

export type StepProgress = {
  index: number;
  step: RunStep | null;
  next: RunStep | null;
  /** What is left of the current step. */
  remaining: StepGoal | null;
  /** 0–1 within the current step. */
  stepFraction: number;
  /** 0–1 of the whole workout, weighted by each step's expected duration. */
  overallFraction: number;
  done: boolean;
};

export function stepProgress(
  steps: readonly RunStep[],
  cursor: StepCursor,
  at: RunPosition,
): StepProgress {
  const total = steps.reduce((sum, s) => sum + s.estimateS, 0) || 1;
  const before = steps.slice(0, cursor.index).reduce((sum, s) => sum + s.estimateS, 0);
  const step = steps[cursor.index] ?? null;
  if (!step) {
    return {
      index: steps.length,
      step: null,
      next: null,
      remaining: null,
      stepFraction: 1,
      overallFraction: 1,
      done: true,
    };
  }
  const goal = step.goal;
  const elapsed =
    goal.type === 'time'
      ? Math.max(0, at.activeTimeS - cursor.startTimeS)
      : Math.max(0, at.distanceM - cursor.startDistanceM);
  const length = goal.type === 'time' ? goal.seconds : goal.meters;
  const stepFraction = Math.min(1, elapsed / length);
  return {
    index: cursor.index,
    step,
    next: steps[cursor.index + 1] ?? null,
    remaining:
      goal.type === 'time'
        ? { type: 'time', seconds: Math.max(0, goal.seconds - elapsed) }
        : { type: 'distance', meters: Math.max(0, goal.meters - elapsed) },
    stepFraction,
    overallFraction: Math.min(1, (before + stepFraction * step.estimateS) / total),
    done: false,
  };
}
