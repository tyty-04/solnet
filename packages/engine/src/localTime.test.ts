import { describe, expect, it } from 'vitest';
import { clockFor, formatLocalTime, isAwake, marsClock, nextWake, utcClock } from './localTime.js';
import { RESIDENTS, type Resident } from './residents.js';

const HOUR = 3_600_000;
const t = (iso: string) => Date.parse(iso);

const resident = (over: Partial<Resident>): Resident => ({
  id: 'test',
  name: 'Test Person',
  location: 'earth',
  role: 'tester',
  ambientMeanHours: 6,
  replyDelayMinutes: [1, 2],
  lines: { ambient: ['hi'] },
  ...over,
});

describe('clocks', () => {
  it('reads UTC with an offset', () => {
    expect(utcClock(0).hourAt(t('2027-01-01T06:30Z'))).toBeCloseTo(6.5);
    expect(utcClock(-8).hourAt(t('2027-01-01T06:30Z'))).toBeCloseTo(22.5);
  });

  it('matches the published Mars Coordinated Time reference (MSD 44795.9998 at 2000-01-06 00:00 UTC)', () => {
    expect(marsClock(0).hourAt(t('2000-01-06T00:00Z'))).toBeCloseTo(0.9998 * 24, 1);
  });

  it('repeats every sol on Mars, not every Earth day', () => {
    const clock = marsClock(77.45);
    const start = t('2027-01-01T00:00Z');
    expect(clock.hourAt(start + clock.dayLengthMs)).toBeCloseTo(clock.hourAt(start), 6);
    expect(Math.abs(clock.hourAt(start + 24 * HOUR) - clock.hourAt(start))).toBeGreaterThan(0.5);
  });

  it('formats local time', () => {
    expect(formatLocalTime(resident({ utcOffsetHours: -6 }), t('2027-01-01T03:05Z'))).toBe('21:05');
  });
});

describe('waking hours', () => {
  it('handles windows that wrap past midnight', () => {
    const night = resident({ awake: [18, 10] });
    expect(isAwake(night, t('2027-01-01T23:00Z'))).toBe(true);
    expect(isAwake(night, t('2027-01-01T05:00Z'))).toBe(true);
    expect(isAwake(night, t('2027-01-01T14:00Z'))).toBe(false);
  });

  it('finds the next wake-up time', () => {
    const day = resident({ awake: [8, 22] });
    const asleepAt = t('2027-01-01T03:00Z');
    const wake = nextWake(day, asleepAt);
    expect(isAwake(day, wake)).toBe(true);
    expect(wake - asleepAt).toBeCloseTo(5 * HOUR, -2);
    expect(nextWake(day, t('2027-01-01T12:00Z'))).toBe(t('2027-01-01T12:00Z'));
  });

  it('finds the next wake-up on the Mars clock', () => {
    const martian = resident({ location: 'mars', awake: [6, 22] });
    const clock = clockFor(martian);
    for (let h = 0; h < 48; h++) {
      const at = t('2027-01-01T00:00Z') + h * HOUR;
      const wake = nextWake(martian, at);
      expect(isAwake(martian, wake)).toBe(true);
      expect(wake - at).toBeLessThan(clock.dayLengthMs);
    }
  });

  it('always has someone awake at every settlement', () => {
    const settlements = [...new Set(RESIDENTS.map((r) => r.location))];
    const start = t('2027-01-01T00:00Z');
    for (const location of settlements) {
      const here = RESIDENTS.filter((r) => r.location === location);
      for (let m = 0; m < 3 * 24 * 60; m += 10) {
        const at = start + m * 60_000;
        expect(here.some((r) => isAwake(r, at)), `${location} at +${m} min`).toBe(true);
      }
    }
  });
});
