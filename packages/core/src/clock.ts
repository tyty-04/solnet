import type { RealTime, SimTime } from './units.js';

/**
 * Server-authoritative simulation clock. Clients receive this state and compute
 * `simNow` locally every frame. See docs/PLAN.md §5.
 */
export interface ClockState {
  /** Sim time at the moment the clock was last anchored. */
  epochSimTime: SimTime;
  /** Wall-clock time at that same moment. */
  epochRealTime: RealTime;
  /** Sim seconds per real second (1 = real time, 3600 = one sim hour per second). */
  scale: number;
}

/** Current sim time for a given clock state. */
export function simNow(_clock: ClockState, _realNow: RealTime): SimTime {
  throw new Error('Not implemented (M1): simNow()');
}

/** Re-anchor the clock at `realNow` with a new scale, so time never jumps backwards. */
export function withScale(_clock: ClockState, _scale: number, _realNow: RealTime): ClockState {
  throw new Error('Not implemented (M1): withScale()');
}
