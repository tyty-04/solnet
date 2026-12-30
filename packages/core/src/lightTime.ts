import { INHABITABLE_BODY_IDS, type BodyId } from './bodies.js';
import { position } from './orbits.js';
import { LIGHT_MS_PER_AU, length, sub, type SimTime } from './units.js';

/** Fixed-point iterations for the receiver's motion. Converges to sub-ms in 2–3. */
const LIGHT_TIME_ITERATIONS = 4;

/**
 * One-way light travel time, in ms, for a signal leaving `from` at `sentAt`
 * and arriving at `to`. Accounts for `to` moving while the signal is in flight.
 */
export function lightTime(from: BodyId, to: BodyId, sentAt: SimTime): number {
  if (from === to) return 0;
  const source = position(from, sentAt);
  let travel = length(sub(position(to, sentAt), source)) * LIGHT_MS_PER_AU;
  for (let i = 0; i < LIGHT_TIME_ITERATIONS; i++) {
    travel = length(sub(position(to, sentAt + travel), source)) * LIGHT_MS_PER_AU;
  }
  return travel;
}

/**
 * For a message sent from `origin` at `sentAt`, the sim time at which it
 * becomes visible at every inhabitable body. The origin sees it immediately.
 * This is the core model; see docs/PLAN.md §2.
 */
export function visibleAt(origin: BodyId, sentAt: SimTime): Partial<Record<BodyId, SimTime>> {
  const result: Partial<Record<BodyId, SimTime>> = {};
  for (const id of INHABITABLE_BODY_IDS) {
    result[id] = sentAt + lightTime(origin, id, sentAt);
  }
  return result;
}
