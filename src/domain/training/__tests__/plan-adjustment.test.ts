import {
  type AdjustmentInput,
  applyPlanAdjustment,
  shorterDuration,
  suggestPlanAdjustment,
} from '../plan-adjustment';
import { findSession, isPlanChanged, updateSession } from '../plan-edits';
import { generateTrainingPlan, type TrainingPlan } from '../training-plan';

// 4 sessions a week → days 1, 2, 4 and 6: quality, easy, quality, long run.
const plan: TrainingPlan = generateTrainingPlan({
  goal: 'complete_10k',
  level: 'intermediate',
  weeks: 8,
  sessionsPerWeek: 4,
});
const START = '2026-12-07';
// Day 7 = first day of week 2 (sessions on days 8, 9, 11 and 13).
const TODAY = new Date(2026, 11, 14, 9, 0);
const daysAgo = (n: number) => new Date(TODAY.getTime() - n * 86_400_000).toISOString();

const input = (patch: Partial<AdjustmentInput> = {}): AdjustmentInput => ({
  plan,
  startDate: START,
  completed: ['1-1', '1-2', '1-3', '1-4'],
  today: TODAY,
  feedback: [],
  pains: [],
  ...patch,
});
const week2 = () => plan.weeks[1]!.sessions;

describe('suggestPlanAdjustment', () => {
  it('suggests nothing when training goes as planned', () => {
    expect(suggestPlanAdjustment(input())).toBeNull();
  });

  it('shortens the next 7 days after two missed sessions', () => {
    const result = suggestPlanAdjustment(input({ completed: ['1-1', '1-2'] }));
    expect(result?.reasons).toEqual([{ kind: 'missed', count: 2 }]);
    expect(result?.changes.map((c) => c.key)).toEqual(week2().map((s) => s.key));
    for (const change of result!.changes) {
      expect(change.after.type).toBe(change.before.type);
      expect(change.after.durationMin).toBe(shorterDuration(change.before.durationMin));
      expect(change.after.dayOffset).toBe(change.before.dayOffset);
    }
  });

  it('swaps quality sessions for easy runs and pushes the long run when tired', () => {
    const result = suggestPlanAdjustment(
      input({
        feedback: [{ createdAt: daysAgo(2), issues: ['breath'], nextPreference: 'lighter' }],
      }),
    );
    expect(result?.reasons).toEqual([{ kind: 'fatigue' }]);
    const byKey = new Map(result!.changes.map((c) => [c.key, c]));
    const [q1, easy, q2, long] = week2();
    expect(byKey.get(q1!.key)?.after).toEqual({ ...byKey.get(q1!.key)!.before, type: 'easy' });
    expect(byKey.get(q2!.key)?.after.type).toBe('easy');
    expect(byKey.get(easy!.key)?.after.durationMin).toBe(shorterDuration(easy!.durationMin));
    expect(long!.type).toBe('long');
    expect(byKey.get(long!.key)?.after).toMatchObject({
      dayOffset: long!.dayOffset + 1,
      durationMin: shorterDuration(long!.durationMin),
    });
  });

  it('counts two hard runs as fatigue, but not one, and ignores old feedback', () => {
    const hard = { issues: ['pace_hard' as const] };
    expect(
      suggestPlanAdjustment(input({ feedback: [{ ...hard, createdAt: daysAgo(1) }] })),
    ).toBeNull();
    expect(
      suggestPlanAdjustment(
        input({
          feedback: [
            { ...hard, createdAt: daysAgo(1) },
            { ...hard, createdAt: daysAgo(10) },
          ],
        }),
      ),
    ).toBeNull();
    const two = suggestPlanAdjustment(
      input({
        feedback: [
          { ...hard, createdAt: daysAgo(1) },
          { issues: ['breath'], createdAt: daysAgo(3) },
        ],
      }),
    );
    expect(two?.reasons).toEqual([{ kind: 'fatigue' }]);
  });

  it('reacts to a moderate pain in a running region, not to a mild or upper-body one', () => {
    const knee = { region: 'knee' as const, side: 'left' as const, intensity: 6 };
    const result = suggestPlanAdjustment(input({ pains: [knee] }));
    expect(result?.reasons).toEqual([{ kind: 'pain', pains: [knee] }]);
    expect(result?.changes.some((c) => c.after.type === 'easy' && c.before.type !== 'easy')).toBe(
      true,
    );

    expect(suggestPlanAdjustment(input({ pains: [{ ...knee, intensity: 2 }] }))).toBeNull();
    expect(
      suggestPlanAdjustment(input({ pains: [{ region: 'neck', side: 'center', intensity: 8 }] })),
    ).toBeNull();
  });

  it('reacts to a run that ended with pain', () => {
    const result = suggestPlanAdjustment(
      input({ feedback: [{ createdAt: daysAgo(1), issues: ['pain'] }] }),
    );
    expect(result?.reasons).toEqual([{ kind: 'pain', pains: [] }]);
  });

  it('never touches sessions the runner edited or that were adjusted before', () => {
    const [q1] = week2();
    const edited = updateSession(plan, q1!.key, { durationMin: 60 });
    const result = suggestPlanAdjustment(input({ plan: edited, completed: ['1-1', '1-2'] }));
    expect(result?.changes.some((c) => c.key === q1!.key)).toBe(false);

    const allAdjusted: TrainingPlan = {
      ...plan,
      weeks: plan.weeks.map((w) => ({
        ...w,
        sessions: w.sessions.map((s) => ({ ...s, adjusted: true })),
      })),
    };
    expect(
      suggestPlanAdjustment(input({ plan: allAdjusted, completed: ['1-1', '1-2'] })),
    ).toBeNull();
  });

  it('skips sessions already done this week', () => {
    const [q1] = week2();
    const result = suggestPlanAdjustment(input({ completed: ['1-1', '1-2', q1!.key] }));
    // 1-3 and 1-4 missed, q1 done: only the remaining three change.
    expect(result?.changes.map((c) => c.key)).toEqual(
      week2()
        .slice(1)
        .map((s) => s.key),
    );
  });

  it('does not count days before the plan started as missed', () => {
    const early = new Date(2026, 11, 8, 9, 0); // day 1
    expect(suggestPlanAdjustment(input({ today: early, completed: [] }))).toBeNull();
  });
});

describe('applyPlanAdjustment', () => {
  const tired = input({
    feedback: [{ createdAt: daysAgo(1), issues: [], nextPreference: 'lighter' }],
  });

  it('applies the changes as adjusted (not edited) sessions, moving the long run', () => {
    const adjustment = suggestPlanAdjustment(tired)!;
    const next = applyPlanAdjustment(plan, adjustment);
    for (const change of adjustment.changes) {
      const session = findSession(next, change.key)!;
      expect(session).toMatchObject({ ...change.after, adjusted: true });
      expect(session.edited).toBeUndefined();
    }
    const long = week2()[3]!;
    // Day 14 belongs to week 3: the long run moved there, in day order.
    expect(next.weeks[1]!.sessions.some((s) => s.key === long.key)).toBe(false);
    expect(next.weeks[2]!.sessions[0]!.key).toBe(long.key);
    expect(plan.weeks[1]!.sessions).toHaveLength(4); // input not mutated
  });

  it('keeps "restore original" meaningful', () => {
    const next = applyPlanAdjustment(plan, suggestPlanAdjustment(tired)!);
    expect(isPlanChanged(next, plan)).toBe(true);
    expect(isPlanChanged(plan, plan)).toBe(false);
  });

  it('leaves a session alone when the runner changed it after the suggestion', () => {
    const adjustment = suggestPlanAdjustment(tired)!;
    const [q1] = week2();
    const edited = updateSession(plan, q1!.key, { durationMin: 90 });
    const next = applyPlanAdjustment(edited, adjustment);
    expect(findSession(next, q1!.key)).toMatchObject({ durationMin: 90, edited: true });
    expect(findSession(next, q1!.key)!.adjusted).toBeUndefined();
  });
});

describe('shorterDuration', () => {
  it('steps down the generator scale and stops at 20 min', () => {
    expect(shorterDuration(60)).toBe(45);
    expect(shorterDuration(30)).toBe(20);
    expect(shorterDuration(20)).toBe(20);
  });
});
