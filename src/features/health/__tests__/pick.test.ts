import type { ZoneRef } from '@/domain/health/body-zones';

import {
  dragDelta,
  isTap,
  pickNear,
  shouldYieldToScroll,
  TAP_MAX_MOVE_PX,
  touchPoint,
  zoneFromHits,
} from '../components/body3d/pick';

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
    expect(isTap(3, 2)).toBe(true);
    expect(isTap(30, 0)).toBe(false);
  });
  it('accepts a real finger tap with a little roll', () => {
    expect(isTap(9, 5)).toBe(true);
  });
});

describe('drag dead zone', () => {
  it('does not turn or pan the body while the finger stays within the tap radius', () => {
    expect(dragDelta(0, 0.012)).toBe(0);
    expect(dragDelta(TAP_MAX_MOVE_PX - 1, 0.012)).toBe(0);
    expect(dragDelta(-TAP_MAX_MOVE_PX, 0.012)).toBe(0);
  });
  it('starts from zero past the radius, in the drag direction', () => {
    expect(dragDelta(TAP_MAX_MOVE_PX + 10, 0.5)).toBeCloseTo(5);
    expect(dragDelta(-(TAP_MAX_MOVE_PX + 10), 0.5)).toBeCloseTo(-5);
  });
});

describe('touch point', () => {
  const rect = { left: 20, top: 300, width: 350, height: 420 };
  it('uses the page position relative to the body view', () => {
    expect(touchPoint({ x: 120, y: 500 }, { x: 999, y: 999 }, rect)).toEqual({ x: 100, y: 200 });
  });
  it('falls back to the location without a rect or when the result is off the view', () => {
    expect(touchPoint({ x: 120, y: 500 }, { x: 7, y: 8 }, null)).toEqual({ x: 7, y: 8 });
    expect(touchPoint({ x: 5, y: 500 }, { x: 7, y: 8 }, rect)).toEqual({ x: 7, y: 8 });
    expect(touchPoint({ x: 120, y: 500 }, { x: 7, y: 8 }, { ...rect, width: 0 })).toEqual({
      x: 7,
      y: 8,
    });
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
