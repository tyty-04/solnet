import type { RealTime, SimTime } from './units.js';

/**
 * The simulation clock. The UI computes `simNow` from this every frame.
 * See docs/PLAN.md §3.1.
 */
export interface ClockState {
  /** Sim time at the moment the clock was last anchored. */
  epochSimTime: SimTime;
  /** Wall-clock time at that same moment. */
  epochRealTime: RealTime;
  /** Sim seconds per real second (0 = paused, 1 = real time, 3600 = one sim hour per second). */
  scale: number;
}

/** Time-scale presets offered in the UI. 0 means paused. */
export const TIME_SCALES = [0, 1, 60, 600, 3600, 86400] as const;

/** A clock that starts at `simStart` and runs at `scale` from `realNow`. */
export function createClock(simStart: SimTime, realNow: RealTime, scale = 1): ClockState {
  return { epochSimTime: simStart, epochRealTime: realNow, scale: checkScale(scale) };
}

/** Current sim time for a given clock state. */
export function simNow(clock: ClockState, realNow: RealTime): SimTime {
  return clock.epochSimTime + (realNow - clock.epochRealTime) * clock.scale;
}

/** Re-anchor the clock at `realNow` with a new scale, so time never jumps backwards. */
export function withScale(clock: ClockState, scale: number, realNow: RealTime): ClockState {
  return { epochSimTime: simNow(clock, realNow), epochRealTime: realNow, scale: checkScale(scale) };
}

/** Stop the clock at the current sim time. */
export function pause(clock: ClockState, realNow: RealTime): ClockState {
  return withScale(clock, 0, realNow);
}

function checkScale(scale: number): number {
  if (!Number.isFinite(scale) || scale < 0) throw new Error(`Invalid time scale: ${scale}`);
  return scale;
}
