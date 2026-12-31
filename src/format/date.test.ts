import { describe, expect, it } from 'vitest';
import { formatDate, formatDuration, isoDay, monthSoFar } from './date';

describe('dates', () => {
  it('formats times as UTC dates', () => {
    expect(formatDate('2026-12-31T23:30:00Z')).toBe('31 Dec 2026');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('not a date', 'n/a')).toBe('n/a');
  });

  it.each([
    ['2026-12-23T05:00:00Z', '2026-12-23T05:00:00.2Z', '0 s'],
    ['2026-12-23T05:00:00Z', '2026-12-23T05:02:05Z', '2 min 5 s'],
    ['2026-12-23T05:00:00Z', '2026-12-23T06:00:09Z', '1 h'],
    ['2026-12-23T05:00:00Z', '2026-12-25T09:30:00Z', '2 d 4 h'],
    ['2026-12-23T05:00:00Z', null, '—'],
    [null, '2026-12-23T05:00:00Z', '—'],
  ])('says how long it took from %s to %s', (from, to, said) => {
    expect(formatDuration(from, to)).toBe(said);
  });

  it('gives the month so far in UTC', () => {
    expect(isoDay(new Date('2026-12-23T05:00:00Z'))).toBe('2026-12-23');
    expect(monthSoFar(new Date('2026-12-23T05:00:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-23' });
  });
});
