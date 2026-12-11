import { ConflictException } from '@nestjs/common';
import { VehiclesService } from './vehicles.service';

describe('VehiclesService.remove', () => {
  function setup({ upcoming = 0, connected = 0 } = {}) {
    const tx = {
      $queryRaw: jest.fn(),
      vehicle: {
        findFirst: jest.fn().mockResolvedValue({ id: 'vehicle-1', ownerId: 'owner-1', isActive: true }),
        update: jest.fn().mockResolvedValue({ id: 'vehicle-1', isActive: false }),
      },
      booking: { count: jest.fn().mockResolvedValue(upcoming) },
      chargingSession: { count: jest.fn().mockResolvedValue(connected) },
    };
    const prisma = { $transaction: jest.fn((callback: (value: typeof tx) => unknown) => callback(tx)) };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    return { service: new VehiclesService(prisma as never, audit as never), tx, prisma, audit };
  }

  it('locks the vehicle and deactivates only when no reservation or connection remains', async () => {
    const { service, tx, audit } = setup();
    await expect(service.remove('owner-1', 'vehicle-1')).resolves.toEqual({ id: 'vehicle-1', isActive: false });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.vehicle.update).toHaveBeenCalledWith({ where: { id: 'vehicle-1' }, data: { isActive: false } });
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('rejects deactivation while a confirmed booking has not expired', async () => {
    const { service, tx, audit } = setup({ upcoming: 1 });
    await expect(service.remove('owner-1', 'vehicle-1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.vehicle.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects deactivation while a vehicle remains connected to a charger', async () => {
    const { service, tx, audit } = setup({ connected: 1 });
    await expect(service.remove('owner-1', 'vehicle-1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.vehicle.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
