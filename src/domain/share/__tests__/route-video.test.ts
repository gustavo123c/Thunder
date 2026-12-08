import {
  FINAL_FRAME,
  planRouteVideo,
  ROUTE_VIDEO,
  truncatePolyline,
  videoFrameAt,
} from '../route-video';

describe('videoFrameAt', () => {
  it('starts empty, draws the route first and ends on the final card', () => {
    expect(videoFrameAt(0)).toEqual({ route: 0, distance: 0, time: 0, pace: 0 });
    const mid = videoFrameAt(3.3);
    expect(mid.route).toBeGreaterThan(0.3);
    expect(mid.route).toBeLessThan(0.7);
    expect(mid.distance).toBe(0);
    expect(videoFrameAt(8.6)).toEqual(FINAL_FRAME);
    expect(videoFrameAt(ROUTE_VIDEO.durationS)).toEqual(FINAL_FRAME);
  });

  it('never goes backwards', () => {
    let prev = videoFrameAt(0);
    for (let t = 0; t <= 10; t += 0.05) {
      const f = videoFrameAt(t);
      expect(f.route).toBeGreaterThanOrEqual(prev.route);
      expect(f.distance).toBeGreaterThanOrEqual(prev.distance);
      expect(f.time).toBeGreaterThanOrEqual(prev.time);
      expect(f.pace).toBeGreaterThanOrEqual(prev.pace);
      prev = f;
    }
  });
});

describe('planRouteVideo', () => {
  it('has one entry per video frame and renders repeated states once', () => {
    const plan = planRouteVideo();
    expect(plan.sequence).toHaveLength(300);
    expect(plan.renders.length).toBeLessThan(260);
    expect(plan.renders[plan.sequence[0]!]).toEqual(videoFrameAt(0));
    expect(plan.renders[plan.sequence[299]!]).toEqual(FINAL_FRAME);
    // The sequence only moves forward one render at a time.
    plan.sequence.forEach((index, i) => {
      if (i > 0) expect(index - plan.sequence[i - 1]!).toBeLessThanOrEqual(1);
    });
  });
});

describe('truncatePolyline', () => {
  const line = [
    [0, 0],
    [10, 0],
    [10, 10],
  ] as const;

  it('cuts by length with an interpolated end', () => {
    expect(truncatePolyline(line, 0)).toEqual([[0, 0]]);
    expect(truncatePolyline(line, 0.25)).toEqual([
      [0, 0],
      [5, 0],
    ]);
    expect(truncatePolyline(line, 0.75)).toEqual([
      [0, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(truncatePolyline(line, 1)).toEqual(line.map(([x, y]) => [x, y]));
  });

  it('handles empty and zero-length lines', () => {
    expect(truncatePolyline([], 0.5)).toEqual([]);
    expect(
      truncatePolyline(
        [
          [3, 3],
          [3, 3],
        ],
        0.5,
      ),
    ).toEqual([[3, 3]]);
  });
});
