import { calculateEnergyCharges, calculateIdleFee } from './billing';

describe('billing calculations', () => {
  const tariff = { baseRatePerKwh: 8, peakRatePerKwh: 12, idleFeePerMinute: 2, peakStartTime: '18:00', peakEndTime: '22:00', currency: 'INR' };

  it('splits energy using station-local peak-hour overlap (India timezone)', () => {
    // 17:00–19:00 IST: one hour normal and one hour peak.
    const result = calculateEnergyCharges(10, new Date('2026-11-29T11:30:00Z'), new Date('2026-11-29T13:30:00Z'), tariff, 'Asia/Kolkata');
    expect(result.normalEnergyKwh).toBe(5);
    expect(result.peakEnergyKwh).toBe(5);
    expect(result.energyCharges).toBe(100);
  });

  it('handles peak windows that cross midnight', () => {
    const overnight = { ...tariff, peakStartTime: '22:00', peakEndTime: '02:00' };
    const result = calculateEnergyCharges(8, new Date('2026-11-29T17:00:00Z'), new Date('2026-11-29T21:00:00Z'), overnight, 'Asia/Kolkata');
    expect(result.peakEnergyKwh).toBe(7);
  });


  it('counts an overnight peak window when a session begins after midnight', () => {
    const overnight = { ...tariff, peakStartTime: '22:00', peakEndTime: '02:00' };
    // 00:30–01:30 IST belongs to the prior day's 22:00–02:00 peak window.
    const result = calculateEnergyCharges(6, new Date('2026-11-29T19:00:00Z'), new Date('2026-11-29T20:00:00Z'), overnight, 'Asia/Kolkata');
    expect(result.peakEnergyKwh).toBe(6);
    expect(result.normalEnergyKwh).toBe(0);
    expect(result.energyCharges).toBe(72);
  });

  it('charges idle time only after the ten-minute grace period', () => {
    const completed = new Date('2026-11-29T10:00:00Z');
    expect(calculateIdleFee(completed, new Date('2026-11-29T10:10:00Z'), 2)).toEqual({ idleMinutes: 0, idleFee: 0 });
    expect(calculateIdleFee(completed, new Date('2026-11-29T10:12:01Z'), 2)).toEqual({ idleMinutes: 3, idleFee: 6 });
  });

  it('rejects negative or non-finite energy', () => {
    expect(() => calculateEnergyCharges(-1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), tariff)).toThrow();
    expect(() => calculateEnergyCharges(Number.NaN, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), tariff)).toThrow();
  });

  it('rejects invalid tariff rates, ambiguous peak windows and invalid session intervals', () => {
    expect(() => calculateEnergyCharges(1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), { ...tariff, baseRatePerKwh: -1 })).toThrow();
    expect(() => calculateEnergyCharges(1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), { ...tariff, peakStartTime: '18:00', peakEndTime: '18:00' })).toThrow();
    expect(() => calculateEnergyCharges(1, new Date('invalid'), new Date('2026-11-29T11:00:00Z'), tariff)).toThrow();
  });

  it('rejects disconnect timestamps earlier than session completion', () => {
    expect(() => calculateIdleFee(new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T09:59:00Z'), 2)).toThrow();
  });

});
