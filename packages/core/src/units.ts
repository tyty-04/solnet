/** Shared units and physical constants. All simulation times are Unix milliseconds (sim time). */

/** Simulation timestamp, in milliseconds since the Unix epoch, in *simulated* time. */
export type SimTime = number;

/** Wall-clock timestamp, in milliseconds since the Unix epoch. */
export type RealTime = number;

/** Heliocentric ecliptic position, in astronomical units. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Light travel time across 1 AU, in seconds. */
export const LIGHT_SECONDS_PER_AU = 499.004784;
