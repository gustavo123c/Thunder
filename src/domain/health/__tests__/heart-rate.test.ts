import {
  heartRateZone,
  maxHeartRate,
  maxHeartRateFromBirthDate,
  summarizeHeartRate,
} from '../heart-rate';

const start = Date.UTC(2026, 11, 8, 10, 0, 0);
const at = (s: number, bpm: number) => ({ time: start + s * 1000, bpm });

describe('maxHeartRate', () => {
  it('uses the Tanaka formula', () => {
    expect(maxHeartRate(30)).toBe(187);
    expect(maxHeartRate(50)).toBe(173);
  });

  it('needs a birth date', () => {
    expect(maxHeartRateFromBirthDate(null, new Date(start))).toBeNull();
    expect(maxHeartRateFromBirthDate('1996-12-01', new Date(start))).toBe(187);
  });
});

describe('heartRateZone', () => {
  it('maps the share of the maximum to zones 1–5', () => {
    expect(heartRateZone(80, 200)).toBeNull();
    expect(heartRateZone(100, 200)).toBe(1);
    expect(heartRateZone(130, 200)).toBe(2);
    expect(heartRateZone(150, 200)).toBe(3);
    expect(heartRateZone(170, 200)).toBe(4);
    expect(heartRateZone(185, 200)).toBe(5);
    expect(heartRateZone(210, 200)).toBe(5);
  });
});

describe('summarizeHeartRate', () => {
  it('weights each sample by the time until the next one', () => {
    // 10 s at 120, then 30 s at 160 (the last runs to the end of the run).
    const samples = [at(0, 120), at(5, 120), at(10, 160), at(20, 160), at(30, 160)];
    const summary = summarizeHeartRate(samples, start, start + 40_000, 200);
    expect(summary).toEqual({
      avgBpm: 150,
      maxBpm: 160,
      zones: { 1: 0, 2: 10, 3: 0, 4: 30, 5: 0 },
      maxHr: 200,
    });
  });

  it('ignores samples outside the run, implausible readings and long gaps', () => {
    const samples = [
      at(-60, 90),
      at(0, 140),
      at(10, 250), // sensor error
      at(20, 140),
      at(600, 140), // 10 min gap before this one: counts 30 s, not 580 s
      at(4000, 100), // after the run
    ];
    const summary = summarizeHeartRate(samples, start, start + 630_000, null);
    expect(summary).toEqual({ avgBpm: 140, maxBpm: 140, zones: null, maxHr: null });
  });

  it('needs a few samples', () => {
    expect(summarizeHeartRate([at(0, 140), at(10, 150)], start, start + 60_000, 190)).toBeNull();
  });
});
