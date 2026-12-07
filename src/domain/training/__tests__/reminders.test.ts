import { duplicateSession } from '../plan-edits';
import {
  isValidReminderTime,
  planReminders,
  REMINDER_DAYS_AHEAD,
  REMINDER_TIMES,
} from '../reminders';
import { generateTrainingPlan, type TrainingPlan } from '../training-plan';

// 3 sessions a week → days 1, 3 and 6 of each plan week.
const plan: TrainingPlan = generateTrainingPlan({
  goal: 'complete_10k',
  level: 'beginner',
  weeks: 6,
  sessionsPerWeek: 3,
});
const START = '2026-12-07';
const SEVEN = { hour: 7, minute: 0 };
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const dates = (list: { at: Date }[]) => list.map((r) => r.at.toString());

describe('planReminders', () => {
  it('reminds on each day with a session, at the chosen time', () => {
    const list = planReminders(plan, START, [], at(2026, 12, 7, 8), SEVEN, 7);
    expect(dates(list)).toEqual([
      at(2026, 12, 8, 7).toString(),
      at(2026, 12, 10, 7).toString(),
      at(2026, 12, 13, 7).toString(),
    ]);
    expect(list.map((r) => r.sessions.map((s) => s.key))).toEqual([['1-1'], ['1-2'], ['1-3']]);
  });

  it('skips today once the time has passed and keeps it before', () => {
    const before = planReminders(plan, START, [], at(2026, 12, 8, 6, 59), SEVEN, 1);
    expect(dates(before)).toEqual([at(2026, 12, 8, 7).toString()]);
    const after = planReminders(plan, START, [], at(2026, 12, 8, 7, 0), SEVEN, 1);
    expect(after).toEqual([]);
  });

  it('skips sessions already done', () => {
    const list = planReminders(plan, START, new Set(['1-2']), at(2026, 12, 7), SEVEN, 7);
    expect(list.flatMap((r) => r.sessions.map((s) => s.key))).toEqual(['1-1', '1-3']);
  });

  it('only looks the given number of days ahead', () => {
    const list = planReminders(plan, START, [], at(2026, 12, 7), SEVEN);
    expect(list.length).toBe(6);
    const last = list[list.length - 1]!.at.getTime();
    expect(last - at(2026, 12, 7).getTime()).toBeLessThanOrEqual(REMINDER_DAYS_AHEAD * 86_400_000);
  });

  it('groups two sessions on the same day into one reminder', () => {
    // The last session of the week duplicates onto the same day.
    const doubled = duplicateSession(plan, '1-3');
    const list = planReminders(doubled, START, [], at(2026, 12, 12), SEVEN, 2);
    expect(list).toHaveLength(1);
    expect(list[0]!.sessions).toHaveLength(2);
  });

  it('returns nothing after the plan ends or for an invalid time', () => {
    expect(planReminders(plan, START, [], at(2027, 6, 1), SEVEN)).toEqual([]);
    expect(planReminders(plan, START, [], at(2026, 12, 7), { hour: 24, minute: 0 })).toEqual([]);
  });

  it('works for plans that have not started yet', () => {
    const list = planReminders(plan, '2026-12-14', [], at(2026, 12, 7), SEVEN, 9);
    expect(dates(list)).toEqual([at(2026, 12, 15, 7).toString()]);
  });
});

describe('reminder times', () => {
  it('offers every half hour from 05:00 to 22:00', () => {
    expect(REMINDER_TIMES[0]).toEqual({ hour: 5, minute: 0 });
    expect(REMINDER_TIMES[REMINDER_TIMES.length - 1]).toEqual({ hour: 22, minute: 0 });
    expect(REMINDER_TIMES.every(isValidReminderTime)).toBe(true);
  });
});
