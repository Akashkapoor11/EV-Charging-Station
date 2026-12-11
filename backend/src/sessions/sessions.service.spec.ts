import { ForbiddenException } from '@nestjs/common';
import { Prisma, RoleCode, ChargerStatus } from '@prisma/client';
import { SessionsService } from './sessions.service';

describe('SessionsService.pay authorization', () => {
  function setup() {
    const session = {
      id: 'session-1',
      userId: 'owner-1',
      disconnectedAt: new Date(),
      invoice: { id: 'invoice-1', paymentStatus: 'UNPAID' },
    };
    const prisma = {
      chargingSession: { findUnique: jest.fn().mockResolvedValue(session) },
      invoice: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({ id: 'invoice-1', paymentStatus: 'PAID' }),
      },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const events = {};
    const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
    return { service: new SessionsService(prisma as never, audit as never, events as never, notifications as never), prisma };
  }

  it.each([RoleCode.ADMIN, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER, RoleCode.MAINTENANCE_TECHNICIAN])(
    'rejects staff role %s from settling a customer invoice',
    async (role) => {
      const { service, prisma } = setup();
      await expect(service.pay('session-1', 'operator-1', role)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
    },
  );

  it('rejects an EV owner from paying another owner’s invoice', async () => {
    const { service, prisma } = setup();
    await expect(service.pay('session-1', 'owner-2', RoleCode.EV_OWNER)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.invoice.updateMany).not.toHaveBeenCalled();
  });
});


describe('SessionsService.unplug financial precision', () => {
  it('adds idle fees to the invoice using Decimal arithmetic', async () => {
    const completedAt = new Date(Date.now() - 10 * 60_000 - 10_000);
    const session = {
      id: 'session-1',
      userId: 'owner-1',
      chargerId: 'charger-1',
      stationId: 'station-1',
      status: 'COMPLETED',
      completedAt,
      disconnectedAt: null,
      invoice: {
        id: 'invoice-1',
        energyCharges: new Prisma.Decimal('0.10'),
        tariffSnapshot: { idleFeePerMinute: '0.20' },
      },
      station: { timeZone: 'Asia/Kolkata' },
    };
    const tx = {
      $queryRaw: jest.fn(),
      chargingSession: {
        findUnique: jest.fn().mockResolvedValue(session),
        update: jest.fn().mockResolvedValue({ id: session.id, disconnectedAt: new Date() }),
      },
      invoice: {
        update: jest.fn(({ data }: { data: Record<string, unknown> }) => Promise.resolve({ id: 'invoice-1', ...data })),
      },
      maintenanceTicket: { findFirst: jest.fn().mockResolvedValue(null) },
      booking: { findFirst: jest.fn().mockResolvedValue(null) },
      charger: {
        findUnique: jest.fn().mockResolvedValue({ status: ChargerStatus.RESERVED }),
        update: jest.fn().mockResolvedValue(undefined),
      },
      chargerStatusHistory: { create: jest.fn().mockResolvedValue(undefined) },
    };
    const prisma = {
      $transaction: jest.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)),
      chargingSession: {
        findUnique: jest.fn().mockResolvedValue({ stationId: 'station-1', chargerId: 'charger-1' }),
      },
      charger: { findUnique: jest.fn().mockResolvedValue({ status: ChargerStatus.AVAILABLE }) },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const events = { emitChargerStatus: jest.fn() };
    const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
    const service = new SessionsService(prisma as never, audit as never, events as never, notifications as never);

    const result = await service.unplug('session-1', 'owner-1', RoleCode.EV_OWNER);
    const invoiceUpdate = tx.invoice.update.mock.calls[0][0] as { data: { idleFee: Prisma.Decimal; totalAmount: Prisma.Decimal; idleMinutes: number } };

    expect(invoiceUpdate.data.idleMinutes).toBe(1);
    expect(invoiceUpdate.data.idleFee.toString()).toBe('0.2');
    expect(invoiceUpdate.data.totalAmount.toString()).toBe('0.3');
    expect(result.idle.idleFee).toBe(0.2);
    expect(tx.chargingSession.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'session-1' } }));
  });
});
