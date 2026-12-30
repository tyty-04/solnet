/**
 * Seeded pseudo-random generator (mulberry32). Its whole state is one 32-bit
 * integer, so it serializes with the universe and replays identically.
 */
export class Rng {
  constructor(public state: number) {
    this.state = state | 0;
  }

  /** Uniform in [0, 1). */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick: empty list');
    return items[this.int(items.length)]!;
  }

  /** Exponentially distributed value with the given mean (for random intervals). */
  exponential(mean: number): number {
    return -mean * Math.log(1 - this.next());
  }
}
