import {
  dayOffset,
  generateTrainingPlan,
  localIsoDate,
  sessionDate,
  sessionForToday,
  snapDuration,
  weekFactor,
  weekKind,
} from '../training-plan';

describe('generateTrainingPlan', () => {
  it('lays out every week with the requested number of sessions', () => {
    const plan = generateTrainingPlan({
      goal: 'complete_10k',
      level: 'intermediate',
      weeks: 8,
      sessionsPerWeek: 3,
    });
    expect(plan.weeks).toHaveLength(8);
    for (const week of plan.weeks) expect(week.sessions).toHaveLength(3);
    expect(plan.weeks[0]!.sessions.map((s) => s.dayOffset)).toEqual([1, 3, 6]);
    expect(plan.weeks[1]!.sessions[0]!.dayOffset).toBe(8);
    expect(plan.weeks[0]!.sessions.map((s) => s.key)).toEqual(['1-1', '1-2', '1-3']);
  });

  it('ends build weeks with the long run and rotates the quality session', () => {
    const plan = generateTrainingPlan({
      goal: 'improve_pace',
      level: 'intermediate',
      weeks: 6,
      sessionsPerWeek: 3,
    });
    expect(plan.weeks[0]!.sessions.map((s) => s.type)).toEqual(['intervals', 'easy', 'long']);
    expect(plan.weeks[1]!.sessions[0]!.type).toBe('tempo');
    expect(plan.weeks[2]!.sessions[0]!.type).toBe('hills');
  });

  it('keeps two quality sessions apart in 4-session weeks', () => {
    const plan = generateTrainingPlan({
      goal: 'improve_pace',
      level: 'advanced',
      weeks: 6,
      sessionsPerWeek: 4,
    });
    expect(plan.weeks[0]!.sessions.map((s) => s.type)).toEqual([
      'intervals',
      'easy',
      'tempo',
      'long',
    ]);
  });

  it('eases beginners in and lightens recovery and taper weeks', () => {
    const plan = generateTrainingPlan({
      goal: 'complete_5k',
      level: 'beginner',
      weeks: 8,
      sessionsPerWeek: 3,
    });
    expect(plan.weeks[1]!.sessions[0]!.type).toBe('fartlek');
    expect(plan.weeks[3]!.kind).toBe('recovery');
    expect(plan.weeks[3]!.sessions.map((s) => s.type)).not.toContain('long');
    expect(plan.weeks[7]!.kind).toBe('taper');
  });

  it('only uses durations the workout generator accepts', () => {
    const plan = generateTrainingPlan({
      goal: 'increase_endurance',
      level: 'advanced',
      weeks: 12,
      sessionsPerWeek: 5,
    });
    for (const s of plan.weeks.flatMap((w) => w.sessions)) {
      expect([20, 30, 45, 60, 90, 120]).toContain(s.durationMin);
    }
  });
});

describe('progression', () => {
  it('grows ~10% a week and drops on recovery and taper weeks', () => {
    expect(weekFactor(1, 8, 'complete_10k')).toBe(1);
    expect(weekFactor(2, 8, 'complete_10k')).toBeCloseTo(1.1);
    expect(weekFactor(3, 8, 'complete_10k')).toBeCloseTo(1.21);
    expect(weekFactor(4, 8, 'complete_10k')).toBeCloseTo(1.21 * 0.75);
    expect(weekFactor(5, 8, 'complete_10k')).toBeCloseTo(1.331);
    expect(weekKind(8, 8, 'complete_10k')).toBe('taper');
    expect(weekKind(8, 8, 'lose_weight')).toBe('recovery');
  });

  it('snaps to the nearest allowed duration', () => {
    expect(snapDuration(26)).toBe(30);
    expect(snapDuration(52)).toBe(45);
    expect(snapDuration(80)).toBe(90);
  });
});

describe('sessionForToday', () => {
  const plan = generateTrainingPlan({
    goal: 'complete_10k',
    level: 'intermediate',
    weeks: 6,
    sessionsPerWeek: 3,
  });

  it("returns today's session, or the next pending one this week", () => {
    expect(sessionForToday(plan, 1, new Set())!.key).toBe('1-1');
    expect(sessionForToday(plan, 2, new Set(['1-1']))!.key).toBe('1-2');
  });

  it('keeps a missed session available until the week ends', () => {
    expect(sessionForToday(plan, 6, new Set(['1-1', '1-3']))!.key).toBe('1-2');
  });

  it('returns null when the week is done or the plan is over', () => {
    expect(sessionForToday(plan, 5, new Set(['1-1', '1-2', '1-3']))).toBeNull();
    expect(sessionForToday(plan, 60, new Set())).toBeNull();
  });
});

describe('plan dates', () => {
  it('converts between local dates and day offsets', () => {
    expect(localIsoDate(new Date(2026, 11, 7))).toBe('2026-12-07');
    expect(dayOffset('2026-12-07', new Date(2026, 11, 7, 23, 30))).toBe(0);
    expect(dayOffset('2026-12-07', new Date(2027, 0, 3))).toBe(27);
    expect(dayOffset('2026-12-07', new Date(2026, 11, 6))).toBe(-1);
    expect(localIsoDate(sessionDate('2026-12-07', 27))).toBe('2027-01-03');
  });

  describe('half marathon plans', () => {
    it('grows the long run towards two hours and tapers in the last week', () => {
      const plan = generateTrainingPlan({
        goal: 'complete_half',
        level: 'intermediate',
        weeks: 16,
        sessionsPerWeek: 4,
      });
      const longs = plan.weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long'));
      expect(Math.max(...longs.map((s) => s.durationMin))).toBe(120);
      expect(plan.weeks[15]!.kind).toBe('taper');
    });
  });
});
