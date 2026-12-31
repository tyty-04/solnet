/** Greedy placement of map labels so they don't overlap each other or the bodies. */

export interface LabelRequest {
  id: string;
  /** The point being labelled. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Distance between the point and the label. */
  gap: number;
  /** Leave the label out rather than draw it over something. */
  optional?: boolean;
}

export interface Circle {
  id: string;
  x: number;
  y: number;
  r: number;
}

/** Top-left corner of a placed label. */
export interface Placed {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Space kept between neighbouring labels (CSS px). */
const MARGIN = 2;

type Candidate =(q: LabelRequest) => { x: number; y: number };

const CANDIDATES: Candidate[] = [
  (q) => ({ x: q.x + q.gap, y: q.y - q.height / 2 }), // right
  (q) => ({ x: q.x - q.gap - q.width, y: q.y - q.height / 2 }), // left
  (q) => ({ x: q.x - q.width / 2, y: q.y - q.gap - q.height }), // above
  (q) => ({ x: q.x - q.width / 2, y: q.y + q.gap }), // below
  (q) => ({ x: q.x + q.gap * 0.7, y: q.y - q.gap * 0.7 - q.height }), // upper right
  (q) => ({ x: q.x + q.gap * 0.7, y: q.y + q.gap * 0.7 }), // lower right
  (q) => ({ x: q.x - q.gap * 0.7 - q.width, y: q.y - q.gap * 0.7 - q.height }), // upper left
  (q) => ({ x: q.x - q.gap * 0.7 - q.width, y: q.y + q.gap * 0.7 }), // lower left
];

/**
 * Place labels in order (earlier ones get first pick). Each takes the first spot
 * around its point that overlaps nothing; if every spot overlaps something, the
 * one with the least overlap, unless the label is optional, in which case it is
 * left out.
 */
export function placeLabels(requests: LabelRequest[], obstacles: Circle[]): Map<string, Placed> {
  const placed = new Map<string, Placed>();
  for (const q of requests) {
    let best: Placed | null = null;
    let bestOverlap = Infinity;
    for (const candidate of CANDIDATES) {
      const { x, y } = candidate(q);
      const rect = { x, y, width: q.width, height: q.height };
      const padded = { x: x - MARGIN, y: y - MARGIN, width: q.width + 2 * MARGIN, height: q.height + 2 * MARGIN };
      let overlap = 0;
      for (const other of placed.values()) overlap += rectOverlap(padded, other);
      for (const c of obstacles) if (c.id !== q.id) overlap += circleOverlap(rect, c);
      if (overlap < bestOverlap) {
        best = rect;
        bestOverlap = overlap;
        if (overlap === 0) break;
      }
    }
    if (best && (bestOverlap === 0 || !q.optional)) placed.set(q.id, best);
  }
  return placed;
}

function rectOverlap(a: Placed, b: Placed): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Approximate overlap between a rectangle and a circle (by the circle's bounding box). */
function circleOverlap(a: Placed, c: Circle): number {
  return rectOverlap(a, { x: c.x - c.r, y: c.y - c.r, width: 2 * c.r, height: 2 * c.r });
}
