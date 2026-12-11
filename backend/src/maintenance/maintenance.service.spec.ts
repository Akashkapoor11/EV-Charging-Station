import { ForbiddenException, ConflictException } from '@nestjs/common';
import { ChargerStatus, RoleCode } from '@prisma/client';
import { MaintenanceService } from './maintenance.service';

describe('MaintenanceService fault-report workflow', () => {
  function setup() {
    const impactedBookings = [
      { id: 'booking-1', bookingRef: 'GH-1001', userId: 'owner-2' },
      { id: 'booking-2', bookingRef: 'GH-1002', userId: 'owner-3' },
    ];
    const ticket = { id: 'ticket-1', ticketNo: 'MT-1001', chargerId: 'charger-1' };
    const tx = {
      $queryRaw: jest.fn(),
      charger: {
        findUnique: jest.fn().mockResolvedValue({ id: 'charger-1', status: ChargerStatus.AVAILABLE }),
        update: jest.fn().mockResolvedValue(undefined),
      },
      maintenanceTicket: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(ticket),
      },
      booking: {
        findMany: jest.fn().mockResolvedValue(impactedBookings),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      chargerStatusHistory: { create: jest.fn().mockResolvedValue(undefined) },
    };
    const prisma = {
      $transaction: jest.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)),
      charger: {
        findUnique: jest.fn().mockResolvedValue({ stationId: 'station-1', chargerCode: 'CH-01', status: ChargerStatus.FAULTY }),
      },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const events = { emitChargerStatus: jest.fn() };
    const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
    const bookingJobs = { removeBookingJobs: jest.fn().mockResolvedValue(undefined) };
    const service = new MaintenanceService(
      prisma as never,
      audit as never,
      events as never,
      notifications as never,
      bookingJobs as never,
    );
    return { service, prisma, tx, audit, events, notifications, bookingJobs, impactedBookings, ticket };
  }

  it('marks the charger faulty, cancels unstarted reservations, removes jobs and notifies affected owners', async () => {
    const { service, tx, audit, events, notifications, bookingJobs, impactedBookings, ticket } = setup();

    const result = await service.create('owner-1', RoleCode.EV_OWNER, {
      chargerId: 'charger-1',
      description: 'Connector overheating',
      priority: 'HIGH',
    });

    expect(result).toMatchObject({ id: ticket.id, ticketNo: ticket.ticketNo, cancelledBookings: 2 });
    expect(tx.booking.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        chargerId: 'charger-1',
        status: 'CONFIRMED',
        session: { is: null },
      }),
    }));
    expect(tx.booking.updateMany).toHaveBeenCalledWith({
      where: { id: { in: impactedBookings.map((booking) => booking.id) }, status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancellationReason: expect.stringContaining(ticket.ticketNo) },
    });
    expect(tx.charger.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'charger-1' },
      data: expect.objectContaining({ status: ChargerStatus.FAULTY }),
    }));
    expect(bookingJobs.removeBookingJobs).toHaveBeenCalledTimes(2);
    expect(bookingJobs.removeBookingJobs).toHaveBeenNthCalledWith(1, 'booking-1');
    expect(bookingJobs.removeBookingJobs).toHaveBeenNthCalledWith(2, 'booking-2');
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner-2', type: 'BOOKING_CANCELLED' }));
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner-3', type: 'BOOKING_CANCELLED' }));
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner-1', type: 'MAINTENANCE_REPORTED' }));
    expect(events.emitChargerStatus).toHaveBeenCalledWith('station-1', expect.objectContaining({ status: ChargerStatus.FAULTY }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATE_FAULT', entity: 'MaintenanceTicket' }));
  });

  it('rejects a duplicate unresolved ticket before changing bookings', async () => {
    const { service, tx, bookingJobs } = setup();
    tx.maintenanceTicket.findFirst.mockResolvedValue({ id: 'existing-ticket', ticketNo: 'MT-OLD' });

    await expect(service.create('owner-1', RoleCode.EV_OWNER, {
      chargerId: 'charger-1',
      description: 'Connector overheating',
      priority: 'HIGH',
    })).rejects.toBeInstanceOf(ConflictException);

    expect(tx.booking.findMany).not.toHaveBeenCalled();
    expect(bookingJobs.removeBookingJobs).not.toHaveBeenCalled();
  });

  it('does not allow a maintenance technician to open a customer fault report', async () => {
    const { service, prisma } = setup();
    await expect(service.create('tech-1', RoleCode.MAINTENANCE_TECHNICIAN, {
      chargerId: 'charger-1',
      description: 'Connector overheating',
      priority: 'HIGH',
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
