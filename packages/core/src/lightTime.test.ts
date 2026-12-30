import { describe, expect, it } from 'vitest';
import { INHABITABLE_BODY_IDS, type BodyId } from './bodies.js';
import { lightTime, visibleAt } from './lightTime.js';
import { distance } from './orbits.js';
import { LIGHT_MS_PER_AU, MS_PER_DAY } from './units.js';

const t = (iso: string) => Date.parse(iso);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Min and max one-way light time between two bodies, sampled daily over a span of years. */
function lightTimeRange(a: BodyId, b: BodyId, fromIso: string, years: number) {
  const start = t(fromIso);
  let min = Infinity;
  let max = -Infinity;
  for (let day = 0; day < years * 365.25; day++) {
    const lt = lightTime(a, b, start + day * MS_PER_DAY);
    min = Math.min(min, lt);
    max = Math.max(max, lt);
  }
  return { min, max };
}

describe('lightTime', () => {
  it('is zero from a body to itself', () => {
    expect(lightTime('mars', 'mars', t('2026-01-01T00:00Z'))).toBe(0);
  });

  it('is about 1.3 s between Earth and the Moon', () => {
    const lt = lightTime('earth', 'moon', t('2026-01-01T00:00Z'));
    expect(lt).toBeGreaterThan(1_200);
    expect(lt).toBeLessThan(1_350);
  });

  it('stays within ~3–22 min between Earth and Mars and covers most of that range', () => {
    // 2025–2033 covers several synodic periods (~2.1 years each).
    const { min, max } = lightTimeRange('earth', 'mars', '2025-01-01T00:00Z', 8);
    expect(min).toBeGreaterThan(3 * MINUTE);
    expect(min).toBeLessThan(5 * MINUTE);
    expect(max).toBeGreaterThan(20 * MINUTE);
    expect(max).toBeLessThan(22.5 * MINUTE);
  });

  it('stays within ~33–54 min between Earth and Europa', () => {
    const { min, max } = lightTimeRange('earth', 'europa', '2025-01-01T00:00Z', 12);
    expect(min).toBeGreaterThan(32 * MINUTE);
    expect(max).toBeLessThan(55 * MINUTE);
  });

  it('stays within ~67–92 min between Earth and Titan', () => {
    const { min, max } = lightTimeRange('earth', 'titan', '2025-01-01T00:00Z', 30);
    expect(min).toBeGreaterThan(66 * MINUTE);
    expect(max).toBeLessThan(93 * MINUTE);
  });

  it('is about a light-day from Earth to Voyager 1 at the start of 2027', () => {
    const lt = lightTime('earth', 'voyager1', t('2027-01-01T00:00Z'));
    expect(lt).toBeGreaterThan(23 * HOUR);
    expect(lt).toBeLessThan(25 * HOUR);
  });

  it('accounts for the receiver moving during transit', () => {
    // Signal leaves Earth at t and must meet Mars at t + lt.
    const sentAt = t('2026-06-01T00:00Z');
    const lt = lightTime('earth', 'mars', sentAt);
    const naive = distance('earth', 'mars', sentAt) * LIGHT_MS_PER_AU;
    expect(lt).not.toBe(naive);
    expect(Math.abs(lt - naive)).toBeLessThan(MINUTE);
  });
});

describe('visibleAt', () => {
  const sentAt = t('2026-06-01T00:00Z');

  it('has an entry for every inhabitable body and none for the others', () => {
    const v = visibleAt('mars', sentAt);
    expect(Object.keys(v).sort()).toEqual([...INHABITABLE_BODY_IDS].sort());
  });

  it('is immediate at the origin and later everywhere else', () => {
    const v = visibleAt('mars', sentAt);
    expect(v.mars).toBe(sentAt);
    for (const id of INHABITABLE_BODY_IDS) {
      if (id !== 'mars') expect(v[id]).toBeGreaterThan(sentAt);
    }
  });

  it('reaches places in order of distance: Moon soon after Earth, Voyager last', () => {
    const v = visibleAt('earth', sentAt);
    expect(v.moon! - sentAt).toBeLessThan(2_000);
    expect(v.mars!).toBeLessThan(v.europa!);
    expect(v.europa!).toBeLessThan(v.titan!);
    expect(v.titan!).toBeLessThan(v.voyager1!);
  });
});
