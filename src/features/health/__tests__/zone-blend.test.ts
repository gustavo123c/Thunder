import {
  borderDistances,
  EDGE_FADE_M,
  edgeWeights,
  type MeshPoints,
  zoneEdgeWeights,
} from '../components/body3d/zone-blend';

const CM = 0.01;

/** Flat grid of columns `fromCol..toCol` × `rows` rows, 1 cm apart, two triangles per cell. */
function grid(fromCol: number, toCol: number, rows = 6, z = 0): MeshPoints {
  const cols = toCol - fromCol + 1;
  const positions: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = fromCol; c <= toCol; c++) positions.push(c * CM, r * CM, z);
  }
  const index: number[] = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c;
      index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
    }
  }
  return { positions, index };
}

/** Weight of the vertex at column `col`, first row, of a grid starting at `fromCol`. */
const at = (weights: Float32Array, fromCol: number, col: number) => weights[col - fromCol]!;

describe('zone edge weights', () => {
  // Body on columns 0–5, zone on columns 5–15: they meet on column 5.
  const body = grid(0, 5);
  const zone = grid(5, 15);

  it('measures the distance from the border along the surface', () => {
    const distances = borderDistances([body, zone], 1);
    expect(distances[0]).toBe(0);
    expect(distances[3]).toBeCloseTo(3 * CM, 5);
    expect(distances[10]).toBeCloseTo(10 * CM, 5);
  });

  it('keeps the body color on the border and fades in smoothly', () => {
    const weights = zoneEdgeWeights([body, zone], [1]).get(1)!;
    expect(at(weights, 5, 5)).toBe(0);
    expect(at(weights, 5, 6)).toBeGreaterThan(0);
    expect(at(weights, 5, 6)).toBeLessThan(1);
    for (let c = 6; c <= 15; c++) {
      expect(at(weights, 5, c)).toBeGreaterThanOrEqual(at(weights, 5, c - 1));
    }
    // Fully painted past the fade width.
    expect(at(weights, 5, 5 + Math.ceil(EDGE_FADE_M / CM))).toBe(1);
    expect(at(weights, 5, 15)).toBe(1);
  });

  it('only computes the zones asked for', () => {
    const weights = zoneEdgeWeights([body, zone], [1]);
    expect([...weights.keys()]).toEqual([1]);
  });

  it('still fills the middle of a thin zone', () => {
    const thin = grid(5, 7); // 2 cm deep, border on one side only
    const weights = zoneEdgeWeights([body, thin], [1]).get(1)!;
    expect(at(weights, 5, 5)).toBe(0);
    expect(at(weights, 5, 7)).toBe(1);
  });

  it('paints a zone that touches nothing flat', () => {
    const apart = grid(20, 24, 6, 1);
    const weights = zoneEdgeWeights([body, apart], [1]).get(1)!;
    expect([...weights].every((w) => w === 1)).toBe(true);
  });

  it('maps distances to weights between 0 and 1', () => {
    const weights = edgeWeights(Float64Array.from([0, 0.005, 0.01, 0.1, Infinity]));
    expect(weights[0]).toBe(0);
    expect(weights[3]).toBe(1);
    expect(weights[4]).toBe(1);
    expect([...weights].every((w) => w >= 0 && w <= 1)).toBe(true);
  });
});
