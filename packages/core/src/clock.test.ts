import { describe, expect, it } from 'vitest';
import { createClock, pause, simNow, withScale } from './clock.js';

const SIM_START = Date.parse('2026-12-30T00:00Z');
const REAL_START = 1_000_000;

describe('clock', () => {
  it('advances at the given scale', () => {
    const clock = createClock(SIM_START, REAL_START, 60);
    expect(simNow(clock, REAL_START)).toBe(SIM_START);
    expect(simNow(clock, REAL_START + 1_000)).toBe(SIM_START + 60_000);
  });

  it('re-anchors on a scale change so time is continuous', () => {
    const clock = createClock(SIM_START, REAL_START, 60);
    const changedAt = REAL_START + 10_000;
    const before = simNow(clock, changedAt);
    const faster = withScale(clock, 3600, changedAt);
    expect(simNow(faster, changedAt)).toBe(before);
    expect(simNow(faster, changedAt + 1_000)).toBe(before + 3_600_000);
  });

  it('stops when paused and resumes from the same moment', () => {
    const clock = createClock(SIM_START, REAL_START, 600);
    const pausedAt = REAL_START + 5_000;
    const paused = pause(clock, pausedAt);
    const frozen = simNow(paused, pausedAt);
    expect(simNow(paused, pausedAt + 60_000)).toBe(frozen);

    const resumed = withScale(paused, 1, pausedAt + 60_000);
    expect(simNow(resumed, pausedAt + 61_000)).toBe(frozen + 1_000);
  });

  it('rejects negative or non-finite scales', () => {
    const clock = createClock(SIM_START, REAL_START);
    expect(() => withScale(clock, -1, REAL_START)).toThrow();
    expect(() => withScale(clock, Number.NaN, REAL_START)).toThrow();
  });
});
