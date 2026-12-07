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

/** Finger tap vs drag: a real finger rolls a few px on the glass. */
export const TAP_MAX_MOVE_PX = 12;

/**
 * A touch is a tap (not a drag) when it barely moved. How long the finger rested doesn't
 * matter: the zone under it lights up at once, so lifting it must select that zone (a time
 * limit made slow, deliberate taps light the zone and then do nothing).
 */
export function isTap(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) < TAP_MAX_MOVE_PX;
}

/**
 * How far a drag of `delta` px turns (or pans) the body. Nothing until the finger leaves the
 * tap radius, so a tap's jitter doesn't move the body under the finger (the zone that lit up
 * stays where it was); past it the movement starts from zero instead of jumping.
 */
export function dragDelta(delta: number, perPx: number): number {
  const beyond = Math.abs(delta) - TAP_MAX_MOVE_PX;
  return beyond > 0 ? Math.sign(delta) * beyond * perPx : 0;
}

type Point = { x: number; y: number };
type Rect = { left: number; top: number; width: number; height: number };

/**
 * The touch point inside the body view. `locationX/Y` are relative to whichever child view
 * received the touch (the GL surface or R3F's touch overlay), so prefer the page position
 * minus the view's own page rect, and fall back to `location` when the rect is missing or
 * the result lands outside the view.
 */
export function touchPoint(page: Point, location: Point, rect: Rect | null | undefined): Point {
  if (rect && rect.width > 0 && rect.height > 0) {
    const x = page.x - rect.left;
    const y = page.y - rect.top;
    if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) return { x, y };
  }
  return location;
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
