/**
 * Bodies in the v1 simulation.
 *
 * Jupiter and Saturn aren't inhabitable, but they're needed as parents for
 * Europa and Titan and are drawn on the map. Orbital data is filled in
 * during M1 (see docs/PLAN.md §6).
 */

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

export interface Body {
  id: BodyId;
  name: string;
  kind: BodyKind;
  /** For moons: the body they orbit. */
  parent?: BodyId;
  /** Whether users can choose this as their home and it has a chat room. */
  inhabitable: boolean;
}

export const BODIES: Record<BodyId, Body> = {
  sun: { id: 'sun', name: 'Sun', kind: 'star', inhabitable: false },
  earth: { id: 'earth', name: 'Earth', kind: 'planet', inhabitable: true },
  moon: { id: 'moon', name: 'Moon', kind: 'moon', parent: 'earth', inhabitable: true },
  mars: { id: 'mars', name: 'Mars', kind: 'planet', inhabitable: true },
  jupiter: { id: 'jupiter', name: 'Jupiter', kind: 'planet', inhabitable: false },
  europa: { id: 'europa', name: 'Europa', kind: 'moon', parent: 'jupiter', inhabitable: true },
  saturn: { id: 'saturn', name: 'Saturn', kind: 'planet', inhabitable: false },
  titan: { id: 'titan', name: 'Titan', kind: 'moon', parent: 'saturn', inhabitable: true },
  voyager1: { id: 'voyager1', name: 'Voyager 1', kind: 'spacecraft', inhabitable: true },
};

/** Bodies that have a chat room and can be chosen as a home. */
export const INHABITABLE_BODY_IDS = BODY_IDS.filter((id) => BODIES[id].inhabitable);
