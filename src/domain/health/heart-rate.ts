/**
 * Heart rate of a run, read from Apple Health / Health Connect (a watch or chest strap
 * writes the samples there). Pure: average, peak and time in each zone.
 */
import { ageOn } from '../legal/age';

export type HeartRateSample = {
  /** Epoch milliseconds. */
  time: number;
  bpm: number;
};

export type HeartRateZoneId = 1 | 2 | 3 | 4 | 5;

/** Zones as a share of the maximum heart rate (lower bound, inclusive). */
export const HEART_RATE_ZONES: readonly { id: HeartRateZoneId; minShare: number }[] = [
  { id: 1, minShare: 0.5 },
  { id: 2, minShare: 0.6 },
  { id: 3, minShare: 0.7 },
  { id: 4, minShare: 0.8 },
  { id: 5, minShare: 0.9 },
];

/** A sample stands for the time until the next one, at most this long (gaps in the data). */
export const MAX_SAMPLE_SPAN_S = 30;
/** Fewer samples than this inside the run says nothing useful. */
export const MIN_SAMPLES = 3;
/** Readings outside this range are sensor errors. */
const PLAUSIBLE_BPM = { min: 30, max: 240 } as const;

/** Tanaka et al. (2001): 208 − 0.7 × age. Closer than 220 − age across adult ages. */
export function maxHeartRate(ageYears: number): number {
  return Math.round(208 - 0.7 * ageYears);
}

export function maxHeartRateFromBirthDate(birthIso: string | null, today: Date): number | null {
  if (!birthIso) return null;
  const age = ageOn(birthIso, today);
  return Number.isFinite(age) && age > 0 ? maxHeartRate(age) : null;
}

export function heartRateZone(bpm: number, maxHr: number): HeartRateZoneId | null {
  const share = bpm / maxHr;
  let zone: HeartRateZoneId | null = null;
  for (const z of HEART_RATE_ZONES) if (share >= z.minShare) zone = z.id;
  return zone;
}

export type HeartRateSummary = {
  avgBpm: number;
  maxBpm: number;
  /** Seconds in each zone (below zone 1 is not counted); null without a max heart rate. */
  zones: Record<HeartRateZoneId, number> | null;
  maxHr: number | null;
};

/**
 * Time-weighted summary of the samples between `startMs` and `endMs`: each sample counts
 * until the next one (at most `MAX_SAMPLE_SPAN_S`), so a burst of readings does not skew
 * the average.
 */
export function summarizeHeartRate(
  samples: readonly HeartRateSample[],
  startMs: number,
  endMs: number,
  maxHr: number | null,
): HeartRateSummary | null {
  const inRun = samples
    .filter(
      (s) =>
        s.time >= startMs &&
        s.time <= endMs &&
        s.bpm >= PLAUSIBLE_BPM.min &&
        s.bpm <= PLAUSIBLE_BPM.max,
    )
    .sort((a, b) => a.time - b.time);
  if (inRun.length < MIN_SAMPLES) return null;

  const zones: Record<HeartRateZoneId, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let weighted = 0;
  let totalS = 0;
  let peak = 0;
  inRun.forEach((sample, i) => {
    const next = inRun[i + 1]?.time ?? endMs;
    const spanS = Math.min(MAX_SAMPLE_SPAN_S, Math.max(1, (next - sample.time) / 1000));
    weighted += sample.bpm * spanS;
    totalS += spanS;
    peak = Math.max(peak, sample.bpm);
    if (maxHr) {
      const zone = heartRateZone(sample.bpm, maxHr);
      if (zone) zones[zone] += spanS;
    }
  });
  return {
    avgBpm: Math.round(weighted / totalS),
    maxBpm: Math.round(peak),
    zones: maxHr ? zones : null,
    maxHr,
  };
}
