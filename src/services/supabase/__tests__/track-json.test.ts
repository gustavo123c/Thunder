import { parseRunTrack } from '../track-json';

describe('parseRunTrack', () => {
  it('reads recorded points', () => {
    expect(
      parseRunTrack({
        points: [
          [-23.55, -46.63, 760, '2026-11-25T09:00:00+00:00', 0],
          [-23.54, -46.62, null, '2026-11-25T09:02:00+00:00', 1],
        ],
        route: null,
      }),
    ).toEqual([
      { lat: -23.55, lon: -46.63, altitude: 760, time: '2026-11-25T09:00:00+00:00', segment: 0 },
      { lat: -23.54, lon: -46.62, altitude: null, time: '2026-11-25T09:02:00+00:00', segment: 1 },
    ]);
  });

  it('falls back to the simplified route ([lon, lat] pairs)', () => {
    expect(parseRunTrack({ points: [], route: [[-46.6, -23.5]] })).toEqual([
      { lat: -23.5, lon: -46.6, altitude: null, time: null, segment: 0 },
    ]);
  });

  it('gives nothing for another runner (null) or malformed data', () => {
    expect(parseRunTrack(null)).toEqual([]);
    expect(parseRunTrack({ points: [['x', 1], 'bad', [1]] })).toEqual([]);
  });
});
