import type { TrackPoint } from '@/domain/export/gpx';

const finite = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : null;

/**
 * Output of get_my_run_track: `points` as [lat, lon, altitude, recorded_at, segment], or —
 * for runs without stored points — the simplified `route` as [lon, lat] pairs (no times).
 * Null (another person's run) and malformed entries give no points.
 */
export function parseRunTrack(value: unknown): TrackPoint[] {
  if (typeof value !== 'object' || value === null) return [];
  const { points, route } = value as { points?: unknown; route?: unknown };

  if (Array.isArray(points) && points.length > 0) {
    return points.flatMap((entry): TrackPoint[] => {
      if (!Array.isArray(entry)) return [];
      const [lat, lon, altitude, time, segment] = entry as unknown[];
      const la = finite(lat);
      const lo = finite(lon);
      if (la === null || lo === null) return [];
      return [
        {
          lat: la,
          lon: lo,
          altitude: finite(altitude),
          time: typeof time === 'string' ? time : null,
          segment: finite(segment) ?? 0,
        },
      ];
    });
  }

  if (Array.isArray(route)) {
    return route.flatMap((pair): TrackPoint[] => {
      if (!Array.isArray(pair)) return [];
      const lo = finite(pair[0]);
      const la = finite(pair[1]);
      if (la === null || lo === null) return [];
      return [{ lat: la, lon: lo, altitude: null, time: null, segment: 0 }];
    });
  }
  return [];
}
