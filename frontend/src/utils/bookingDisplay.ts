import type { BookingStatus, ChargerStatus } from '../types/domain';

export interface ChargerAvailabilityState {
  status: ChargerStatus;
  effectiveStatus?: ChargerStatus;
  hasConnectedSession?: boolean;
}

/**
 * A charger reserved for an earlier/future slot can still be bookable outside
 * that interval. The API performs the authoritative overlap check for the
 * requested start/end. Faulted, maintained, charging or physically connected
 * chargers are excluded from new reservations.
 */
export function isChargerSelectableForBooking(charger: ChargerAvailabilityState): boolean {
  const status = charger.effectiveStatus ?? charger.status;
  return !charger.hasConnectedSession && !(['CHARGING', 'FAULTY', 'UNDER_MAINTENANCE'] as ChargerStatus[]).includes(status);
}

/** Walk-in charging is stricter: the charger must be free right now. */
export function isChargerAvailableForWalkIn(charger: ChargerAvailabilityState): boolean {
  return !charger.hasConnectedSession && (charger.effectiveStatus ?? charger.status) === 'AVAILABLE';
}

export interface UpcomingBookingState {
  status: BookingStatus;
  startAt: string;
}

/** Keep the UI's two-upcoming-booking count identical to the API's rule. */
export function countUpcomingConfirmedBookings(
  bookings: UpcomingBookingState[],
  now: Date = new Date(),
): number {
  const nowMs = now.getTime();
  return bookings.filter((booking) => {
    const startMs = new Date(booking.startAt).getTime();
    return booking.status === 'CONFIRMED' && Number.isFinite(startMs) && startMs > nowMs;
  }).length;
}
