import { BODIES, J2000, position, type BodyId, type SimTime } from '@solnet/core';
import type { ChatMessage } from '@solnet/engine';

/**
 * Projection from heliocentric ecliptic coordinates to a top-down map.
 *
 * Real distances span 0.003 AU (Earth–Moon) to 170+ AU (Voyager 1), so the map
 * keeps every body's true direction from the Sun but compresses distance:
 * - Planets: radius grows with log(r) between INNER_AU and OUTER_AU, which spreads
 *   the inner planets apart while Saturn's orbit still nearly fills the map.
 * - Moons: drawn a fixed distance from their planet, in their true direction.
 * - Voyager 1: pinned near the edge, in its true direction.
 *
 * Coordinates are relative to the map centre, in the same units as `radius`
 * (half the map's size), with y pointing down as on a canvas.
 */

export interface Point {
  x: number;
  y: number;
}

/** Distance (AU) that maps to PLANET_EDGE of the radius: a bit beyond Saturn's aphelion. */
const OUTER_AU = 10.1;
/** Distance (AU) that maps to the centre. Everything simulated is well outside it. */
const INNER_AU = 0.3;
const PLANET_EDGE = 0.82;
const VOYAGER_EDGE = 0.93;

/** Moon distance from its planet on the map, as a fraction of the map radius. */
const MOON_OFFSET: Partial<Record<BodyId, number>> = {
  moon: 0.04,
  europa: 0.045,
  titan: 0.05,
};

const ORBIT_PERIOD_DAYS: Partial<Record<BodyId, number>> = {
  earth: 365.256,
  mars: 686.98,
  jupiter: 4332.59,
  saturn: 10759.22,
};

/** Map distance from the centre for a heliocentric distance in AU, as a fraction of the radius. */
export function radialScale(au: number): number {
  const f = Math.log(Math.max(au, INNER_AU) / INNER_AU) / Math.log(OUTER_AU / INNER_AU);
  return PLANET_EDGE * f;
}

export function project(body: BodyId, t: SimTime, radius: number): Point {
  if (body === 'sun') return { x: 0, y: 0 };
  const { parent, kind } = BODIES[body];

  if (kind === 'moon' && parent) {
    const base = project(parent, t, radius);
    const p = position(body, t);
    const q = position(parent, t);
    const angle = Math.atan2(p.y - q.y, p.x - q.x);
    const offset = (MOON_OFFSET[body] ?? 0.04) * radius;
    return { x: base.x + Math.cos(angle) * offset, y: base.y - Math.sin(angle) * offset };
  }

  const p = position(body, t);
  const r = Math.hypot(p.x, p.y);
  if (r === 0) return { x: 0, y: 0 };
  const scaled = (kind === 'spacecraft' ? VOYAGER_EDGE : radialScale(r)) * radius;
  return { x: (p.x / r) * scaled, y: -(p.y / r) * scaled };
}

/** A planet's orbit as a closed path of points on the map (one full period from J2000). */
export function orbitPath(body: BodyId, radius: number, samples = 180): Point[] {
  const periodDays = ORBIT_PERIOD_DAYS[body];
  if (!periodDays) return [];
  const step = (periodDays * 86_400_000) / samples;
  return Array.from({ length: samples + 1 }, (_, i) => project(body, J2000 + i * step, radius));
}

export function hasOrbitPath(body: BodyId): boolean {
  return ORBIT_PERIOD_DAYS[body] !== undefined;
}

export interface Packet {
  message: ChatMessage;
  to: BodyId;
  /** 0 at departure, 1 on arrival. */
  progress: number;
  at: Point;
  from: Point;
  dest: Point;
}

/**
 * Where a message in flight is on the map: travelling from its origin (where it
 * was sent from, at send time) to the location of its room (where that location
 * will be when it arrives). Null if it isn't in flight at `t`, or stays local.
 */
export function packetFor(message: ChatMessage, t: SimTime, radius: number): Packet | null {
  const to = message.room;
  if (message.origin === to) return null;
  const arrival = message.visibleAt[to];
  if (arrival === undefined || t < message.sentAt || t >= arrival) return null;
  const progress = (t - message.sentAt) / (arrival - message.sentAt);
  const from = project(message.origin, message.sentAt, radius);
  const dest = project(to, arrival, radius);
  return {
    message,
    to,
    progress,
    from,
    dest,
    at: { x: from.x + (dest.x - from.x) * progress, y: from.y + (dest.y - from.y) * progress },
  };
}
