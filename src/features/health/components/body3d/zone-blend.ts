/**
 * Soft edges for the painted zones of the 3D body.
 *
 * Each zone of the model is a set of whole faces, so its border follows the mesh edges and looks
 * like a staircase once colored. Instead of painting a zone flat, each vertex gets a weight from
 * its distance (along the surface) to the zone border: 0 on the border, where the zone meets the
 * body, rising smoothly to 1 inside. Coloring with `mix(body, paint, weight)` hides the steps and
 * leaves no seam, because the border vertices keep exactly the body color.
 *
 * Pure math on plain arrays (no three.js), so it is unit-tested.
 */

/** Width (m) of the fade from the body color to the zone color. */
export const EDGE_FADE_M = 0.025;
/** Small zones fade over at most this share of their own depth, so their center still shows. */
const MAX_FADE_SHARE = 0.6;
/** Positions closer than this (m) are the same vertex (glTF splits vertices between materials). */
const WELD_M = 1e-4;

export type MeshPoints = {
  /** World-space x, y, z per vertex. */
  positions: ArrayLike<number>;
  /** Triangle indices; null when every three vertices form a triangle. */
  index: ArrayLike<number> | null;
};

const keyOf = (p: ArrayLike<number>, i: number) =>
  `${Math.round(p[i * 3]! / WELD_M)},${Math.round(p[i * 3 + 1]! / WELD_M)},${Math.round(
    p[i * 3 + 2]! / WELD_M,
  )}`;

/** Min-heap of (distance, vertex) for Dijkstra. */
class Heap {
  private items: [number, number][] = [];
  get size() {
    return this.items.length;
  }
  push(item: [number, number]) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent]![0] <= a[i]![0]) break;
      [a[parent], a[i]] = [a[i]!, a[parent]!];
      i = parent;
    }
  }
  pop(): [number, number] {
    const a = this.items;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

/** Vertex keys of every mesh: the meshes each position appears in (-1: more than one). */
function ownership(meshes: readonly MeshPoints[]) {
  const keys = meshes.map((mesh) =>
    Array.from({ length: mesh.positions.length / 3 }, (_, i) => keyOf(mesh.positions, i)),
  );
  const owner = new Map<string, number>();
  keys.forEach((list, m) => {
    for (const key of list) {
      const seen = owner.get(key);
      if (seen === undefined) owner.set(key, m);
      else if (seen !== m) owner.set(key, -1);
    }
  });
  return { keys, owner };
}

/**
 * Distance along the surface from each vertex of `meshes[target]` to the nearest vertex it shares
 * with any other mesh (its border). Infinity when the mesh touches no other mesh.
 */
export function borderDistances(
  meshes: readonly MeshPoints[],
  target: number,
  shared: ReturnType<typeof ownership> = ownership(meshes),
): Float64Array {
  const mesh = meshes[target]!;
  const count = mesh.positions.length / 3;
  const keys = shared.keys[target]!;

  // Edges of the mesh, with vertices at the same position joined.
  const neighbors: Map<number, number>[] = Array.from({ length: count }, () => new Map());
  const link = (a: number, b: number) => {
    if (a === b) return;
    const p = mesh.positions;
    const length = Math.hypot(
      p[a * 3]! - p[b * 3]!,
      p[a * 3 + 1]! - p[b * 3 + 1]!,
      p[a * 3 + 2]! - p[b * 3 + 2]!,
    );
    neighbors[a]!.set(b, length);
    neighbors[b]!.set(a, length);
  };
  const triangles = mesh.index ? mesh.index.length : count;
  const vertex = (i: number) => (mesh.index ? mesh.index[i]! : i);
  for (let t = 0; t + 2 < triangles; t += 3) {
    const a = vertex(t);
    const b = vertex(t + 1);
    const c = vertex(t + 2);
    link(a, b);
    link(b, c);
    link(c, a);
  }
  const twins = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const key = keys[i]!;
    const twin = twins.get(key);
    if (twin === undefined) twins.set(key, i);
    else link(i, twin);
  }

  const distance = new Float64Array(count).fill(Infinity);
  const heap = new Heap();
  for (let i = 0; i < count; i++) {
    if (shared.owner.get(keys[i]!) === -1) {
      distance[i] = 0;
      heap.push([0, i]);
    }
  }
  while (heap.size > 0) {
    const [d, v] = heap.pop();
    if (d > distance[v]!) continue;
    for (const [n, length] of neighbors[v]!) {
      const next = d + length;
      if (next < distance[n]!) {
        distance[n] = next;
        heap.push([next, n]);
      }
    }
  }
  return distance;
}

/** 0 → 1 with zero slope at both ends. */
const smoothstep = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * Paint weight per vertex: 0 on the zone border, 1 from `EDGE_FADE_M` inside (less for zones
 * thinner than twice that). A zone that touches nothing else is painted flat.
 */
export function edgeWeights(distances: Float64Array): Float32Array {
  let deepest = 0;
  for (const d of distances) if (Number.isFinite(d)) deepest = Math.max(deepest, d);
  const fade = Math.min(EDGE_FADE_M, deepest * MAX_FADE_SHARE);
  return Float32Array.from(distances, (d) =>
    Number.isFinite(d) && fade > 0 ? smoothstep(d / fade) : 1,
  );
}

/** Weights for every mesh in `zones` (indices into `meshes`), keyed by mesh index. */
export function zoneEdgeWeights(
  meshes: readonly MeshPoints[],
  zones: readonly number[],
): Map<number, Float32Array> {
  const shared = ownership(meshes);
  return new Map(zones.map((z) => [z, edgeWeights(borderDistances(meshes, z, shared))]));
}
