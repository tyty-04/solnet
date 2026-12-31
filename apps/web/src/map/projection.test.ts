import { INHABITABLE_BODY_IDS, visibleAt, type BodyId } from '@solnet/core';
import type { ChatMessage } from '@solnet/engine';
import { describe, expect, it } from 'vitest';
import { orbitPath, packetFor, project } from './projection';

const T = Date.parse('2027-01-01T00:00Z');
const R = 400;
const dist = (p: { x: number; y: number }, q = { x: 0, y: 0 }) => Math.hypot(p.x - q.x, p.y - q.y);

function message(origin: BodyId, room: BodyId, sentAt = T): ChatMessage {
  return {
    id: 'm1',
    room,
    origin,
    author: 'Test',
    authorId: 'test',
    authorKind: 'npc',
    text: 'hello',
    sentAt,
    visibleAt: visibleAt(origin, sentAt),
    chainDepth: 0,
  };
}

describe('project', () => {
  it('puts the Sun in the middle and keeps planets in order of distance', () => {
    expect(project('sun', T, R)).toEqual({ x: 0, y: 0 });
    const order: BodyId[] = ['earth', 'mars', 'jupiter', 'saturn', 'voyager1'];
    const radii = order.map((b) => dist(project(b, T, R)));
    for (let i = 1; i < radii.length; i++) expect(radii[i]).toBeGreaterThan(radii[i - 1]!);
  });

  it('keeps everything inside the map', () => {
    for (const id of INHABITABLE_BODY_IDS) expect(dist(project(id, T, R))).toBeLessThan(R);
  });

  it('draws moons close to their planet', () => {
    expect(dist(project('moon', T, R), project('earth', T, R))).toBeCloseTo(0.04 * R, 6);
    expect(dist(project('titan', T, R), project('saturn', T, R))).toBeCloseTo(0.05 * R, 6);
  });

  it('closes each planet orbit after one period', () => {
    const path = orbitPath('mars', R);
    expect(dist(path[0]!, path.at(-1)!)).toBeLessThan(0.01 * R);
  });
});

describe('packetFor', () => {
  it('travels from origin to the room and lands exactly when the message arrives there', () => {
    const m = message('earth', 'mars');
    const arrival = m.visibleAt.mars!;

    const start = packetFor(m, T, R)!;
    expect(start.progress).toBe(0);
    expect(dist(start.at, project('earth', T, R))).toBeLessThan(1e-9);

    const almost = packetFor(m, arrival - 1, R)!;
    expect(almost.progress).toBeGreaterThan(0.99);
    expect(dist(almost.at, project('mars', arrival, R))).toBeLessThan(0.01);

    expect(packetFor(m, arrival, R)).toBeNull();
  });

  it('shows nothing for messages that stay where they were posted', () => {
    expect(packetFor(message('mars', 'mars'), T + 1000, R)).toBeNull();
  });
});
