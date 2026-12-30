/** Shared units and physical constants. All simulation times are Unix milliseconds (sim time). */

/** Simulation timestamp, in milliseconds since the Unix epoch, in *simulated* time. */
export type SimTime = number;

/** Wall-clock timestamp, in milliseconds since the Unix epoch. */
export type RealTime = number;

/** Heliocentric ecliptic position (J2000 ecliptic and equinox), in astronomical units. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Light travel time across 1 AU, in seconds. */
export const LIGHT_SECONDS_PER_AU = 499.004784;

/** Light travel time across 1 AU, in milliseconds. */
export const LIGHT_MS_PER_AU = LIGHT_SECONDS_PER_AU * 1000;

/** Kilometres per astronomical unit. */
export const KM_PER_AU = 149_597_870.7;

export const MS_PER_DAY = 86_400_000;

/** Julian year (365.25 days), in milliseconds. */
export const MS_PER_JULIAN_YEAR = 365.25 * MS_PER_DAY;

/** Julian century (36525 days), in milliseconds. */
export const MS_PER_JULIAN_CENTURY = 36_525 * MS_PER_DAY;

/**
 * The J2000.0 epoch (2000-01-01 12:00 TT) as Unix ms. Treated as 12:00 UTC: the
 * ~64 s difference between TT and UTC is far below the simulation's precision.
 */
export const J2000: SimTime = Date.UTC(2000, 0, 1, 12, 0, 0);

export const DEG = Math.PI / 180;

export function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function scale(v: Vec3, k: number): Vec3 {
  return { x: v.x * k, y: v.y * k, z: v.z * k };
}

export function length(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}
