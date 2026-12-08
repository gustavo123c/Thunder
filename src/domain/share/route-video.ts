/**
 * Timeline of the route video for Reels: the route is drawn, then the numbers count up,
 * then the finished card holds for a moment. Pure: the share screen renders each frame
 * of the card with these values, captures it and a native encoder turns the frames into
 * an MP4.
 */

export const ROUTE_VIDEO = {
  fps: 30,
  durationS: 10,
  width: 1080,
  height: 1920,
} as const;

/** How far each part of the card is shown, from 0 (hidden) to 1 (final). */
export type VideoFrame = {
  /** Share of the route length drawn. */
  route: number;
  /** Count-up of the distance. */
  distance: number;
  /** Count-up of the moving time. */
  time: number;
  /** Fade-in of the pace. */
  pace: number;
};

export const FINAL_FRAME: VideoFrame = { route: 1, distance: 1, time: 1, pace: 1 };

/** [start, end] in seconds of each part. Everything is final by 8.6 s; the rest holds. */
const TIMELINE = {
  route: [0.6, 6],
  distance: [5.2, 7.4],
  time: [6.2, 8],
  pace: [6.8, 8.6],
} as const satisfies Record<keyof VideoFrame, readonly [number, number]>;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;

function phase([start, end]: readonly [number, number], t: number): number {
  return clamp01((t - start) / (end - start));
}

/** State of the card at `t` seconds. */
export function videoFrameAt(t: number): VideoFrame {
  return {
    route: easeInOutCubic(phase(TIMELINE.route, t)),
    distance: easeOutCubic(phase(TIMELINE.distance, t)),
    time: easeOutCubic(phase(TIMELINE.time, t)),
    pace: phase(TIMELINE.pace, t),
  };
}

const sameFrame = (a: VideoFrame, b: VideoFrame) =>
  Math.abs(a.route - b.route) < 1e-4 &&
  Math.abs(a.distance - b.distance) < 1e-4 &&
  Math.abs(a.time - b.time) < 1e-4 &&
  Math.abs(a.pace - b.pace) < 1e-4;

export type VideoPlan = {
  /** Distinct card states to render and capture, in order. */
  renders: VideoFrame[];
  /** For each frame of the video, the index of the render it shows. */
  sequence: number[];
};

/**
 * The frames of the video. Consecutive identical states (the still start and the final
 * hold) are rendered once and repeated, so capturing is about a quarter faster.
 */
export function planRouteVideo(
  fps: number = ROUTE_VIDEO.fps,
  durationS: number = ROUTE_VIDEO.durationS,
): VideoPlan {
  const renders: VideoFrame[] = [];
  const sequence: number[] = [];
  const total = Math.round(fps * durationS);
  for (let i = 0; i < total; i++) {
    const frame = videoFrameAt(i / fps);
    const last = renders[renders.length - 1];
    if (!last || !sameFrame(last, frame)) renders.push(frame);
    sequence.push(renders.length - 1);
  }
  return { renders, sequence };
}

type Point = readonly [number, number];

/**
 * The first `fraction` of a polyline by length, ending at an interpolated point, so the
 * route grows smoothly however its points are spaced.
 */
export function truncatePolyline(points: readonly Point[], fraction: number): [number, number][] {
  if (points.length === 0) return [];
  const f = clamp01(fraction);
  if (f >= 1) return points.map(([x, y]) => [x, y]);
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const d = Math.hypot(bx - ax, by - ay);
    lengths.push(d);
    total += d;
  }
  const first = points[0]!;
  if (total === 0 || f === 0) return [[first[0], first[1]]];
  let left = total * f;
  const out: [number, number][] = [[first[0], first[1]]];
  for (let i = 1; i < points.length; i++) {
    const d = lengths[i - 1]!;
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    if (left >= d) {
      out.push([bx, by]);
      left -= d;
      continue;
    }
    const k = d === 0 ? 0 : left / d;
    out.push([ax + (bx - ax) * k, ay + (by - ay) * k]);
    break;
  }
  return out;
}
