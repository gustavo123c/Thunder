import { generateWorkout } from '../workout-generator';
import {
  cloneWorkout,
  emptyWorkout,
  estimateWorkout,
  isRepeat,
  parseTarget,
  type RepeatBlock,
  toRunSteps,
  validateWorkout,
  type Workout,
  WORKOUT_TEMPLATES,
  workoutFromPlan,
  workoutFromTemplate,
  type WorkoutStep,
} from '../workout-model';

function ids() {
  let n = 0;
  return () => `id${++n}`;
}

const label = (t: { type: string; secPerKm?: number; level?: number }) =>
  t.type === 'pace' ? `pace ${t.secPerKm}` : `esforço ${t.level}`;

const step = (partial: Partial<WorkoutStep>): WorkoutStep => ({
  id: 's',
  kind: 'run',
  duration: { type: 'time', seconds: 600 },
  ...partial,
});

describe('templates', () => {
  it.each(WORKOUT_TEMPLATES)('%s is a valid workout with a known session type', (template) => {
    const workout = workoutFromTemplate(template, ids());
    expect(validateWorkout(workout)).toEqual([]);
    expect(workout.sessionType).toBe(template);
  });

  it('gives every step its own id', () => {
    const workout = workoutFromTemplate('intervals', ids());
    const all = workout.nodes.flatMap((n) =>
      isRepeat(n) ? [n.id, ...n.steps.map((s) => s.id)] : [n.id],
    );
    expect(new Set(all).size).toBe(all.length);
  });

  it('starts a blank workout as one easy 30-minute run', () => {
    const workout = emptyWorkout(ids());
    expect(validateWorkout(workout)).toEqual([]);
    expect(estimateWorkout(workout).durationS).toBe(1800);
  });
});

describe('validateWorkout', () => {
  const base = (nodes: Workout['nodes'], title = 'Treino'): Workout => ({
    id: 'w',
    title,
    sessionType: null,
    nodes,
  });

  it('rejects an empty workout and an empty title', () => {
    expect(validateWorkout(base([], '  ')).map((i) => i.code)).toEqual(['no_title', 'no_steps']);
  });

  it('rejects zero, tiny and absurd durations', () => {
    const issues = validateWorkout(
      base([
        step({ id: 'a', duration: { type: 'time', seconds: 0 } }),
        step({ id: 'b', duration: { type: 'distance', meters: 20 } }),
        step({ id: 'c', duration: { type: 'distance', meters: 120_000 } }),
        step({ id: 'd', duration: { type: 'time', seconds: Number.NaN } }),
      ]),
    );
    expect(issues).toEqual([
      { code: 'step_too_short', nodeId: 'a' },
      { code: 'step_too_short', nodeId: 'b' },
      { code: 'step_too_long', nodeId: 'c' },
      { code: 'step_too_short', nodeId: 'd' },
    ]);
  });

  it('checks repeat blocks and targets', () => {
    const repeat: RepeatBlock = { id: 'r', kind: 'repeat', count: 1, steps: [] };
    const issues = validateWorkout(
      base([
        repeat,
        step({ id: 'p', target: { type: 'pace', secPerKm: 60 } }),
        step({ id: 'e', target: { type: 'effort', level: 11 } }),
      ]),
    );
    expect(issues).toEqual([
      { code: 'repeat_count', nodeId: 'r' },
      { code: 'repeat_empty', nodeId: 'r' },
      { code: 'pace_out_of_range', nodeId: 'p' },
      { code: 'effort_out_of_range', nodeId: 'e' },
    ]);
  });

  it('rejects a workout longer than six hours in total', () => {
    const repeat: RepeatBlock = {
      id: 'r',
      kind: 'repeat',
      count: 30,
      steps: [step({ id: 'x', duration: { type: 'time', seconds: 3600 } })],
    };
    expect(validateWorkout(base([repeat])).map((i) => i.code)).toEqual(['total_too_long']);
  });
});

describe('estimateWorkout', () => {
  it('adds up time and distance, using the target pace when there is one', () => {
    const workout: Workout = {
      id: 'w',
      title: 'T',
      sessionType: null,
      nodes: [
        step({ duration: { type: 'time', seconds: 600 }, target: { type: 'pace', secPerKm: 300 } }),
        step({
          duration: { type: 'distance', meters: 1000 },
          target: { type: 'pace', secPerKm: 240 },
        }),
      ],
    };
    expect(estimateWorkout(workout)).toEqual({ durationS: 840, distanceM: 3000 });
  });

  it('counts every repeat', () => {
    const workout = workoutFromTemplate('intervals', ids());
    const total = estimateWorkout(workout, 330);
    // 10 + 10 min warm-up/cool-down, 6 × 400 m and 5 recoveries of 2 min (none after the last).
    expect(total.durationS).toBeGreaterThan(20 * 60 + 5 * 120);
    expect(total.distanceM).toBeGreaterThan(2400);
  });
});

describe('toRunSteps', () => {
  it('flattens repeats into "Tiro 1 de 6"… with no recovery after the last one', () => {
    const steps = toRunSteps(workoutFromTemplate('intervals', ids()), label);
    expect(steps.map((s) => `${s.name}${s.rep ? ` ${s.rep.index}/${s.rep.count}` : ''}`)).toEqual([
      'Aquecimento',
      'Tiro 1/6',
      'Recuperação',
      'Tiro 2/6',
      'Recuperação',
      'Tiro 3/6',
      'Recuperação',
      'Tiro 4/6',
      'Recuperação',
      'Tiro 5/6',
      'Recuperação',
      'Tiro 6/6',
      'Desaquecimento',
    ]);
    expect(steps[1]).toMatchObject({
      kind: 'work',
      goal: { type: 'distance', meters: 400 },
      target: 'esforço 8',
    });
  });

  it('numbers the first step of a block without intervals', () => {
    const workout: Workout = {
      id: 'w',
      title: 'Blocos',
      sessionType: null,
      nodes: [
        {
          id: 'r',
          kind: 'repeat',
          count: 2,
          steps: [step({ id: 'a', kind: 'run' }), step({ id: 'b', kind: 'recovery' })],
        },
      ],
    };
    const steps = toRunSteps(workout, label);
    expect(steps.map((s) => s.rep?.index ?? null)).toEqual([1, null, 2]);
  });
});

describe('workoutFromPlan', () => {
  const pace = { pains: [], recentPaceSPerKm: 330, level: 'intermediate' as const };

  it('turns a generated interval session into a repeat block', () => {
    const plan = generateWorkout({ ...pace, type: 'intervals', durationMin: 45 });
    const workout = workoutFromPlan(plan, ids())!;
    expect(workout.sessionType).toBe('intervals');
    expect(workout.nodes[0]!.kind).toBe('warmup');
    expect(workout.nodes[workout.nodes.length - 1]!.kind).toBe('cooldown');
    const block = workout.nodes.find(isRepeat)!;
    expect(block.count).toBeGreaterThanOrEqual(2);
    expect(block.steps.map((s) => s.kind)).toEqual(['interval', 'recovery']);
    expect(validateWorkout(workout)).toEqual([]);
    // Running it gives the same work reps as the generated sequence.
    const reps = (steps: { rep?: unknown }[]) => steps.filter((s) => s.rep).length;
    expect(reps(toRunSteps(workout, label))).toBe(block.count);
  });

  it('keeps fartlek cycles as one block with their own names', () => {
    const plan = generateWorkout({ ...pace, type: 'fartlek', durationMin: 45 });
    const workout = workoutFromPlan(plan, ids())!;
    const block = workout.nodes.find(isRepeat);
    expect(block?.steps.length).toBe(2);
    expect(validateWorkout(workout)).toEqual([]);
  });

  it('keeps continuous sessions as steps', () => {
    const plan = generateWorkout({ ...pace, type: 'easy', durationMin: 30 });
    const workout = workoutFromPlan(plan, ids())!;
    expect(workout.nodes.some(isRepeat)).toBe(false);
    expect(validateWorkout(workout)).toEqual([]);
  });
});

describe('parseTarget', () => {
  it('reads paces and efforts written by the generator', () => {
    expect(parseTarget('4:30 /km · ≈ 1:48 por tiro')).toEqual({ type: 'pace', secPerKm: 270 });
    expect(parseTarget(`4'30" /km · ≈ 1:48 por tiro`)).toEqual({ type: 'pace', secPerKm: 270 });
    expect(parseTarget('forte — difícil falar (8–9/10)')).toEqual({ type: 'effort', level: 8 });
    expect(parseTarget('Z2')).toBeNull();
    expect(parseTarget(undefined)).toBeNull();
  });
});

it('clones a workout with fresh ids', () => {
  const workout = workoutFromTemplate('fartlek', ids());
  const copy = cloneWorkout(workout, () => `c${Math.random()}`);
  expect(copy.id).not.toBe(workout.id);
  expect(copy.nodes[1]!.id).not.toBe(workout.nodes[1]!.id);
  expect(estimateWorkout(copy)).toEqual(estimateWorkout(workout));
});
