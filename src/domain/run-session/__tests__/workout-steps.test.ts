import {
  generateWorkout,
  type WorkoutPlan,
  type WorkoutRequest,
} from '../../training/workout-generator';
import {
  advanceCursor,
  estimateCursor,
  expandWorkout,
  type RunStep,
  START_CURSOR,
  stepProgress,
  stepsFromBlocks,
} from '../workout-steps';

const base: WorkoutRequest = {
  type: 'intervals',
  level: 'intermediate',
  durationMin: 30,
  pains: [],
  recentPaceSPerKm: 330,
};

describe('expandWorkout', () => {
  it('turns repeats into numbered reps with recoveries between them', () => {
    const plan = generateWorkout(base); // 400 m repeats for 30 min
    const steps = expandWorkout(plan);
    const work = steps.filter((s) => s.kind === 'work');
    const count = work.length;

    expect(steps[0]).toMatchObject({ kind: 'warmup', name: 'Aquecimento' });
    expect(steps.at(-1)).toMatchObject({ kind: 'cooldown', name: 'Desaquecimento' });
    expect(work[0]).toMatchObject({
      name: 'Tiro',
      rep: { index: 1, count },
      goal: { type: 'distance', meters: 400 },
    });
    expect(steps[2]).toMatchObject({
      kind: 'recovery',
      name: 'Recuperação',
      how: 'trotando',
      goal: { type: 'time', seconds: 90 },
    });
    // No recovery after the last rep.
    expect(steps.filter((s) => s.kind === 'recovery')).toHaveLength(count - 1);
  });

  it('splits fartlek cycles into strong and easy parts', () => {
    const steps = expandWorkout(generateWorkout({ ...base, type: 'fartlek', level: 'beginner' }));
    expect(steps[1]).toMatchObject({
      kind: 'work',
      name: 'Forte',
      rep: { index: 1 },
      goal: { type: 'time', seconds: 60 },
    });
    expect(steps[2]).toMatchObject({
      kind: 'recovery',
      name: 'Leve',
      goal: { type: 'time', seconds: 120 },
    });
  });

  it('times hill repeats and calls the recovery a descent', () => {
    const steps = expandWorkout(generateWorkout({ ...base, type: 'hills' }));
    expect(steps[1]).toMatchObject({ name: 'Subida', goal: { type: 'time', seconds: 60 } });
    expect(steps[2]).toMatchObject({ name: 'Descida', goal: { type: 'time', seconds: 120 } });
  });

  it('keeps continuous runs as timed steps', () => {
    const steps = expandWorkout(generateWorkout({ ...base, type: 'progressive' }));
    expect(steps.map((s) => s.name)).toEqual([
      'Aquecimento',
      'Início leve',
      'Meio moderado',
      'Final forte e controlado',
      'Desaquecimento',
    ]);
  });

  it('has no steps on a rest day', () => {
    expect(expandWorkout({ sessionType: 'rest', blocks: [] } as unknown as WorkoutPlan)).toEqual(
      [],
    );
  });

  it('falls back to block minutes for workouts saved before steps existed', () => {
    expect(stepsFromBlocks([{ title: 'Aquecimento', minutes: 10 }])).toEqual([
      {
        kind: 'steady',
        name: 'Aquecimento',
        goal: { type: 'time', seconds: 600 },
        estimateS: 600,
      },
    ]);
  });
});

const steps: RunStep[] = [
  { kind: 'warmup', name: 'Aquecimento', goal: { type: 'time', seconds: 600 }, estimateS: 600 },
  {
    kind: 'work',
    name: 'Tiro',
    rep: { index: 1, count: 2 },
    goal: { type: 'distance', meters: 400 },
    estimateS: 100,
  },
  { kind: 'recovery', name: 'Recuperação', goal: { type: 'time', seconds: 90 }, estimateS: 90 },
  {
    kind: 'work',
    name: 'Tiro',
    rep: { index: 2, count: 2 },
    goal: { type: 'distance', meters: 400 },
    estimateS: 100,
  },
];

describe('progress through the steps', () => {
  it('measures a distance step from where the previous time step ended', () => {
    // Warm-up ends at 600 s, when the runner had covered 1500 m.
    let cursor = advanceCursor(steps, START_CURSOR, { activeTimeS: 600, distanceM: 1500 });
    expect(cursor).toEqual({ index: 1, startTimeS: 600, startDistanceM: 1500 });

    const at = { activeTimeS: 650, distanceM: 1700 };
    cursor = advanceCursor(steps, cursor, at);
    const progress = stepProgress(steps, cursor, at);
    expect(progress.step?.rep).toEqual({ index: 1, count: 2 });
    expect(progress.remaining).toEqual({ type: 'distance', meters: 200 });
    expect(progress.next?.name).toBe('Recuperação');
    expect(progress.stepFraction).toBe(0.5);
    expect(progress.overallFraction).toBeCloseTo((600 + 50) / 890);
  });

  it('after a GPS gap, starts the next step from the current reading', () => {
    const cursor = advanceCursor(steps, START_CURSOR, { activeTimeS: 2000, distanceM: 5000 });
    // The warm-up is over; the first rep is measured from here, not credited by the gap.
    expect(cursor).toEqual({ index: 1, startTimeS: 600, startDistanceM: 5000 });
  });

  it('skips consecutive timed steps at once and ends the workout', () => {
    const timed = stepsFromBlocks([
      { title: 'A', minutes: 1 },
      { title: 'B', minutes: 1 },
    ]);
    const at = { activeTimeS: 200, distanceM: 600 };
    const cursor = advanceCursor(timed, START_CURSOR, at);
    expect(cursor.index).toBe(2);
    expect(stepProgress(timed, cursor, at)).toMatchObject({
      done: true,
      step: null,
      overallFraction: 1,
    });
  });

  it('estimates the position of a resumed run from its average pace', () => {
    // 5 min/km: 700 s ↔ 2333 m. Warm-up (600 s) done, first rep (400 m = 120 s) under way.
    const cursor = estimateCursor(steps, { activeTimeS: 700, distanceM: 2333 });
    expect(cursor.index).toBe(1);
    expect(cursor.startTimeS).toBe(600);
  });
});
