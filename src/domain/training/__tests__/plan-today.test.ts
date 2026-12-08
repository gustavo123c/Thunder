import { planToday } from '../plan-today';
import type { TrainingPlan } from '../training-plan';

const plan: TrainingPlan = {
  goal: 'complete_10k',
  level: 'intermediate',
  weeks: [
    {
      week: 1,
      kind: 'build',
      sessions: [
        { key: '1-1', dayOffset: 0, type: 'easy', durationMin: 30 },
        { key: '1-2', dayOffset: 2, type: 'fartlek', durationMin: 30 },
        { key: '1-3', dayOffset: 6, type: 'long', durationMin: 60 },
      ],
    },
    {
      week: 2,
      kind: 'build',
      sessions: [{ key: '2-1', dayOffset: 8, type: 'tempo', durationMin: 45 }],
    },
  ],
};

const none = new Set<string>();

describe('planToday', () => {
  it("highlights today's session while it is not done", () => {
    expect(planToday(plan, 2, none)).toEqual({
      kind: 'today',
      session: expect.objectContaining({ key: '1-2' }),
    });
  });

  it("shows the next session once today's is done", () => {
    expect(planToday(plan, 2, new Set(['1-2']))).toEqual({
      kind: 'next',
      session: expect.objectContaining({ key: '1-3' }),
    });
  });

  it('is a rest day when nothing is planned today, pointing at the next session', () => {
    expect(planToday(plan, 1, none)).toEqual({
      kind: 'rest',
      next: expect.objectContaining({ key: '1-2' }),
    });
    // Across the week boundary.
    expect(planToday(plan, 7, none)).toEqual({
      kind: 'rest',
      next: expect.objectContaining({ key: '2-1' }),
    });
  });

  it('skips sessions already done ahead of time', () => {
    expect(planToday(plan, 1, new Set(['1-2']))).toEqual({
      kind: 'rest',
      next: expect.objectContaining({ key: '1-3' }),
    });
  });

  it('is a rest day before a plan that starts in the future', () => {
    expect(planToday(plan, -3, none)).toMatchObject({ kind: 'rest', next: { key: '1-1' } });
  });

  it('is over after the last week or with nothing ahead', () => {
    expect(planToday(plan, 14, none)).toEqual({ kind: 'over' });
    expect(planToday(plan, 9, none)).toEqual({ kind: 'over' });
    expect(planToday(plan, 8, new Set(['2-1']))).toEqual({ kind: 'over' });
  });
});
