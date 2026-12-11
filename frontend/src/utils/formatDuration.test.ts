import { describe, expect, it } from 'vitest';
import { formatDuration } from './formatDuration';

describe('formatDuration', () => {
  it('formats durations shorter than an hour', () => {
    expect(formatDuration('2026-11-30T10:00:00.000Z', '2026-11-30T10:42:00.000Z')).toBe('42 min');
  });

  it('formats exact hours without a zero-minute suffix', () => {
    expect(formatDuration('2026-11-30T10:00:00.000Z', '2026-11-30T12:00:00.000Z')).toBe('2 hr');
  });

  it('formats hours and remaining minutes', () => {
    expect(formatDuration('2026-11-30T10:00:00.000Z', '2026-11-30T11:25:00.000Z')).toBe('1 hr 25 min');
  });

  it('returns a placeholder for invalid or reversed timestamps', () => {
    expect(formatDuration('invalid', '2026-11-30T11:00:00.000Z')).toBe('—');
    expect(formatDuration('2026-11-30T11:00:00.000Z', '2026-11-30T10:00:00.000Z')).toBe('—');
  });
});
