import type { ZoneRef } from '@/domain/health/body-zones';

import { isTap, pickNear, shouldYieldToScroll, zoneFromHits } from '../components/body3d/pick';

const hit = (zone?: string) => ({ object: { userData: zone ? { zone } : {} } });

describe('3D picking', () => {
  it('uses the first surface hit', () => {
    expect(zoneFromHits([hit('zone_knee_left'), hit('zone_calf_left')])).toEqual({
      region: 'knee',
      side: 'left',
    });
  });
  it('ignores the neutral body and empty hits', () => {
    expect(zoneFromHits([hit(), hit('zone_knee_left')])).toBeNull();
    expect(zoneFromHits([hit('body')])).toBeNull();
    expect(zoneFromHits([])).toBeNull();
  });
  it('tells taps from drags', () => {
    expect(isTap(3, 2, 120)).toBe(true);
    expect(isTap(30, 0, 120)).toBe(false);
    expect(isTap(0, 0, 900)).toBe(false);
  });
  it('accepts a real finger tap: a little roll and a slower press', () => {
    expect(isTap(9, 5, 120)).toBe(true);
    expect(isTap(2, 2, 550)).toBe(true);
  });
});

describe('scroll hand-off', () => {
  it('keeps a tap with vertical jitter on the body', () => {
    expect(shouldYieldToScroll(1, 6)).toBe(false);
  });
  it('gives clearly vertical drags to the page', () => {
    expect(shouldYieldToScroll(4, 40)).toBe(true);
    expect(shouldYieldToScroll(40, 20)).toBe(false);
  });
});

describe('finger-sized picking', () => {
  const knee: ZoneRef = { region: 'knee', side: 'left' };
  const calf: ZoneRef = { region: 'calf', side: 'left' };

  it('uses the exact point when it hits a zone', () => {
    const pickAt = jest.fn(() => knee);
    expect(pickNear(pickAt, 100, 100)).toEqual(knee);
    expect(pickAt).toHaveBeenCalledTimes(1);
  });

  it('finds the zone next to the finger when the exact point is neutral body', () => {
    // The knee starts 8 px to the right of the touch.
    const pickAt = (x: number) => (x >= 108 ? knee : null);
    expect(pickNear(pickAt, 100, 100)).toEqual(knee);
  });

  it('prefers the zone covering most of the nearest ring', () => {
    const pickAt = (x: number, y: number) => (y > 104 ? calf : x > 108 && y <= 104 ? knee : null);
    expect(pickNear(pickAt, 100, 100)).toEqual(calf);
  });

  it('gives up beyond the 44 px target', () => {
    const pickAt = (x: number) => (x >= 130 ? knee : null);
    expect(pickNear(pickAt, 100, 100)).toBeNull();
  });
});
