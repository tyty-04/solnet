import { describe, expect, it } from 'vitest';
import { placeLabels, type Placed } from './labels';

const overlaps = (a: Placed, b: Placed) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);

describe('placeLabels', () => {
  it('puts a lone label to the right of its point', () => {
    const placed = placeLabels([{ id: 'a', x: 100, y: 100, width: 40, height: 12, gap: 8 }], []);
    expect(placed.get('a')).toEqual({ x: 108, y: 94, width: 40, height: 12 });
  });

  it('keeps labels for nearby points apart', () => {
    const requests = [
      { id: 'earth', x: 100, y: 100, width: 70, height: 14, gap: 9 },
      { id: 'mars', x: 112, y: 104, width: 40, height: 14, gap: 9 },
      { id: 'moon', x: 106, y: 92, width: 40, height: 14, gap: 7 },
    ];
    const placed = placeLabels(requests, []);
    const rects = [...placed.values()];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
    }
  });

  it('avoids other bodies but not its own', () => {
    const placed = placeLabels(
      [{ id: 'a', x: 100, y: 100, width: 40, height: 12, gap: 8 }],
      [
        { id: 'a', x: 100, y: 100, r: 5 },
        { id: 'b', x: 125, y: 100, r: 6 },
      ],
    );
    const rect = placed.get('a')!;
    expect(overlaps(rect, { x: 119, y: 94, width: 12, height: 12 })).toBe(false);
  });

  it('leaves out an optional label with no free spot, but never a required one', () => {
    // A ring of bodies around the point blocks every candidate spot.
    const ring = Array.from({ length: 16 }, (_, i) => ({
      id: `b${i}`,
      x: 100 + 30 * Math.cos((i * Math.PI) / 8),
      y: 100 + 30 * Math.sin((i * Math.PI) / 8),
      r: 30,
    }));
    const placed = placeLabels(
      [
        { id: 'required', x: 100, y: 100, width: 40, height: 12, gap: 8 },
        { id: 'optional', x: 100, y: 100, width: 40, height: 12, gap: 8, optional: true },
      ],
      ring,
    );
    expect(placed.has('required')).toBe(true);
    expect(placed.has('optional')).toBe(false);
  });
});
