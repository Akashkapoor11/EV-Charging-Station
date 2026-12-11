export interface StationHours {
  openingTime: string;
  closingTime: string;
  timeZone: string;
}

interface LocalClock {
  dateKey: string;
  minuteOfDay: number;
}

function parseClock(value: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid station clock value: ${value}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid station clock value: ${value}`);
  return hours * 60 + minutes;
}

function localClock(value: Date, timeZone: string): LocalClock {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    dateKey: `${values.year}-${values.month}-${values.day}`,
    minuteOfDay: Number(values.hour) * 60 + Number(values.minute),
  };
}

function nextLocalDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Returns whether the complete booking interval falls inside the station's local
 * opening window. Equal opening/closing times mean 24-hour operation. Overnight
 * windows (for example 22:00–06:00) are supported.
 */
export function isWithinStationHours(startAt: Date, endAt: Date, hours: StationHours): boolean {
  if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || endAt <= startAt) return false;
  const open = parseClock(hours.openingTime);
  const close = parseClock(hours.closingTime);
  const start = localClock(startAt, hours.timeZone);
  const end = localClock(endAt, hours.timeZone);

  if (open === close) return endAt.getTime() - startAt.getTime() <= 24 * 60 * 60 * 1000;

  if (close > open) {
    return start.dateKey === end.dateKey && start.minuteOfDay >= open &&
      start.minuteOfDay < close && end.minuteOfDay <= close;
  }

  // Overnight schedule: the booking may occupy the late-evening part and end
  // after midnight, or start and finish in the early-morning tail.
  const startsBeforeMidnight = start.minuteOfDay >= open;
  if (startsBeforeMidnight) {
    return end.dateKey === nextLocalDate(start.dateKey) && end.minuteOfDay <= close;
  }
  return start.minuteOfDay < close && end.dateKey === start.dateKey && end.minuteOfDay <= close;
}

export function assertValidTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new Error(`Invalid IANA time zone: ${timeZone}`);
  }
}
