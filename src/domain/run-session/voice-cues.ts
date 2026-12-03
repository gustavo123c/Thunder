/**
 * When to speak during a run: one cue per finished kilometer and, for a started
 * workout, one cue when each step (warm-up, main set, cool-down) begins and one when
 * the planned time is over. Pure: the caller keeps the state and speaks the cues.
 */

export type CueStep = { title: string; minutes: number };

export type Cue =
  | { kind: 'lap'; km: number; lapPaceSPerKm: number; activeTimeS: number }
  | { kind: 'step'; index: number; title: string; minutes: number; last: boolean }
  | { kind: 'workout_done' };

export type CueState = { lapsSpoken: number; stepSpoken: number; doneSpoken: boolean };

export type CueInput = { activeTimeS: number; lapPacesSPerKm: readonly number[] };

/** A run that is already past this point when cues start was resumed: don't replay. */
const FRESH_START_S = 5;

/** Index of the step running at `activeTimeS`, or `steps.length` once all are over. */
export function stepAt(steps: readonly CueStep[], activeTimeS: number): number {
  let end = 0;
  for (let i = 0; i < steps.length; i += 1) {
    end += steps[i]!.minutes * 60;
    if (activeTimeS < end) return i;
  }
  return steps.length;
}

/** Starting state: from scratch for a new run, caught up (silent) for a resumed one. */
export function initialCueState(input: CueInput, steps: readonly CueStep[]): CueState {
  if (input.activeTimeS < FRESH_START_S)
    return { lapsSpoken: 0, stepSpoken: -1, doneSpoken: false };
  const step = stepAt(steps, input.activeTimeS);
  return {
    lapsSpoken: input.lapPacesSPerKm.length,
    stepSpoken: Math.min(step, steps.length - 1),
    doneSpoken: steps.length > 0 && step >= steps.length,
  };
}

export function nextCues(
  state: CueState,
  input: CueInput,
  steps: readonly CueStep[],
): { cues: Cue[]; state: CueState } {
  const cues: Cue[] = [];
  const next = { ...state };

  if (input.lapPacesSPerKm.length > state.lapsSpoken) {
    // Only the latest lap: a GPS catch-up of several km shouldn't queue several cues.
    const km = input.lapPacesSPerKm.length;
    cues.push({
      kind: 'lap',
      km,
      lapPaceSPerKm: input.lapPacesSPerKm[km - 1]!,
      activeTimeS: input.activeTimeS,
    });
    next.lapsSpoken = km;
  }

  if (steps.length > 0) {
    const step = stepAt(steps, input.activeTimeS);
    if (step < steps.length && step > state.stepSpoken) {
      cues.push({
        kind: 'step',
        index: step,
        title: steps[step]!.title,
        minutes: steps[step]!.minutes,
        last: step === steps.length - 1,
      });
      next.stepSpoken = step;
    } else if (step >= steps.length && !state.doneSpoken) {
      cues.push({ kind: 'workout_done' });
      next.doneSpoken = true;
      next.stepSpoken = steps.length - 1;
    }
  }

  return { cues, state: next };
}
