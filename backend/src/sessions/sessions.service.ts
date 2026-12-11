import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, ChargerStatus, Prisma, RoleCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { createReference } from '../common/utils/ids';
import { recordChargerStatus } from '../common/utils/charger-status';
import { isWithinStationHours } from '../common/utils/station-hours';
import { calculateEnergyCharges, calculateIdleFee } from './billing';
import { ChargerEventsGateway } from '../events/charger-events.gateway';
import { StartSessionDto } from './dto/start-session.dto';
import { StopSessionDto } from './dto/stop-session.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly events: ChargerEventsGateway, private readonly notifications: NotificationsService) { }

  async start(actorId: string, actorRole: RoleCode, dto: StartSessionDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      let userId = actorId;
      let vehicleId = dto.vehicleId;
      let chargerId = dto.chargerId;
      let booking: any = null;

      if (dto.bookingRef) {
        booking = await tx.booking.findUnique({ where: { bookingRef: dto.bookingRef }, include: { vehicle: true, charger: true } });
        if (!booking) throw new NotFoundException('Booking reference not found');
        if (booking.userId !== actorId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(actorRole)) throw new ForbiddenException();
        if (booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Booking is not active');
        userId = booking.userId;
        vehicleId = booking.vehicleId;
        chargerId = booking.chargerId;
      } else {
        if (!vehicleId || !chargerId) throw new BadRequestException('Provide a booking reference or both chargerId and vehicleId for a walk-in session');
        if (dto.ownerUserId && ([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(actorRole)) userId = dto.ownerUserId;
      }

      if (!chargerId) throw new BadRequestException('A charger is required');
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${chargerId} FOR UPDATE`;
      // Re-evaluate time after acquiring the charger lock; a request may have waited behind another transaction.
      const now = new Date();
      if (booking) {
        const freshBooking = await tx.booking.findUnique({ where: { id: booking.id } });
        if (!freshBooking || freshBooking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Booking was cancelled or marked no-show while the session was starting');
        booking = freshBooking;
        const latestExclusive = booking.startAt.getTime() + 15 * 60_000;
        if (now.getTime() < booking.startAt.getTime() || now.getTime() >= latestExclusive || now >= booking.endAt) {
          throw new ConflictException('Session must start during the reserved slot and before the 15-minute no-show grace period expires');
        }
      }
      // Serialize session start against vehicle deactivation.
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${vehicleId} FOR UPDATE`;
      const vehicle = await tx.vehicle.findFirst({ where: { id: vehicleId, ownerId: userId, isActive: true } });
      if (!vehicle) throw new NotFoundException('Active vehicle not found');
      const charger = await tx.charger.findUnique({ where: { id: chargerId }, include: { station: true } });
      if (!charger || !charger.station.isActive) throw new NotFoundException('Active charger or station not found');
      if (!booking && !isWithinStationHours(now, new Date(now.getTime() + 1), {
        openingTime: charger.station.openingTime,
        closingTime: charger.station.closingTime,
        timeZone: charger.station.timeZone,
      })) throw new ConflictException('Walk-in charging is not available outside station opening hours');
      if (vehicle.connectorType.toLowerCase() !== charger.connectorType.toLowerCase()) throw new BadRequestException('Vehicle connector is not compatible with this charger');
      const effectiveTariff = await tx.tariff.findFirst({
        where: {
          stationId: charger.stationId,
          isActive: true,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        select: { id: true },
      });
      if (!effectiveTariff) throw new ConflictException('Charging cannot start because no active tariff is configured for this station');
      let effectiveChargerStatus = charger.status;
      // If the delayed activation job is temporarily late, a valid in-window
      // reservation may still start. Promote Available to Reserved under the
      // charger row lock rather than rejecting a legitimate customer arrival.
      if (booking && effectiveChargerStatus === ChargerStatus.AVAILABLE) {
        await recordChargerStatus(tx, charger.id, ChargerStatus.RESERVED, actorId, 'Valid booking started; charger reservation state reconciled');
        effectiveChargerStatus = ChargerStatus.RESERVED;
      }
      if (effectiveChargerStatus !== ChargerStatus.AVAILABLE && !(booking && effectiveChargerStatus === ChargerStatus.RESERVED)) {
        throw new ConflictException(`Charger is not available (current status: ${effectiveChargerStatus})`);
      }
      if (!booking) {
        const currentBooking = await tx.booking.findFirst({
          where: { chargerId, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } },
        });
        if (currentBooking) throw new ConflictException('Charger is reserved for an active booking');
        const upcomingBooking = await tx.booking.findFirst({ where: { chargerId, status: 'CONFIRMED', startAt: { gt: now } }, orderBy: { startAt: 'asc' } });
        if (upcomingBooking) throw new ConflictException('Walk-in sessions are disabled when this charger has an upcoming reservation; select another charger');
      }
      const active = await tx.chargingSession.findFirst({ where: { chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } });
      if (active) throw new ConflictException('Charger is occupied by an active session or a connected vehicle awaiting disconnect');

      const session = await tx.chargingSession.create({
        data: {
          sessionRef: createReference('SES'),
          bookingId: booking?.id,
          userId,
          vehicleId: vehicle.id,
          chargerId: charger.id,
          stationId: charger.stationId,
          startedAt: now,
          status: 'IN_PROGRESS',
        },
        include: { vehicle: true, charger: { include: { station: true } }, booking: true },
      });
      await recordChargerStatus(tx, charger.id, ChargerStatus.CHARGING, actorId, 'Charging session started');
      return session;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    this.events.emitChargerStatus(result.charger.stationId, { chargerId: result.chargerId, status: 'CHARGING' });
    this.events.emitSessionUpdate(result.stationId, { sessionId: result.id, sessionRef: result.sessionRef, status: 'IN_PROGRESS' });
    await this.audit.record({ actorId, action: 'START', entity: 'ChargingSession', entityId: result.id, metadata: { sessionRef: result.sessionRef, walkIn: !dto.bookingRef } });
    return result;
  }

  async stop(sessionId: string, actorId: string, role: RoleCode, dto: StopSessionDto) {
    if (!Number.isFinite(dto.energyKwh) || dto.energyKwh <= 0) throw new BadRequestException('Energy delivered must be greater than zero');
    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.chargingSession.findUnique({ where: { id: sessionId }, include: { charger: true, station: true, vehicle: true } });
      if (!session) throw new NotFoundException('Charging session not found');
      if (session.userId !== actorId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();
      if (session.status !== 'IN_PROGRESS') throw new ConflictException('Session is already completed');
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${session.chargerId} FOR UPDATE`;
      // Re-read after the charger lock: another stop/unplug request may have committed while this request waited.
      const freshSession = await tx.chargingSession.findUnique({ where: { id: sessionId }, include: { charger: true, station: true, vehicle: true } });
      if (!freshSession) throw new NotFoundException('Charging session not found');
      if (freshSession.userId !== actorId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();
      if (freshSession.status !== 'IN_PROGRESS') throw new ConflictException('Session is already completed');
      const now = new Date();
      // Lock the tariff that was effective when the session began, not a tariff changed mid-session.
      const tariff = await tx.tariff.findFirst({ where: { stationId: freshSession.stationId, effectiveFrom: { lte: freshSession.startedAt }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: freshSession.startedAt } }] }, orderBy: { effectiveFrom: 'desc' } });
      if (!tariff) throw new ConflictException('No active tariff is configured for this station');
      const businessTimeZone = freshSession.station.timeZone || process.env.BUSINESS_TIME_ZONE || 'Asia/Kolkata';
      const charges = calculateEnergyCharges(dto.energyKwh, freshSession.startedAt, now, {
        baseRatePerKwh: Number(tariff.baseRatePerKwh),
        peakRatePerKwh: Number(tariff.peakRatePerKwh),
        idleFeePerMinute: Number(tariff.idleFeePerMinute),
        peakStartTime: tariff.peakStartTime,
        peakEndTime: tariff.peakEndTime,
        currency: tariff.currency,
      }, businessTimeZone);
      const updatedSession = await tx.chargingSession.update({ where: { id: sessionId }, data: { status: 'COMPLETED', completedAt: now, energyKwh: dto.energyKwh } });
      if (freshSession.bookingId) await tx.booking.update({ where: { id: freshSession.bookingId }, data: { status: 'COMPLETED' } });
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: createReference('INV'), sessionId,
          normalEnergyKwh: charges.normalEnergyKwh,
          peakEnergyKwh: charges.peakEnergyKwh,
          normalEnergyCost: charges.normalEnergyCost,
          peakEnergyCost: charges.peakEnergyCost,
          idleMinutes: 0, idleFee: 0,
          energyCharges: charges.energyCharges,
          totalAmount: charges.energyCharges,
          currency: tariff.currency,
          tariffSnapshot: {
            name: tariff.name, baseRatePerKwh: Number(tariff.baseRatePerKwh),
            peakRatePerKwh: Number(tariff.peakRatePerKwh), peakStartTime: tariff.peakStartTime,
            peakEndTime: tariff.peakEndTime, idleFeePerMinute: Number(tariff.idleFeePerMinute),
            allocationMethod: charges.allocationMethod,
            timeZone: businessTimeZone,
          },
        },
      });
      // A fault raised during the session must not be overwritten by the normal stop transition.
      const openTicket = await tx.maintenanceTicket.findFirst({ where: { chargerId: freshSession.chargerId, status: { not: 'RESOLVED' } } });
      const currentCharger = await tx.charger.findUnique({ where: { id: freshSession.chargerId }, select: { status: true } });
      // The charger remains RESERVED until unplug so idle fees can be measured. Preserve
      // a manually applied maintenance/fault state if it was not cleared by the workflow.
      const nextStatus = openTicket
        ? ChargerStatus.FAULTY
        : currentCharger?.status === ChargerStatus.UNDER_MAINTENANCE || currentCharger?.status === ChargerStatus.FAULTY
          ? currentCharger.status
          : ChargerStatus.RESERVED;
      await recordChargerStatus(tx, freshSession.chargerId, nextStatus, actorId, openTicket ? 'Charging stopped; unresolved maintenance fault remains' : 'Charging completed; awaiting vehicle disconnect');
      return { session: updatedSession, invoice, charges, tariffSnapshot: tariff };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const completed = await this.prisma.chargingSession.findUnique({ where: { id: sessionId }, select: { stationId: true, chargerId: true } });
    if (completed) {
      const current = await this.prisma.charger.findUnique({ where: { id: completed.chargerId }, select: { status: true } });
      this.events.emitChargerStatus(completed.stationId, { chargerId: completed.chargerId, status: current?.status || 'RESERVED' });
    }
    if (completed) this.events.emitSessionUpdate(completed.stationId, { sessionId, status: 'COMPLETED', energyKwh: dto.energyKwh });
    await this.audit.record({ actorId, action: 'STOP', entity: 'ChargingSession', entityId: sessionId, metadata: { energyKwh: dto.energyKwh, invoiceId: result.invoice.id } });
    await this.notifications.notify({ userId: result.session.userId, type: 'SESSION_COMPLETED', title: 'Charging session completed', message: `Your invoice ${result.invoice.invoiceNumber} is ready. Disconnect the vehicle to finalize idle charges.`, entityType: 'ChargingSession', entityId: sessionId });
    return result;
  }

  async unplug(sessionId: string, actorId: string, role: RoleCode) {
    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.chargingSession.findUnique({ where: { id: sessionId }, include: { invoice: true, station: true } });
      if (!session) throw new NotFoundException('Charging session not found');
      if (session.userId !== actorId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();
      if (session.status !== 'COMPLETED' || !session.completedAt || !session.invoice) throw new ConflictException('Complete the charging session before disconnecting');
      if (session.disconnectedAt) throw new ConflictException('Vehicle is already disconnected');
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${session.chargerId} FOR UPDATE`;
      // Refresh after locking to prevent duplicate finalization and idle-fee updates.
      const freshSession = await tx.chargingSession.findUnique({ where: { id: sessionId }, include: { invoice: true, station: true } });
      if (!freshSession) throw new NotFoundException('Charging session not found');
      if (freshSession.userId !== actorId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR] as string[]).includes(role)) throw new ForbiddenException();
      if (freshSession.status !== 'COMPLETED' || !freshSession.completedAt || !freshSession.invoice) throw new ConflictException('Complete the charging session before disconnecting');
      if (freshSession.disconnectedAt) throw new ConflictException('Vehicle is already disconnected');
      const now = new Date();
      const tariffSnapshot = freshSession.invoice.tariffSnapshot as Record<string, unknown>;
      const idleFeePerMinute = Number(tariffSnapshot.idleFeePerMinute);
      if (!Number.isFinite(idleFeePerMinute) || idleFeePerMinute < 0) throw new ConflictException('The invoice does not contain a valid tariff snapshot');
      const idle = calculateIdleFee(freshSession.completedAt, now, idleFeePerMinute);
      const exactIdleFee = new Prisma.Decimal(idle.idleMinutes)
        .mul(new Prisma.Decimal(String(tariffSnapshot.idleFeePerMinute)))
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const exactTotal = new Prisma.Decimal(freshSession.invoice.energyCharges)
        .plus(exactIdleFee)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const updatedInvoice = await tx.invoice.update({
        where: { id: freshSession.invoice.id },
        data: { idleMinutes: idle.idleMinutes, idleFee: exactIdleFee, totalAmount: exactTotal },
      });
      await tx.chargingSession.update({ where: { id: sessionId }, data: { disconnectedAt: now } });
      const [activeTicket, activeBooking, currentCharger] = await Promise.all([
        tx.maintenanceTicket.findFirst({ where: { chargerId: freshSession.chargerId, status: { not: 'RESOLVED' } } }),
        tx.booking.findFirst({ where: { chargerId: freshSession.chargerId, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } } }),
        tx.charger.findUnique({ where: { id: freshSession.chargerId }, select: { status: true } }),
      ]);
      if (activeTicket) await recordChargerStatus(tx, freshSession.chargerId, ChargerStatus.FAULTY, actorId, 'Vehicle disconnected; unresolved maintenance fault remains');
      else if (currentCharger?.status === ChargerStatus.FAULTY || currentCharger?.status === ChargerStatus.UNDER_MAINTENANCE) {
        // Never reactivate a charger that is still explicitly faulted or maintained.
      } else if (activeBooking) await recordChargerStatus(tx, freshSession.chargerId, ChargerStatus.RESERVED, actorId, 'Vehicle disconnected; an active reservation remains');
      else await recordChargerStatus(tx, freshSession.chargerId, ChargerStatus.AVAILABLE, actorId, 'Vehicle disconnected after charging');
      return { invoice: updatedInvoice, idle: { ...idle, idleFee: Number(exactIdleFee.toFixed(2)) }, disconnectedAt: now };
    });
    const disconnected = await this.prisma.chargingSession.findUnique({ where: { id: sessionId }, select: { stationId: true, chargerId: true } });
    if (disconnected) {
      const current = await this.prisma.charger.findUnique({ where: { id: disconnected.chargerId }, select: { status: true } });
      this.events.emitChargerStatus(disconnected.stationId, { chargerId: disconnected.chargerId, status: current?.status || 'AVAILABLE' });
    }
    await this.audit.record({ actorId, action: 'DISCONNECT', entity: 'ChargingSession', entityId: sessionId, metadata: { idleMinutes: result.idle.idleMinutes } });
    return result;
  }

  async pay(sessionId: string, actorId: string, role: RoleCode) {
    const session = await this.prisma.chargingSession.findUnique({ where: { id: sessionId }, include: { invoice: true } });
    if (!session?.invoice) throw new NotFoundException('Invoice not found');
    // Payment is a customer action. Staff can operate charging equipment but cannot
    // settle or mark a customer's invoice as paid on their behalf.
    if (session.userId !== actorId || role !== RoleCode.EV_OWNER) throw new ForbiddenException('Only the EV owner can pay this invoice');
    if (!session.disconnectedAt) throw new ConflictException('Disconnect the vehicle first so the final idle fee can be calculated before payment');
    if (session.invoice.paymentStatus === 'PAID') return session.invoice;
    if (session.invoice.paymentStatus !== 'UNPAID') throw new ConflictException('Only unpaid invoices can be settled');

    const paymentReference = createReference('MOCKPAY');
    // A single conditional database update is the idempotency boundary: concurrent
    // payment requests can transition the same invoice from UNPAID only once.
    const update = await this.prisma.invoice.updateMany({
      where: { id: session.invoice.id, paymentStatus: 'UNPAID' },
      data: { paymentStatus: 'PAID', paymentReference, paidAt: new Date() },
    });
    const invoice = await this.prisma.invoice.findUnique({ where: { id: session.invoice.id } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (update.count === 1) {
      await this.audit.record({ actorId, action: 'MOCK_PAYMENT', entity: 'Invoice', entityId: invoice.id, metadata: { paymentReference: invoice.paymentReference, amount: Number(invoice.totalAmount) } });
      await this.notifications.notify({ userId: session.userId, type: 'PAYMENT_RECEIVED', title: 'Payment recorded', message: `Mock payment ${invoice.paymentReference} was recorded for invoice ${invoice.invoiceNumber}.`, entityType: 'Invoice', entityId: invoice.id });
    }
    return invoice;
  }

  list(userId: string, role: RoleCode) {
    return this.prisma.chargingSession.findMany({
      where: ([RoleCode.ADMIN, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER] as string[]).includes(role) ? {} : { userId },
      include: { station: true, charger: true, vehicle: true, booking: true, invoice: true },
      orderBy: { startedAt: 'desc' }, take: 250,
    });
  }

  async get(id: string, userId: string, role: RoleCode) {
    const session = await this.prisma.chargingSession.findUnique({ where: { id }, include: { station: true, charger: true, vehicle: true, booking: true, invoice: true } });
    if (!session) throw new NotFoundException('Session not found');
    if (session.userId !== userId && !([RoleCode.ADMIN, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER] as string[]).includes(role)) throw new ForbiddenException();
    return session;
  }
}
