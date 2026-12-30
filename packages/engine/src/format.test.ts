import { describe, expect, it } from 'vitest';
import { formatDuration } from './format.js';

describe('formatDuration', () => {
  it.each([
    [1_280, '1.3 seconds'],
    [45_000, '45 seconds'],
    [60_000, '1 minute'],
    [7.7 * 60_000, '8 minutes'],
    [3_600_000, '1 hour'],
    [72 * 60_000, '1 hour 12 minutes'],
    [24 * 3_600_000, '24 hours'],
    [51 * 3_600_000, '2 days 3 hours'],
  ])('%d ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
