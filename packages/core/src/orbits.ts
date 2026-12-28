import type { BodyId } from './bodies.js';
import type { SimTime, Vec3 } from './units.js';

/**
 * Heliocentric ecliptic position of a body at a given sim time, in AU.
 *
 * M1 plan:
 * - Planets: JPL "Approximate Positions of the Planets" Keplerian elements + rates;
 *   solve Kepler's equation with Newton's method.
 * - Moons: circular orbit around the parent (real radius and period).
 * - Voyager 1: reference position + constant velocity.
 */
export function position(_body: BodyId, _t: SimTime): Vec3 {
  throw new Error('Not implemented (M1): position()');
}

/** Straight-line distance between two bodies at the same instant, in AU. */
export function distance(_a: BodyId, _b: BodyId, _t: SimTime): number {
  throw new Error('Not implemented (M1): distance()');
}
