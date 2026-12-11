import { isWithinStationHours } from './station-hours';

describe('station operating hours', () => {
  it('accepts a booking fully inside daytime hours in the station timezone', () => {
    expect(isWithinStationHours(
      new Date('2026-11-30T04:30:00.000Z'),
      new Date('2026-11-30T05:00:00.000Z'),
      { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' },
    )).toBe(true);
  });

  it('rejects bookings that begin before opening or finish after closing', () => {
    const hours = { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' };
    expect(isWithinStationHours(new Date('2026-11-30T03:29:00.000Z'), new Date('2026-11-30T03:50:00.000Z'), hours)).toBe(false);
    expect(isWithinStationHours(new Date('2026-11-30T12:30:00.000Z'), new Date('2026-11-30T13:00:00.000Z'), hours)).toBe(false);
  });

  it('supports an overnight interval across local midnight', () => {
    expect(isWithinStationHours(
      new Date('2026-11-30T17:00:00.000Z'),
      new Date('2026-11-30T19:00:00.000Z'),
      { openingTime: '22:00', closingTime: '06:00', timeZone: 'Asia/Kolkata' },
    )).toBe(true);
  });

  it('supports the early-morning tail of an overnight interval', () => {
    expect(isWithinStationHours(
      new Date('2026-11-30T00:00:00.000Z'),
      new Date('2026-11-30T00:30:00.000Z'),
      { openingTime: '22:00', closingTime: '06:00', timeZone: 'Asia/Kolkata' },
    )).toBe(true);
  });

  it('treats identical opening and closing times as 24-hour operation', () => {
    expect(isWithinStationHours(
      new Date('2026-11-30T23:45:00.000Z'),
      new Date('2026-12-01T00:15:00.000Z'),
      { openingTime: '00:00', closingTime: '00:00', timeZone: 'Asia/Kolkata' },
    )).toBe(true);
  });

  it('allows a booking to finish exactly at closing time', () => {
    expect(isWithinStationHours(
      new Date('2026-11-30T12:00:00.000Z'),
      new Date('2026-11-30T12:30:00.000Z'),
      { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' },
    )).toBe(true);
  });

});
