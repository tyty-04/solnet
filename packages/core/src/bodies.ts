/**
 * Bodies in the v1 simulation and their orbital data.
 *
 * Jupiter and Saturn aren't inhabitable, but they're needed as parents for
 * Europa and Titan and are drawn on the map. See docs/PLAN.md §5.
 */

import { KM_PER_AU, type Vec3 } from './units.js';

export const BODY_IDS = [
  'sun',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'europa',
  'saturn',
  'titan',
  'voyager1',
] as const;

export type BodyId = (typeof BODY_IDS)[number];

export type BodyKind = 'star' | 'planet' | 'moon' | 'spacecraft';

/**
 * Keplerian elements at J2000 and their rates per Julian century, from JPL's
 * "Approximate Positions of the Planets" (E. M. Standish), Table 1 (1800–2050).
 * Angles in degrees, semi-major axis in AU. Ecliptic and equinox of J2000.
 */
export interface KeplerianElements {
  /** Semi-major axis (AU). */
  a: [value: number, ratePerCentury: number];
  /** Eccentricity. */
  e: [value: number, ratePerCentury: number];
  /** Inclination (deg). */
  I: [value: number, ratePerCentury: number];
  /** Mean longitude (deg). */
  L: [value: number, ratePerCentury: number];
  /** Longitude of perihelion (deg). */
  varpi: [value: number, ratePerCentury: number];
  /** Longitude of the ascending node (deg). */
  Omega: [value: number, ratePerCentury: number];
}

/**
 * A circular orbit around a parent body, in the ecliptic plane.
 * Real radius and period; the phase at J2000 is not physical (the light-time
 * effect of a moon's position around its planet is a few seconds at most).
 */
export interface CircularOrbit {
  /** Orbital radius (AU). */
  radius: number;
  /** Orbital period (days). */
  periodDays: number;
  /** Angle at J2000 (deg). */
  phaseDeg: number;
}

/** Straight-line motion: position at a reference date plus constant velocity. */
export interface LinearTrajectory {
  /** Reference date (Unix ms). */
  epoch: number;
  /** Heliocentric ecliptic position at `epoch` (AU). */
  position: Vec3;
  /** Velocity (AU per Julian year). */
  velocity: Vec3;
}

export type Orbit =
  | { type: 'fixed' }
  | { type: 'keplerian'; elements: KeplerianElements }
  | { type: 'circular'; orbit: CircularOrbit }
  | { type: 'linear'; trajectory: LinearTrajectory };

export interface Body {
  id: BodyId;
  name: string;
  kind: BodyKind;
  /** For moons: the body they orbit. */
  parent?: BodyId;
  /** Whether the player can choose this as their home and it has a chat room. */
  inhabitable: boolean;
  orbit: Orbit;
}

const km = (value: number) => value / KM_PER_AU;

/**
 * Voyager 1, from JPL Horizons (heliocentric, ecliptic J2000) at 2027-01-01.
 * Its motion is almost exactly radial, so velocity is taken along the position
 * vector at its current speed of ~3.57 AU/yr.
 */
const VOYAGER1_EPOCH = Date.UTC(2027, 0, 1);
const VOYAGER1_POSITION: Vec3 = {
  x: -32.27297982113355,
  y: -137.5478303570665,
  z: 99.51762401924661,
};
const VOYAGER1_SPEED_AU_PER_YEAR = 3.57;
const VOYAGER1_DISTANCE = Math.hypot(VOYAGER1_POSITION.x, VOYAGER1_POSITION.y, VOYAGER1_POSITION.z);
const VOYAGER1_VELOCITY: Vec3 = {
  x: (VOYAGER1_POSITION.x / VOYAGER1_DISTANCE) * VOYAGER1_SPEED_AU_PER_YEAR,
  y: (VOYAGER1_POSITION.y / VOYAGER1_DISTANCE) * VOYAGER1_SPEED_AU_PER_YEAR,
  z: (VOYAGER1_POSITION.z / VOYAGER1_DISTANCE) * VOYAGER1_SPEED_AU_PER_YEAR,
};

export const BODIES: Record<BodyId, Body> = {
  sun: {
    id: 'sun',
    name: 'Sun',
    kind: 'star',
    inhabitable: false,
    orbit: { type: 'fixed' },
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    kind: 'planet',
    inhabitable: true,
    // Earth–Moon barycentre elements. Earth itself is ~4,700 km from the barycentre.
    orbit: {
      type: 'keplerian',
      elements: {
        a: [1.00000261, 0.00000562],
        e: [0.01671123, -0.00004392],
        I: [-0.00001531, -0.01294668],
        L: [100.46457166, 35999.37244981],
        varpi: [102.93768193, 0.32327364],
        Omega: [0.0, 0.0],
      },
    },
  },
  moon: {
    id: 'moon',
    name: 'Moon',
    kind: 'moon',
    parent: 'earth',
    inhabitable: true,
    orbit: { type: 'circular', orbit: { radius: km(384_400), periodDays: 27.321661, phaseDeg: 0 } },
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    kind: 'planet',
    inhabitable: true,
    orbit: {
      type: 'keplerian',
      elements: {
        a: [1.52371034, 0.00001847],
        e: [0.0933941, 0.00007882],
        I: [1.84969142, -0.00813131],
        L: [-4.55343205, 19140.30268499],
        varpi: [-23.94362959, 0.44441088],
        Omega: [49.55953891, -0.29257343],
      },
    },
  },
  jupiter: {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'planet',
    inhabitable: false,
    orbit: {
      type: 'keplerian',
      elements: {
        a: [5.202887, -0.00011607],
        e: [0.04838624, -0.00013253],
        I: [1.30439695, -0.00183714],
        L: [34.39644051, 3034.74612775],
        varpi: [14.72847983, 0.21252668],
        Omega: [100.47390909, 0.20469106],
      },
    },
  },
  europa: {
    id: 'europa',
    name: 'Europa',
    kind: 'moon',
    parent: 'jupiter',
    inhabitable: true,
    orbit: { type: 'circular', orbit: { radius: km(671_100), periodDays: 3.551181, phaseDeg: 0 } },
  },
  saturn: {
    id: 'saturn',
    name: 'Saturn',
    kind: 'planet',
    inhabitable: false,
    orbit: {
      type: 'keplerian',
      elements: {
        a: [9.53667594, -0.0012506],
        e: [0.05386179, -0.00050991],
        I: [2.48599187, 0.00193609],
        L: [49.95424423, 1222.49362201],
        varpi: [92.59887831, -0.41897216],
        Omega: [113.66242448, -0.28867794],
      },
    },
  },
  titan: {
    id: 'titan',
    name: 'Titan',
    kind: 'moon',
    parent: 'saturn',
    inhabitable: true,
    orbit: { type: 'circular', orbit: { radius: km(1_221_870), periodDays: 15.945, phaseDeg: 0 } },
  },
  voyager1: {
    id: 'voyager1',
    name: 'Voyager 1',
    kind: 'spacecraft',
    inhabitable: true,
    orbit: {
      type: 'linear',
      trajectory: { epoch: VOYAGER1_EPOCH, position: VOYAGER1_POSITION, velocity: VOYAGER1_VELOCITY },
    },
  },
};

/** Bodies that have a chat room and can be chosen as a home. */
export const INHABITABLE_BODY_IDS = BODY_IDS.filter((id) => BODIES[id].inhabitable);
