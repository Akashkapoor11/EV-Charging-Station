import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, ChargerStatus, Prisma, RoleCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { createReference } from '../common/utils/ids';
import { recordChargerStatus } from '../common/utils/charger-status';
import { isWithinStationHours } from '../common/utils/station-hours';
import { BookingJobsService } from '../jobs/booking-jobs.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { RescheduleBookingDto } from './dto/reschedule-booking.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: BookingJobsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(userId: string, dto: CreateBookingDto) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    this.validateWindow(startAt, endAt);
    let booking: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        booking = await this.prisma.$transaction(async (tx) => {
          // Serialize booking creation for this EV owner so two simultaneous requests
          // on different chargers cannot both pass the two-upcoming-booking limit.
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${dto.chargerId} FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${dto.vehicleId} FOR UPDATE`;
          if (startAt <= new Date()) throw new BadRequestException('Booking start time must still be in the future');
          const vehicle = await tx.vehicle.findFirst({ where: { id: dto.vehicleId, ownerId: userId, isActive: true } });
          if (!vehicle) throw new NotFoundException('Active vehicle not found for this account');
          const charger = await tx.charger.findUnique({ where: { id: dto.chargerId }, include: { station: true } });
          if (!charger || !charger.station.isActive) throw new NotFoundException('Active charger or station not found');
          if (!isWithinStationHours(startAt, endAt, {
            openingTime: charger.station.openingTime,
            closingTime: charger.station.closingTime,
            timeZone: charger.station.timeZone,
          })) {
            throw new BadRequestException(`Booking must fit within station opening hours (${charger.station.openingTime}–${charger.station.closingTime}, ${charger.station.timeZone})`);
          }
          if (charger.connectorType.toLowerCase() !== vehicle.connectorType.toLowerCase()) {
            throw new BadRequestException(`Connector mismatch: vehicle uses ${vehicle.connectorType}, charger uses ${charger.connectorType}`);
          }
          if (([ChargerStatus.FAULTY, ChargerStatus.UNDER_MAINTENANCE] as string[]).includes(charger.status)) {
            throw new ConflictException('Faulty or under-maintenance chargers cannot be booked');
          }
          const scheduledTariff = await tx.tariff.findFirst({
            where: {
              stationId: charger.stationId,
              isActive: true,
              effectiveFrom: { lte: startAt },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: startAt } }],
            },
            select: { id: true },
          });
          if (!scheduledTariff) throw new ConflictException('No tariff is configured for the selected booking start time');
          const upcoming = await tx.booking.count({ where: { userId, status: BookingStatus.CONFIRMED, startAt: { gt: new Date() } } });
          if (upcoming >= 2) throw new ConflictException('An EV owner can hold a maximum of two upcoming bookings');
          await this.assertNoOverlap(tx, dto.chargerId, startAt, endAt);
          const occupiedSession = await tx.chargingSession.findFirst({ where: { chargerId: dto.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } });
          if (occupiedSession) throw new ConflictException('Charger is occupied by an active session or a connected vehicle awaiting disconnect');
          return tx.booking.create({
            data: {
              bookingRef: createReference('GH'), userId, vehicleId: dto.vehicleId,
              chargerId: dto.chargerId, stationId: charger.stationId, startAt, endAt,
            },
            include: { station: true, charger: true, vehicle: true },
          });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        break;
      } catch (error: any) {
        if (error?.code === 'P2034' && attempt < 2) continue;
        throw error;
      }
    }
    await this.jobs.scheduleBookingJobs(booking.id, booking.startAt);
    await this.audit.record({ actorId: userId, action: 'CREATE', entity: 'Booking', entityId: booking.id, metadata: { bookingRef: booking.bookingRef } });
    await this.notifications.notify({ userId, type: 'BOOKING_CONFIRMED', title: 'Booking confirmed', message: `${booking.bookingRef} at ${booking.station.name} is confirmed.`, entityType: 'Booking', entityId: booking.id });
    return booking;
  }

  list(userId: string, role: RoleCode) {
    const where = role === RoleCode.ADMIN || role === RoleCode.STATION_OPERATOR || role === RoleCode.OPERATIONS_MANAGER
      ? {} : { userId };
    return this.prisma.booking.findMany({
      where,
      include: { station: { select: { name: true, city: true } }, charger: true, vehicle: true, session: { include: { invoice: true } } },
      orderBy: { startAt: 'desc' },
      take: 250,
    });
  }

  async cancel(id: string, userId: string, role: RoleCode) {
    const initial = await this.prisma.booking.findUnique({ where: { id } });
    if (!initial) throw new NotFoundException('Booking not found');
    if (initial.userId !== userId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();

    let updated: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        updated = await this.prisma.$transaction(async (tx) => {
          const booking = await tx.booking.findUnique({ where: { id } });
          if (!booking) throw new NotFoundException('Booking not found');
          if (booking.userId !== userId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();
          if (booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Only confirmed bookings can be cancelled');
          if (booking.startAt <= new Date()) throw new ConflictException('A booking cannot be cancelled after its slot has started');

          await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${booking.chargerId} FOR UPDATE`;
          if (booking.startAt <= new Date()) throw new ConflictException('A booking cannot be cancelled after its slot has started');
          const activeSession = await tx.chargingSession.findFirst({ where: { bookingId: id, status: 'IN_PROGRESS' } });
          if (activeSession) throw new ConflictException('Stop the active session before cancelling');

          const result = await tx.booking.update({ where: { id }, data: { status: 'CANCELLED', cancellationReason: 'Cancelled by user/staff' } });
          const now = new Date();
          const [activeBooking, connectedSession, openTicket, charger] = await Promise.all([
            tx.booking.findFirst({ where: { chargerId: booking.chargerId, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } } }),
            tx.chargingSession.findFirst({ where: { chargerId: booking.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } }),
            tx.maintenanceTicket.findFirst({ where: { chargerId: booking.chargerId, status: { not: 'RESOLVED' } } }),
            tx.charger.findUnique({ where: { id: booking.chargerId } }),
          ]);
          if (!activeBooking && !connectedSession && !openTicket && charger && ([ChargerStatus.RESERVED, ChargerStatus.AVAILABLE] as string[]).includes(charger.status)) {
            await recordChargerStatus(tx, booking.chargerId, ChargerStatus.AVAILABLE, userId, 'Booking cancelled');
          }
          return result;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        break;
      } catch (error: any) {
        if (error?.code === 'P2034' && attempt < 2) continue;
        throw error;
      }
    }
    await this.jobs.removeBookingJobs(id);
    await this.audit.record({ actorId: userId, action: 'CANCEL', entity: 'Booking', entityId: id });
    await this.notifications.notify({ userId: initial.userId, type: 'BOOKING_CANCELLED', title: 'Booking cancelled', message: `Booking ${initial.bookingRef} has been cancelled.`, entityType: 'Booking', entityId: id });
    return updated;
  }

  async reschedule(id: string, userId: string, dto: RescheduleBookingDto) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    this.validateWindow(startAt, endAt);
    let result: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        result = await this.prisma.$transaction(async (tx) => {
          const booking = await tx.booking.findUnique({ where: { id } });
          if (!booking) throw new NotFoundException('Booking not found');
          if (booking.userId !== userId) throw new ForbiddenException();
          if (booking.status !== 'CONFIRMED' || booking.startAt <= new Date()) throw new ConflictException('Only future confirmed bookings can be rescheduled');
          await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${booking.chargerId} FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${booking.vehicleId} FOR UPDATE`;
          if (startAt <= new Date()) throw new BadRequestException('Rescheduled start time must still be in the future');
          const [charger, vehicle, connectedSession] = await Promise.all([
            tx.charger.findUnique({ where: { id: booking.chargerId }, include: { station: true } }),
            tx.vehicle.findFirst({ where: { id: booking.vehicleId, ownerId: userId, isActive: true } }),
            tx.chargingSession.findFirst({ where: { chargerId: booking.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } }),
          ]);
          if (!charger?.station.isActive) throw new ConflictException('The station is inactive; this booking cannot be rescheduled');
          if (([ChargerStatus.FAULTY, ChargerStatus.UNDER_MAINTENANCE] as string[]).includes(charger.status)) {
            throw new ConflictException('Faulty or under-maintenance chargers cannot be rescheduled');
          }
          if (!vehicle || vehicle.connectorType.toLowerCase() !== charger.connectorType.toLowerCase()) {
            throw new ConflictException('The vehicle is no longer active or is not compatible with this charger');
          }
          if (connectedSession) throw new ConflictException('The charger is occupied by a connected charging session');
          if (!isWithinStationHours(startAt, endAt, {
            openingTime: charger.station.openingTime,
            closingTime: charger.station.closingTime,
            timeZone: charger.station.timeZone,
          })) {
            throw new BadRequestException(`Rescheduled booking must fit within station opening hours (${charger.station.openingTime}–${charger.station.closingTime}, ${charger.station.timeZone})`);
          }
          const scheduledTariff = await tx.tariff.findFirst({
            where: {
              stationId: charger.stationId,
              isActive: true,
              effectiveFrom: { lte: startAt },
              OR: [{ effectiveTo: null }, { effectiveTo: { gt: startAt } }],
            },
            select: { id: true },
          });
          if (!scheduledTariff) throw new ConflictException('No tariff is configured for the rescheduled start time');
          await this.assertNoOverlap(tx, booking.chargerId, startAt, endAt, id);
          return tx.booking.update({ where: { id }, data: { startAt, endAt } });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        break;
      } catch (error: any) {
        if (error?.code === 'P2034' && attempt < 2) continue;
        throw error;
      }
    }
    await this.jobs.scheduleBookingJobs(id, startAt);
    await this.audit.record({ actorId: userId, action: 'RESCHEDULE', entity: 'Booking', entityId: id, metadata: { startAt, endAt } });
    await this.notifications.notify({ userId, type: 'BOOKING_RESCHEDULED', title: 'Booking rescheduled', message: `Booking ${result.bookingRef} has a new time: ${startAt.toLocaleString()}.`, entityType: 'Booking', entityId: id });
    return result;
  }

  private validateWindow(startAt: Date, endAt: Date) {
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) throw new BadRequestException('Valid start and end times are required');
    if (startAt <= new Date()) throw new BadRequestException('Booking start time must be in the future');
    if (endAt <= startAt) throw new BadRequestException('Booking end must be after start');
  }

  private async assertNoOverlap(tx: Prisma.TransactionClient, chargerId: string, startAt: Date, endAt: Date, excludeId?: string) {
    const overlap = await tx.booking.findFirst({
      where: {
        chargerId,
        status: BookingStatus.CONFIRMED,
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (overlap) throw new ConflictException('This charger already has an overlapping booking');
  }
}
