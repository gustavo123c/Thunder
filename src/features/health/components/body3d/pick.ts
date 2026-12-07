import { parseZoneName, type ZoneRef, zoneName } from '@/domain/health/body-zones';

type Hit = { object: { userData: { zone?: string } } };

/**
 * The zone under the finger: the first surface hit decides. Touching the neutral body (or
 * a zone hidden behind it) selects nothing.
 */
export function zoneFromHits(hits: readonly Hit[]): ZoneRef | null {
  const first = hits[0];
  if (!first?.object.userData.zone) return null;
  return parseZoneName(first.object.userData.zone);
}

/** Finger tap vs drag: a real finger rolls a few px and can rest ~½ s on the glass. */
export const TAP_MAX_MOVE_PX = 12;
export const TAP_MAX_MS = 700;

/** A touch is a tap (not a drag) when it barely moved and wasn't held long. */
export function isTap(dx: number, dy: number, durationMs: number): boolean {
  return Math.hypot(dx, dy) < TAP_MAX_MOVE_PX && durationMs < TAP_MAX_MS;
}

/**
 * Whether a vertical drag should go to the page's scroll view. A tap's small jitter must
 * not, or the release never reaches the body and the tap is lost.
 */
export function shouldYieldToScroll(dx: number, dy: number): boolean {
  return Math.abs(dy) > TAP_MAX_MOVE_PX && Math.abs(dy) > Math.abs(dx) * 1.5;
}

function ring(radius: number, count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)];
  });
}

/** Rings sampled around the finger when its exact point misses: together a 44 px target. */
export const PICK_RINGS: readonly (readonly [number, number][])[] = [ring(11, 8), ring(22, 12)];

/**
 * The zone at (x, y) with a finger-sized tolerance: the exact point first, then the zone
 * hit most often on the nearest ring around it. Edges of a zone and narrow zones (shins,
 * IT band) stay tappable; the neutral body between zones no longer swallows taps.
 */
export function pickNear(
  pickAt: (x: number, y: number) => ZoneRef | null,
  x: number,
  y: number,
): ZoneRef | null {
  const exact = pickAt(x, y);
  if (exact) return exact;
  for (const offsets of PICK_RINGS) {
    const counts = new Map<string, { zone: ZoneRef; hits: number }>();
    for (const [dx, dy] of offsets) {
      const zone = pickAt(x + dx, y + dy);
      if (!zone) continue;
      const key = zoneName(zone);
      const entry = counts.get(key) ?? { zone, hits: 0 };
      entry.hits += 1;
      counts.set(key, entry);
    }
    let best: { zone: ZoneRef; hits: number } | null = null;
    for (const entry of counts.values()) if (!best || entry.hits > best.hits) best = entry;
    if (best) return best.zone;
  }
  return null;
}
