import { accumulateDayParts } from './reports.service';

describe('station-local utilization dayparts', () => {
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });

  it('splits a session across a local daypart boundary', () => {
    // 05:30–06:30 IST crosses from Night to Morning.
    const result = accumulateDayParts(new Date('2026-11-29T00:00:00Z').getTime(), new Date('2026-11-29T01:00:00Z').getTime(), formatter);
    expect(result.NIGHT).toBe(30);
    expect(result.MORNING).toBe(30);
    expect(result.AFTERNOON).toBe(0);
    expect(result.EVENING).toBe(0);
  });

  it('classifies a full local hour into the matching daypart', () => {
    // 18:00–19:00 IST is 12:30–13:30 UTC.
    const result = accumulateDayParts(new Date('2026-11-29T12:30:00Z').getTime(), new Date('2026-11-29T13:30:00Z').getTime(), formatter);
    expect(result.EVENING).toBe(60);
    expect(result.NIGHT + result.MORNING + result.AFTERNOON).toBe(0);
  });
});
