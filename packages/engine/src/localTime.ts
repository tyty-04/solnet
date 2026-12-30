import type { SimTime } from '@solnet/core';
import type { Resident } from './residents.js';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** Mars solar day (sol) in Earth days. */
const SOL_IN_DAYS = 1.0274912517;
/** Jezero crater, longitude east (degrees). Home of the Mars settlement. */
const JEZERO_LONGITUDE_EAST = 77.45;
/** TT − UTC in ms (37 leap seconds + 32.184 s). */
const TT_MINUS_UTC_MS = 69_184;

/** A clock that people at a location live by. */
export interface LocalClock {
  /** Length of a local day in ms. */
  dayLengthMs: number;
  /** Local hour of day in [0, 24) at simulation time `t` (on Mars, "Mars hours" of 1/24 sol). */
  hourAt(t: SimTime): number;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A 24-hour clock at a fixed offset from UTC. */
export function utcClock(offsetHours = 0): LocalClock {
  return { dayLengthMs: MS_PER_DAY, hourAt: (t) => mod(t / MS_PER_HOUR + offsetHours, 24) };
}

/**
 * Local mean solar time on Mars, from Mars Coordinated Time (MTC):
 * MSD = (JD_TT − 2405522.0028779) / 1.0274912517.
 */
export function marsClock(longitudeEast: number): LocalClock {
  return {
    dayLengthMs: SOL_IN_DAYS * MS_PER_DAY,
    hourAt(t) {
      const jdTT = (t + TT_MINUS_UTC_MS) / MS_PER_DAY + 2440587.5;
      const msd = (jdTT - 2405522.0028779) / SOL_IN_DAYS;
      return mod(24 * msd + longitudeEast / 15, 24);
    },
  };
}

/**
 * The clock a resident lives by. Earth residents use their own time zone; Mars
 * uses local solar time at Jezero; the Moon, Europa and Titan have days far too
 * long to live by, so their stations keep a 24-hour clock on UTC.
 */
export function clockFor(resident: Resident): LocalClock {
  if (resident.location === 'mars') return marsClock(JEZERO_LONGITUDE_EAST);
  return utcClock(resident.utcOffsetHours ?? 0);
}

export function isAwake(resident: Resident, t: SimTime): boolean {
  if (!resident.awake) return true;
  const [start, end] = resident.awake;
  const h = clockFor(resident).hourAt(t);
  return start < end ? h >= start && h < end : h >= start || h < end;
}

/** `t` if the resident is awake then, otherwise the time they next wake up. */
export function nextWake(resident: Resident, t: SimTime): SimTime {
  if (!resident.awake || isAwake(resident, t)) return t;
  const clock = clockFor(resident);
  const hoursUntil = mod(resident.awake[0] - clock.hourAt(t), 24);
  // Round up by a millisecond so the result is safely inside the waking window.
  return t + Math.ceil((hoursUntil * clock.dayLengthMs) / 24) + 1;
}

/** Local time as "HH:MM". */
export function formatLocalTime(resident: Resident, t: SimTime): string {
  // Small epsilon so floating-point error doesn't turn 21:05 into 21:04.
  const minutes = Math.floor(clockFor(resident).hourAt(t) * 60 + 1e-6) % (24 * 60);
  const hh = Math.floor(minutes / 60);
  const mm = minutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
