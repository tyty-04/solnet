import { BODIES, type BodyId, type KeplerianElements } from './bodies.js';
import {
  DEG,
  J2000,
  MS_PER_DAY,
  MS_PER_JULIAN_CENTURY,
  MS_PER_JULIAN_YEAR,
  add,
  length,
  scale,
  sub,
  type SimTime,
  type Vec3,
} from './units.js';

/**
 * Heliocentric ecliptic position of a body at a given sim time, in AU.
 *
 * - Planets: JPL "Approximate Positions of the Planets" Keplerian elements + rates;
 *   Kepler's equation solved with Newton's method.
 * - Moons: circular orbit around the parent (real radius and period).
 * - Voyager 1: reference position + constant velocity.
 */
export function position(body: BodyId, t: SimTime): Vec3 {
  const { orbit, parent } = BODIES[body];
  switch (orbit.type) {
    case 'fixed':
      return { x: 0, y: 0, z: 0 };
    case 'keplerian':
      return keplerianPosition(orbit.elements, t);
    case 'circular': {
      if (!parent) throw new Error(`Body ${body} has a circular orbit but no parent`);
      const { radius, periodDays, phaseDeg } = orbit.orbit;
      const angle = phaseDeg * DEG + (2 * Math.PI * (t - J2000)) / (periodDays * MS_PER_DAY);
      return add(position(parent, t), { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 });
    }
    case 'linear': {
      const { epoch, position: p0, velocity } = orbit.trajectory;
      return add(p0, scale(velocity, (t - epoch) / MS_PER_JULIAN_YEAR));
    }
  }
}

/** Straight-line distance between two bodies at the same instant, in AU. */
export function distance(a: BodyId, b: BodyId, t: SimTime): number {
  return length(sub(position(a, t), position(b, t)));
}

function keplerianPosition(el: KeplerianElements, t: SimTime): Vec3 {
  const T = (t - J2000) / MS_PER_JULIAN_CENTURY;
  const at = (pair: [number, number]) => pair[0] + pair[1] * T;

  const a = at(el.a);
  const e = at(el.e);
  const I = at(el.I) * DEG;
  const L = at(el.L);
  const varpi = at(el.varpi);
  const Omega = at(el.Omega);

  const omega = (varpi - Omega) * DEG; // argument of perihelion
  const M = normalizeAngle((L - varpi) * DEG); // mean anomaly
  const E = solveKepler(M, e);

  // Position in the orbital plane, x towards perihelion.
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

  // Rotate into the J2000 ecliptic frame.
  const cw = Math.cos(omega);
  const sw = Math.sin(omega);
  const cO = Math.cos(Omega * DEG);
  const sO = Math.sin(Omega * DEG);
  const cI = Math.cos(I);
  const sI = Math.sin(I);

  return {
    x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    z: sw * sI * xp + cw * sI * yp,
  };
}

/** Solve Kepler's equation M = E − e·sin(E) for the eccentric anomaly E (radians). */
export function solveKepler(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 20; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/** Wrap an angle in radians to (−π, π]. */
function normalizeAngle(x: number): number {
  const twoPi = 2 * Math.PI;
  let r = x % twoPi;
  if (r <= -Math.PI) r += twoPi;
  if (r > Math.PI) r -= twoPi;
  return r;
}
