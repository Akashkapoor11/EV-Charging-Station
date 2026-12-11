import { describe, expect, it } from 'vitest';
import { countUpcomingConfirmedBookings, isChargerAvailableForWalkIn, isChargerSelectableForBooking } from './bookingDisplay';

describe('charger selection for future bookings', () => {
  it('allows a reserved charger to be considered for a different future slot', () => {
    expect(isChargerSelectableForBooking({ status: 'RESERVED' })).toBe(true);
    expect(isChargerSelectableForBooking({ status: 'AVAILABLE', effectiveStatus: 'RESERVED' })).toBe(true);
  });

  it('excludes currently charging, faulty, maintained and physically connected chargers', () => {
    expect(isChargerSelectableForBooking({ status: 'CHARGING' })).toBe(false);
    expect(isChargerSelectableForBooking({ status: 'FAULTY' })).toBe(false);
    expect(isChargerSelectableForBooking({ status: 'UNDER_MAINTENANCE' })).toBe(false);
    expect(isChargerSelectableForBooking({ status: 'RESERVED', hasConnectedSession: true })).toBe(false);
  });
});

describe('walk-in charger availability', () => {
  it('requires a charger to be free now', () => {
    expect(isChargerAvailableForWalkIn({ status: 'AVAILABLE' })).toBe(true);
    expect(isChargerAvailableForWalkIn({ status: 'RESERVED' })).toBe(false);
    expect(isChargerAvailableForWalkIn({ status: 'AVAILABLE', effectiveStatus: 'RESERVED' })).toBe(false);
  });

  it('does not allow a charger with a connected session even if its status is stale', () => {
    expect(isChargerAvailableForWalkIn({ status: 'AVAILABLE', hasConnectedSession: true })).toBe(false);
  });
});

describe('upcoming booking count', () => {
  const now = new Date('2026-11-30T10:00:00.000Z');

  it('counts only confirmed bookings whose start is in the future', () => {
    expect(countUpcomingConfirmedBookings([
      { status: 'CONFIRMED', startAt: '2026-11-30T10:01:00.000Z' },
      { status: 'CONFIRMED', startAt: '2026-11-30T09:30:00.000Z' },
      { status: 'CANCELLED', startAt: '2026-11-30T11:00:00.000Z' },
      { status: 'NO_SHOW', startAt: '2026-11-30T12:00:00.000Z' },
    ], now)).toBe(1);
  });

  it('does not count a currently active reservation as upcoming', () => {
    expect(countUpcomingConfirmedBookings([
      { status: 'CONFIRMED', startAt: '2026-11-30T09:00:00.000Z' },
      { status: 'CONFIRMED', startAt: '2026-11-30T11:00:00.000Z' },
    ], now)).toBe(1);
  });

  it('ignores invalid start timestamps', () => {
    expect(countUpcomingConfirmedBookings([
      { status: 'CONFIRMED', startAt: 'invalid' },
    ], now)).toBe(0);
  });
});
