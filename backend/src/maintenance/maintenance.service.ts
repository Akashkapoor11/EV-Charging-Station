import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargerStatus, Prisma, RoleCode, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { createReference } from '../common/utils/ids';
import { recordChargerStatus } from '../common/utils/charger-status';
import { ChargerEventsGateway } from '../events/charger-events.gateway';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { UpdateTicketStatusDto } from './dto/update-ticket-status.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { BookingJobsService } from '../jobs/booking-jobs.service';

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly events: ChargerEventsGateway, private readonly notifications: NotificationsService, private readonly bookingJobs: BookingJobsService) {}

  listTechnicians() {
    return this.prisma.user.findMany({ where: { roleCode: RoleCode.MAINTENANCE_TECHNICIAN, isActive: true }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' } });
  }

  list(userId: string, role: RoleCode) {
    const where = role === RoleCode.MAINTENANCE_TECHNICIAN ? { assignedToId: userId } :
      role === RoleCode.EV_OWNER ? { reportedById: userId } : {};
    return this.prisma.maintenanceTicket.findMany({ where, include: {
      charger: { include: { station: true } },
      reportedBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true, email: true } },
    }, orderBy: [{ status: 'asc' }, { openedAt: 'desc' }] });
  }

  async create(actorId: string, role: RoleCode, dto: CreateTicketDto) {
    if (!([RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR, RoleCode.ADMIN] as string[]).includes(role)) throw new ForbiddenException('Only EV owners and station staff can report faults');
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${dto.chargerId} FOR UPDATE`;
      const charger = await tx.charger.findUnique({ where: { id: dto.chargerId }, select: { id: true, status: true } });
      if (!charger) throw new NotFoundException('Charger not found');
      const duplicate = await tx.maintenanceTicket.findFirst({ where: { chargerId: dto.chargerId, status: { not: 'RESOLVED' } } });
      if (duplicate) throw new ConflictException(`An open maintenance ticket already exists (${duplicate.ticketNo})`);

      const ticket = await tx.maintenanceTicket.create({ data: { ticketNo: createReference('MT'), chargerId: dto.chargerId, reportedById: actorId, description: dto.description, priority: dto.priority } });
      const now = new Date();
      // Cancel reservations that have not started a session. A booking already linked
      // to a session remains auditable and may complete its safe stop/disconnect flow.
      const impactedBookings = await tx.booking.findMany({
        where: {
          chargerId: dto.chargerId,
          status: 'CONFIRMED',
          endAt: { gt: now },
          session: { is: null },
        },
        select: { id: true, bookingRef: true, userId: true },
      });
      if (impactedBookings.length) {
        await tx.booking.updateMany({
          where: { id: { in: impactedBookings.map((booking) => booking.id) }, status: 'CONFIRMED' },
          data: { status: 'CANCELLED', cancellationReason: `Cancelled because charger fault ticket ${ticket.ticketNo} was opened` },
        });
      }
      await recordChargerStatus(tx, dto.chargerId, ChargerStatus.FAULTY, actorId, `Fault reported: ${ticket.ticketNo}`);
      return { ticket, impactedBookings };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const faultCharger = await this.prisma.charger.findUnique({ where: { id: dto.chargerId }, select: { stationId: true, chargerCode: true, status: true } });
    if (faultCharger) this.events.emitChargerStatus(faultCharger.stationId, { chargerId: dto.chargerId, chargerCode: faultCharger.chargerCode, status: faultCharger.status });
    for (const booking of result.impactedBookings) {
      await this.bookingJobs.removeBookingJobs(booking.id);
      await this.audit.record({ actorId, action: 'CANCEL_DUE_TO_CHARGER_FAULT', entity: 'Booking', entityId: booking.id, metadata: { bookingRef: booking.bookingRef, ticketNo: result.ticket.ticketNo } });
      await this.notifications.notify({ userId: booking.userId, type: 'BOOKING_CANCELLED', title: 'Booking cancelled due to charger fault', message: `Booking ${booking.bookingRef} was cancelled because the charger is unavailable for maintenance. Please select another charger.`, entityType: 'Booking', entityId: booking.id });
    }
    await this.audit.record({ actorId, action: 'CREATE_FAULT', entity: 'MaintenanceTicket', entityId: result.ticket.id, metadata: { ticketNo: result.ticket.ticketNo, cancelledBookings: result.impactedBookings.length } });
    await this.notifications.notify({ userId: actorId, type: 'MAINTENANCE_REPORTED', title: 'Fault report received', message: `Ticket ${result.ticket.ticketNo} was created and the charger has been marked unavailable. ${result.impactedBookings.length} unstarted booking(s) were cancelled and their owners notified.`, entityType: 'MaintenanceTicket', entityId: result.ticket.id });
    return { ...result.ticket, cancelledBookings: result.impactedBookings.length };
  }

  async assign(id: string, actorId: string, dto: AssignTicketDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const initial = await tx.maintenanceTicket.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Ticket not found');
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${initial.chargerId} FOR UPDATE`;
      const [ticket, technician] = await Promise.all([
        tx.maintenanceTicket.findUnique({ where: { id } }),
        tx.user.findFirst({ where: { id: dto.technicianId, roleCode: RoleCode.MAINTENANCE_TECHNICIAN, isActive: true } }),
      ]);
      if (!technician) throw new NotFoundException('Active maintenance technician not found');
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.status === TicketStatus.RESOLVED) throw new ConflictException('Resolved tickets cannot be reassigned');
      const now = new Date();
      const updated = await tx.maintenanceTicket.update({
        where: { id },
        data: { assignedToId: dto.technicianId, assignedAt: now, status: TicketStatus.IN_PROGRESS },
      });
      const connectedSession = await tx.chargingSession.findFirst({
        where: { chargerId: ticket.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null },
        select: { id: true },
      });
      // Keep a connected charger faulted until the vehicle is safely disconnected.
      // Otherwise, make the technician's active repair state explicit.
      await recordChargerStatus(
        tx,
        ticket.chargerId,
        connectedSession ? ChargerStatus.FAULTY : ChargerStatus.UNDER_MAINTENANCE,
        actorId,
        connectedSession ? 'Technician assigned while a vehicle remains connected; charger stays faulted' : 'Technician assigned; charger moved under maintenance',
      );
      return { ticket: updated, ticketNo: ticket.ticketNo, reportedById: ticket.reportedById, chargerId: ticket.chargerId };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const charger = await this.prisma.charger.findUnique({ where: { id: result.chargerId }, select: { stationId: true, chargerCode: true, status: true } });
    if (charger) this.events.emitChargerStatus(charger.stationId, { chargerId: result.chargerId, chargerCode: charger.chargerCode, status: charger.status });
    await this.audit.record({ actorId, action: 'ASSIGN', entity: 'MaintenanceTicket', entityId: id, metadata: { technicianId: dto.technicianId } });
    await this.notifications.notify({ userId: dto.technicianId, type: 'MAINTENANCE_ASSIGNED', title: 'Maintenance ticket assigned', message: `Ticket ${result.ticketNo} has been assigned to you.`, entityType: 'MaintenanceTicket', entityId: id });
    await this.notifications.notify({ userId: result.reportedById, type: 'MAINTENANCE_PROGRESS', title: 'Technician assigned', message: `A technician has been assigned to ticket ${result.ticketNo}.`, entityType: 'MaintenanceTicket', entityId: id });
    return result.ticket;
  }

  async updateStatus(id: string, actorId: string, role: RoleCode, dto: UpdateTicketStatusDto) {
    const ticket = await this.prisma.maintenanceTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (role === RoleCode.MAINTENANCE_TECHNICIAN && ticket.assignedToId !== actorId) throw new ForbiddenException('Technicians may update only tickets assigned to them');
    if (ticket.status === TicketStatus.RESOLVED) throw new ConflictException('Resolved tickets are closed');
    if (ticket.status === TicketStatus.OPEN && dto.status !== TicketStatus.IN_PROGRESS) throw new ConflictException('A ticket must move from Open to In Progress before it can be resolved');
    if (ticket.status === TicketStatus.IN_PROGRESS && dto.status !== TicketStatus.RESOLVED) throw new ConflictException('An in-progress ticket can only move to Resolved');
    if (dto.status === TicketStatus.IN_PROGRESS && !ticket.assignedToId) throw new ConflictException('Assign a technician before work starts');
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${ticket.chargerId} FOR UPDATE`;
      const freshTicket = await tx.maintenanceTicket.findUnique({ where: { id } });
      if (!freshTicket || freshTicket.status === TicketStatus.RESOLVED) throw new ConflictException('Ticket has already been resolved');
      if (role === RoleCode.MAINTENANCE_TECHNICIAN && freshTicket.assignedToId !== actorId) throw new ForbiddenException('Technicians may update only tickets assigned to them');
      if (freshTicket.status === TicketStatus.OPEN && dto.status !== TicketStatus.IN_PROGRESS) throw new ConflictException('A ticket must move from Open to In Progress before it can be resolved');
      if (freshTicket.status === TicketStatus.IN_PROGRESS && dto.status !== TicketStatus.RESOLVED) throw new ConflictException('An in-progress ticket can only move to Resolved');
      if (dto.status === TicketStatus.IN_PROGRESS && !freshTicket.assignedToId) throw new ConflictException('Assign a technician before work starts');
      const result = await tx.maintenanceTicket.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === TicketStatus.RESOLVED ? { resolvedAt: now, downtimeMinutes: Math.max(0, Math.round((now.getTime() - freshTicket.openedAt.getTime()) / 60000)) } : {}),
        },
      });
      if (dto.status === TicketStatus.RESOLVED) {
        const otherOpen = await tx.maintenanceTicket.count({ where: { chargerId: ticket.chargerId, id: { not: id }, status: { not: TicketStatus.RESOLVED } } });
        const [connectedSession, activeBooking] = await Promise.all([
          tx.chargingSession.findFirst({ where: { chargerId: ticket.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null }, select: { status: true } }),
          tx.booking.findFirst({ where: { chargerId: ticket.chargerId, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } } }),
        ]);
        if (otherOpen === 0) {
          const nextStatus = connectedSession?.status === 'IN_PROGRESS'
            ? ChargerStatus.CHARGING
            : connectedSession || activeBooking
              ? ChargerStatus.RESERVED
              : ChargerStatus.AVAILABLE;
          const reason = connectedSession
            ? 'Maintenance resolved; connected session remains active'
            : activeBooking
              ? 'Maintenance resolved; active reservation remains'
              : 'Maintenance ticket resolved; charger reactivated';
          await recordChargerStatus(tx, ticket.chargerId, nextStatus, actorId, reason);
        }
      }
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    const affected = await this.prisma.charger.findUnique({ where: { id: ticket.chargerId }, select: { stationId: true, chargerCode: true, status: true } });
    if (affected) this.events.emitChargerStatus(affected.stationId, { chargerId: ticket.chargerId, chargerCode: affected.chargerCode, status: affected.status });
    await this.audit.record({ actorId, action: 'STATUS_CHANGE', entity: 'MaintenanceTicket', entityId: id, metadata: { status: dto.status, notes: dto.notes } });
    await this.notifications.notify({ userId: ticket.reportedById, type: dto.status === TicketStatus.RESOLVED ? 'MAINTENANCE_RESOLVED' : 'MAINTENANCE_PROGRESS', title: dto.status === TicketStatus.RESOLVED ? 'Maintenance resolved' : 'Maintenance in progress', message: `Ticket ${ticket.ticketNo} is now ${dto.status.toLowerCase().replace('_', ' ')}.`, entityType: 'MaintenanceTicket', entityId: id });
    return updated;
  }
}
