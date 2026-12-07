import {
  addSession,
  duplicateSession,
  findSession,
  isPlanChanged,
  manualTrainingPlan,
  moveSession,
  newSessionKey,
  removeSession,
  reorderWeek,
  setSessionWorkout,
} from '../plan-edits';
import { generateTrainingPlan, type TrainingPlan } from '../training-plan';
import { workoutFromTemplate } from '../workout-model';

const plan: TrainingPlan = generateTrainingPlan({
  goal: 'complete_10k',
  level: 'beginner',
  weeks: 6,
  sessionsPerWeek: 3,
});
const week1 = () => plan.weeks[0]!.sessions;

describe('plan edits', () => {
  it('never mutates the plan it receives', () => {
    const before = JSON.stringify(plan);
    removeSession(plan, '1-1');
    moveSession(plan, '1-1', 2);
    reorderWeek(plan, 1, 0, 2);
    expect(JSON.stringify(plan)).toBe(before);
  });

  it('removes a session', () => {
    const next = removeSession(plan, '1-2');
    expect(next.weeks[0]!.sessions.map((s) => s.key)).toEqual(['1-1', '1-3']);
  });

  it('adds a session in day order with a new key, marked as edited', () => {
    const next = addSession(plan, { dayOffset: 2, type: 'recovery', durationMin: 20 });
    const sessions = next.weeks[0]!.sessions;
    expect(sessions.map((s) => s.dayOffset)).toEqual([1, 2, 3, 6]);
    expect(sessions[1]).toMatchObject({ key: 'u1', type: 'recovery', edited: true });
    expect(newSessionKey(next)).toBe('u2');
  });

  it('duplicates a session on the next day of the same week', () => {
    const next = duplicateSession(plan, '1-1');
    const copy = next.weeks[0]!.sessions.find((s) => s.key === 'u1')!;
    expect(copy).toMatchObject({ dayOffset: 2, type: week1()[0]!.type, edited: true });
    // The last day of the week stays on that day.
    const last = duplicateSession(plan, '1-3');
    expect(last.weeks[0]!.sessions.filter((s) => s.dayOffset === 6)).toHaveLength(2);
  });

  it('moves a session to another day, also into another week', () => {
    const sameWeek = moveSession(plan, '1-1', 2);
    expect(findSession(sameWeek, '1-1')).toMatchObject({ dayOffset: 2, edited: true });
    const otherWeek = moveSession(plan, '1-1', 9);
    expect(otherWeek.weeks[0]!.sessions.map((s) => s.key)).toEqual(['1-2', '1-3']);
    expect(otherWeek.weeks[1]!.sessions.map((s) => s.key)).toContain('1-1');
    // Outside the plan: nothing changes.
    expect(moveSession(plan, '1-1', 400)).toBe(plan);
  });

  it('reorders by drag and drop: sessions swap, days stay', () => {
    const next = reorderWeek(plan, 1, 0, 2);
    const sessions = next.weeks[0]!.sessions;
    expect(sessions.map((s) => s.dayOffset)).toEqual([1, 3, 6]);
    expect(sessions.map((s) => s.key)).toEqual(['1-2', '1-3', '1-1']);
    expect(sessions.every((s) => s.edited)).toBe(true);
  });

  it('sets fixed steps on a session', () => {
    const workout = workoutFromTemplate('tempo', () => 'x');
    const next = setSessionWorkout(plan, '2-1', workout);
    expect(findSession(next, '2-1')).toMatchObject({ workout, edited: true });
    expect(isPlanChanged(next, plan)).toBe(true);
    expect(isPlanChanged(plan, plan)).toBe(false);
    expect(isPlanChanged(next, null)).toBe(false);
  });
});

describe('manualTrainingPlan', () => {
  it('puts easy 30-minute runs on the chosen weekdays of each week', () => {
    // Starts on a Monday (1); runs on Tuesday, Thursday and Saturday.
    const manual = manualTrainingPlan({
      name: '  Rumo aos 10 km ',
      goal: 'complete_10k',
      level: 'beginner',
      weeks: 4,
      weekdays: [6, 2, 4, 4],
      startWeekday: 1,
    });
    expect(manual.name).toBe('Rumo aos 10 km');
    expect(manual.weeks).toHaveLength(4);
    expect(manual.weeks[0]!.sessions.map((s) => s.dayOffset)).toEqual([1, 3, 5]);
    expect(manual.weeks[1]!.sessions.map((s) => s.dayOffset)).toEqual([8, 10, 12]);
    expect(manual.weeks[0]!.sessions.every((s) => s.type === 'easy' && s.durationMin === 30)).toBe(
      true,
    );
  });

  it('wraps weekdays before the start day into the same plan week', () => {
    // Starts on a Friday (5); runs on Sunday (0) and Wednesday (3).
    const manual = manualTrainingPlan({
      name: 'P',
      goal: 'complete_5k',
      level: 'beginner',
      weeks: 1,
      weekdays: [0, 3],
      startWeekday: 5,
    });
    expect(manual.weeks[0]!.sessions.map((s) => s.dayOffset)).toEqual([2, 5]);
  });

  it('keeps the number of weeks in range', () => {
    const base = { name: 'P', goal: 'complete_5k' as const, level: 'beginner' as const };
    expect(
      manualTrainingPlan({ ...base, weeks: 0, weekdays: [1], startWeekday: 1 }).weeks,
    ).toHaveLength(1);
    expect(
      manualTrainingPlan({ ...base, weeks: 99, weekdays: [1], startWeekday: 1 }).weeks,
    ).toHaveLength(24);
  });
});
