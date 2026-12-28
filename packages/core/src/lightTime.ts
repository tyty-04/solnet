import type { BodyId } from './bodies.js';
import type { SimTime } from './units.js';

/**
 * One-way light travel time, in ms, for a signal leaving `from` at `sentAt`
 * and arriving at `to`. Accounts for `to` moving while the signal is in flight
 * (fixed-point iteration; converges in 2–3 steps).
 */
export function lightTime(_from: BodyId, _to: BodyId, _sentAt: SimTime): number {
  throw new Error('Not implemented (M1): lightTime()');
}

/**
 * For a message sent from `origin` at `sentAt`, the sim time at which it
 * becomes visible at every body. The origin sees it immediately.
 * This is the core model; see docs/PLAN.md §3.
 */
export function visibleAt(_origin: BodyId, _sentAt: SimTime): Partial<Record<BodyId, SimTime>> {
  throw new Error('Not implemented (M1): visibleAt()');
}
