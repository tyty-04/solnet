import { describe, expect, it } from 'vitest';
import { distance, position, solveKepler } from './orbits.js';
import { length, sub, type Vec3 } from './units.js';

/** Reference vectors from JPL Horizons (ecliptic J2000, AU, no light-time correction). */
const HORIZONS = {
  // 2026-06-01 00:00 TDB, heliocentric
  earth20260601: { x: -0.3439010113660863, y: -0.9537778941446137, z: 0.00006197091918922319 },
  mars20260601: { x: 1.343804537469217, y: 0.4324043774346119, z: -0.02388933056034238 },
  // geocentric ranges
  marsRange20250112: 0.642318231053243,
  saturnRange20260601: 9.965059966433543,
  // 2027-01-01 00:00 TDB, heliocentric
  voyager1Range20270101: 172.8140860951669,
};

const t = (iso: string) => Date.parse(iso);
const separation = (a: Vec3, b: Vec3) => length(sub(a, b));

describe('solveKepler', () => {
  it('satisfies M = E − e·sin(E)', () => {
    for (const e of [0, 0.0167, 0.0934, 0.5, 0.9]) {
      for (const M of [-3, -1, 0, 0.5, 2, 3.1]) {
        const E = solveKepler(M, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(M, 10);
      }
    }
  });
});

describe('position', () => {
  it('puts the Sun at the origin', () => {
    expect(position('sun', t('2026-06-01T00:00Z'))).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('matches Horizons for Earth on 2026-06-01', () => {
    expect(separation(position('earth', t('2026-06-01T00:00Z')), HORIZONS.earth20260601)).toBeLessThan(0.001);
  });

  it('matches Horizons for Mars on 2026-06-01', () => {
    expect(separation(position('mars', t('2026-06-01T00:00Z')), HORIZONS.mars20260601)).toBeLessThan(0.002);
  });

  it('keeps moons at their orbital radius from the parent', () => {
    const at = t('2026-03-15T00:00Z');
    expect(distance('moon', 'earth', at) * 149_597_870.7).toBeCloseTo(384_400, 0);
    expect(distance('europa', 'jupiter', at) * 149_597_870.7).toBeCloseTo(671_100, 0);
    expect(distance('titan', 'saturn', at) * 149_597_870.7).toBeCloseTo(1_221_870, 0);
  });
});

describe('distance', () => {
  it('matches the Horizons Earth–Mars range at the 2025 close approach to within 1%', () => {
    const d = distance('earth', 'mars', t('2025-01-12T00:00Z'));
    expect(Math.abs(d / HORIZONS.marsRange20250112 - 1)).toBeLessThan(0.01);
  });

  it('matches the Horizons Earth–Saturn range on 2026-06-01 to within 1%', () => {
    const d = distance('earth', 'saturn', t('2026-06-01T00:00Z'));
    expect(Math.abs(d / HORIZONS.saturnRange20260601 - 1)).toBeLessThan(0.01);
  });

  it('matches the Horizons Sun–Voyager 1 range on 2027-01-01', () => {
    const d = distance('sun', 'voyager1', t('2027-01-01T00:00Z'));
    expect(Math.abs(d / HORIZONS.voyager1Range20270101 - 1)).toBeLessThan(0.001);
  });
});
