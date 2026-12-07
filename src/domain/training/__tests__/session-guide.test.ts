import { SESSION_GUIDE } from '../session-guide';
import { SESSION_TITLES } from '../workout-generator';

describe('SESSION_GUIDE', () => {
  it('explains every session type the plan can prescribe', () => {
    expect(Object.keys(SESSION_GUIDE).sort()).toEqual(Object.keys(SESSION_TITLES).sort());
  });

  it.each(Object.entries(SESSION_GUIDE))(
    '%s has every part filled in, in calm copy',
    (_, guide) => {
      expect(guide.what.length).toBeGreaterThan(20);
      expect(guide.how.length).toBeGreaterThanOrEqual(3);
      expect(guide.why.length).toBeGreaterThan(20);
      expect(guide.tip.length).toBeGreaterThan(20);
      const all = [guide.what, ...guide.how, guide.why, guide.tip].join(' ');
      expect(all).not.toMatch(/!/);
    },
  );
});
