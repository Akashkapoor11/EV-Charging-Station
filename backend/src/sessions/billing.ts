export interface TariffInput {
  baseRatePerKwh: number;
  peakRatePerKwh: number;
  idleFeePerMinute: number;
  peakStartTime: string;
  peakEndTime: string;
  currency: string;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

function parseClock(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Invalid tariff clock value: ${value}`);
  }
  return hours * 60 + minutes;
}

/** Convert an instant to a timezone-neutral wall-clock epoch for deterministic tariff overlap. */
function wallClockEpoch(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const wallClock = Date.UTC(
    Number(values.year), Number(values.month) - 1, Number(values.day),
    Number(values.hour), Number(values.minute), Number(values.second),
  );
  return wallClock + instant.getUTCMilliseconds();
}

function peakOverlapMinutes(start: Date, end: Date, peakStart: string, peakEnd: string, timeZone: string): number {
  const startMinute = parseClock(peakStart);
  const endMinute = parseClock(peakEnd);
  if (end.getTime() <= start.getTime()) return 0;
  const wallStart = wallClockEpoch(start, timeZone);
  const wallEnd = wallClockEpoch(end, timeZone);
  let overlapMs = 0;
  // An overnight tariff (for example 22:00–02:00) also overlaps the
  // previous local calendar day's window when a session starts after midnight.
  const firstDay = Math.floor(wallStart / DAY_MS) * DAY_MS - (endMinute <= startMinute ? DAY_MS : 0);
  const lastDay = Math.floor(wallEnd / DAY_MS) * DAY_MS;
  for (let day = firstDay; day <= lastDay; day += DAY_MS) {
    const windowStart = day + startMinute * MINUTE_MS;
    let windowEnd = day + endMinute * MINUTE_MS;
    if (endMinute <= startMinute) windowEnd += DAY_MS;
    const left = Math.max(wallStart, windowStart);
    const right = Math.min(wallEnd, windowEnd);
    if (right > left) overlapMs += right - left;
  }
  return overlapMs / MINUTE_MS;
}

export function calculateEnergyCharges(
  energyKwh: number,
  startedAt: Date,
  completedAt: Date,
  tariff: TariffInput,
  timeZone = 'Asia/Kolkata',
) {
  if (!Number.isFinite(energyKwh) || energyKwh < 0) throw new Error('Energy delivered must be a non-negative number');
  if ([tariff.baseRatePerKwh, tariff.peakRatePerKwh, tariff.idleFeePerMinute].some((rate) => !Number.isFinite(rate) || rate < 0)) {
    throw new Error('Tariff rates must be finite, non-negative numbers');
  }
  if (parseClock(tariff.peakStartTime) === parseClock(tariff.peakEndTime)) throw new Error('Peak-hour start and end must differ');
  if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(completedAt.getTime()) || completedAt <= startedAt) throw new Error('Session completion must be after a valid start time');
  const totalMinutes = (completedAt.getTime() - startedAt.getTime()) / MINUTE_MS;
  const peakMinutes = Math.min(totalMinutes, peakOverlapMinutes(startedAt, completedAt, tariff.peakStartTime, tariff.peakEndTime, timeZone));
  // The BRD does not provide interval-level meter samples. The simulated meter prorates energy uniformly.
  const peakEnergyKwh = energyKwh * (peakMinutes / totalMinutes);
  const normalEnergyKwh = energyKwh - peakEnergyKwh;
  const normalEnergyCost = round(normalEnergyKwh * tariff.baseRatePerKwh, 2);
  const peakEnergyCost = round(peakEnergyKwh * tariff.peakRatePerKwh, 2);
  return {
    normalEnergyKwh: round(normalEnergyKwh, 3),
    peakEnergyKwh: round(peakEnergyKwh, 3),
    normalEnergyCost,
    peakEnergyCost,
    energyCharges: round(normalEnergyCost + peakEnergyCost, 2),
    peakMinutes: round(peakMinutes, 2),
    totalMinutes: round(totalMinutes, 2),
    currency: tariff.currency,
    timeZone,
    allocationMethod: 'Uniform energy proration across session duration; replace with meter intervals when available',
  };
}

export function calculateIdleFee(completedAt: Date, disconnectedAt: Date, idleFeePerMinute: number) {
  if (!Number.isFinite(idleFeePerMinute) || idleFeePerMinute < 0) throw new Error('Idle fee rate must be a non-negative number');
  if (!Number.isFinite(completedAt.getTime()) || !Number.isFinite(disconnectedAt.getTime()) || disconnectedAt < completedAt) {
    throw new Error('Disconnect time must be on or after a valid session completion time');
  }
  const connectedMinutes = Math.max(0, (disconnectedAt.getTime() - completedAt.getTime()) / MINUTE_MS);
  const billableIdleMinutes = Math.max(0, Math.ceil(connectedMinutes - 10));
  return { idleMinutes: billableIdleMinutes, idleFee: round(billableIdleMinutes * idleFeePerMinute, 2) };
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
