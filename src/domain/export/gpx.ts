/**
 * GPX 1.1 for one run: one track, one segment per stretch between pauses. Readable by
 * Strava, Garmin Connect, Google Earth and most running apps.
 */

export type TrackPoint = {
  lat: number;
  lon: number;
  /** Meters above sea level, when the phone reported it. */
  altitude: number | null;
  /** ISO time the point was recorded; null for points of a simplified route. */
  time: string | null;
  /** Stretch between pauses (0, 1, 2…). */
  segment: number;
};

export type GpxRun = {
  title: string;
  description?: string | null;
  startedAt: string;
  points: readonly TrackPoint[];
};

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function escapeXml(text: string): string {
  // Control characters are not allowed in XML 1.0 (tab, newline and return are).
  const clean = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return clean.replace(/[&<>"']/g, (c) => XML_ESCAPES[c]!);
}

const isCoordinate = (p: TrackPoint) =>
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lon) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180;

function trackPoint(p: TrackPoint): string {
  const children = [
    p.altitude != null && Number.isFinite(p.altitude) ? `<ele>${p.altitude.toFixed(1)}</ele>` : '',
    p.time ? `<time>${new Date(p.time).toISOString()}</time>` : '',
  ].join('');
  return `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${children}</trkpt>`;
}

export function buildGpx(run: GpxRun): string {
  const segments = new Map<number, TrackPoint[]>();
  for (const point of run.points) {
    if (!isCoordinate(point)) continue;
    const list = segments.get(point.segment) ?? [];
    list.push(point);
    segments.set(point.segment, list);
  }
  const body = [...segments.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, points]) => ['    <trkseg>', ...points.map(trackPoint), '    </trkseg>'].join('\n'));

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Thunder" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${escapeXml(run.title)}</name><time>${new Date(run.startedAt).toISOString()}</time></metadata>`,
    '  <trk>',
    `    <name>${escapeXml(run.title)}</name>`,
    ...(run.description ? [`    <desc>${escapeXml(run.description)}</desc>`] : []),
    '    <type>running</type>',
    ...body,
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}
