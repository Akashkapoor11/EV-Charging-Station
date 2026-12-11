import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ChargerStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { CreateChargerDto } from './dto/create-charger.dto';
import { CreateStationDto } from './dto/create-station.dto';
import { UpdateChargerStatusDto } from './dto/update-charger-status.dto';
import { recordChargerStatus } from '../common/utils/charger-status';
import { ChargerEventsGateway } from '../events/charger-events.gateway';

@Injectable()
export class StationsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly events: ChargerEventsGateway) {}

  async list(query: { city?: string; connectorType?: string; availableOnly?: boolean }) {
    const filters: Prisma.StationWhereInput[] = [{ isActive: true }];
    if (query.city?.trim()) {
      const term = query.city.trim();
      filters.push({ OR: [{ city: { contains: term, mode: 'insensitive' } }, { name: { contains: term, mode: 'insensitive' } }] });
    }
    if (query.connectorType?.trim()) filters.push({ chargers: { some: { connectorType: { equals: query.connectorType.trim(), mode: 'insensitive' } } } });
    const stations = await this.prisma.station.findMany({
      where: { AND: filters },
      include: { chargers: { orderBy: { chargerCode: 'asc' } } },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
    const now = new Date();
    const [busyBookings, activeSessions] = await Promise.all([
      this.prisma.booking.findMany({ where: { status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } }, select: { chargerId: true } }),
      this.prisma.chargingSession.findMany({ where: { status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null }, select: { chargerId: true } }),
    ]);
    const connectedSessionChargerIds = new Set(activeSessions.map((row) => row.chargerId));
    const busy = new Set([...busyBookings.map((row) => row.chargerId), ...connectedSessionChargerIds]);
    const normalizedConnector = query.connectorType?.trim().toLowerCase();
    const enriched = stations.map((station) => {
      const matchingChargers = normalizedConnector
        ? station.chargers.filter((charger) => charger.connectorType.toLowerCase() === normalizedConnector)
        : station.chargers;
      const chargers = matchingChargers.map((charger) => ({
        ...charger,
        effectiveStatus: charger.status === ChargerStatus.AVAILABLE && busy.has(charger.id) ? ChargerStatus.RESERVED : charger.status,
        hasConnectedSession: connectedSessionChargerIds.has(charger.id),
      }));
      return {
        ...station,
        chargers,
        availableChargers: chargers.filter((charger) => charger.effectiveStatus === ChargerStatus.AVAILABLE).length,
      };
    });
    return query.availableOnly ? enriched.filter((station) => station.availableChargers > 0) : enriched;
  }

  async get(id: string) {
    const now = new Date();
    const station = await this.prisma.station.findUnique({ where: { id }, include: { chargers: true, tariffs: { where: { isActive: true, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] }, orderBy: { effectiveFrom: 'desc' }, take: 1 } } });
    if (!station) throw new NotFoundException('Station not found');
    return station;
  }

  async create(dto: CreateStationDto, actorId: string) {
    const code = dto.stationCode.trim().toUpperCase();
    if (dto.timeZone) {
      try { new Intl.DateTimeFormat('en-US', { timeZone: dto.timeZone }).format(new Date()); }
      catch { throw new BadRequestException('timeZone must be a valid IANA time-zone identifier'); }
    }
    if (await this.prisma.station.findUnique({ where: { stationCode: code } })) throw new ConflictException('Station code already exists');
    const station = await this.prisma.station.create({ data: { ...dto, stationCode: code, country: dto.country || 'India', timeZone: dto.timeZone || 'Asia/Kolkata' } });
    await this.audit.record({ actorId, action: 'CREATE', entity: 'Station', entityId: station.id });
    return station;
  }

  async deactivate(id: string, actorId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${id} FOR UPDATE`;
      const station = await tx.station.findUnique({ where: { id }, include: { chargers: { select: { id: true } } } });
      if (!station) throw new NotFoundException('Station not found');
      for (const charger of [...station.chargers].sort((a, b) => a.id.localeCompare(b.id))) {
        await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${charger.id} FOR UPDATE`;
      }
      const [connectedSessions, upcomingBookings] = await Promise.all([
        tx.chargingSession.count({ where: { stationId: id, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } }),
        tx.booking.count({ where: { stationId: id, status: 'CONFIRMED', endAt: { gt: new Date() } } }),
      ]);
      if (connectedSessions) throw new ConflictException('Station has a vehicle connected to a charger; disconnect it before deactivation');
      if (upcomingBookings) throw new ConflictException('Station has confirmed upcoming bookings; cancel or move them before deactivation');
      await tx.station.update({ where: { id }, data: { isActive: false } });
      return { id, isActive: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.record({ actorId, action: 'DEACTIVATE', entity: 'Station', entityId: id });
    return result;
  }

  async addCharger(stationId: string, dto: CreateChargerDto, actorId: string) {
    const chargerCode = dto.chargerCode.trim().toUpperCase();
    const charger = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${stationId} FOR UPDATE`;
      const station = await tx.station.findUnique({ where: { id: stationId }, select: { id: true, isActive: true } });
      if (!station?.isActive) throw new NotFoundException('Active station not found');
      if (await tx.charger.findUnique({ where: { chargerCode } })) throw new ConflictException('Charger code already exists');
      const created = await tx.charger.create({ data: { ...dto, chargerCode, stationId } });
      await tx.chargerStatusHistory.create({ data: { chargerId: created.id, previous: null, next: ChargerStatus.AVAILABLE, changedById: actorId, reason: 'Charger registered' } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.record({ actorId, action: 'CREATE', entity: 'Charger', entityId: charger.id });
    this.events.emitChargerStatus(stationId, { chargerId: charger.id, chargerCode: charger.chargerCode, status: charger.status, reason: 'Charger registered' });
    return charger;
  }

  async updateChargerStatus(chargerId: string, dto: UpdateChargerStatusDto, actorId: string) {
    if (([ChargerStatus.RESERVED, ChargerStatus.CHARGING] as string[]).includes(dto.status)) throw new ConflictException('Reserved and Charging states are managed by booking/session workflows');
    if (([ChargerStatus.FAULTY, ChargerStatus.UNDER_MAINTENANCE] as string[]).includes(dto.status)) {
      throw new ConflictException('Report or assign a maintenance ticket to move a charger into Faulty or Under Maintenance; this workflow also handles affected bookings and customer notifications');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${chargerId} FOR UPDATE`;
      const charger = await tx.charger.findUnique({ where: { id: chargerId } });
      if (!charger) throw new NotFoundException('Charger not found');
      if (([ChargerStatus.FAULTY, ChargerStatus.UNDER_MAINTENANCE] as string[]).includes(dto.status)) {
        const connected = await tx.chargingSession.count({ where: { chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } });
        if (connected) throw new ConflictException('A connected vehicle is using this charger; report the fault through Maintenance so the active session remains auditable');
      }
      if (dto.status === ChargerStatus.AVAILABLE) {
        const [connected, activeBooking, activeTicket] = await Promise.all([
          tx.chargingSession.count({ where: { chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } }),
          tx.booking.count({ where: { chargerId, status: 'CONFIRMED', startAt: { lte: new Date() }, endAt: { gt: new Date() } } }),
          tx.maintenanceTicket.count({ where: { chargerId, status: { not: 'RESOLVED' } } }),
        ]);
        if (connected) throw new ConflictException('The vehicle must be disconnected before making this charger available');
        if (activeBooking) throw new ConflictException('An active booking must complete or be cancelled before making this charger available');
        if (activeTicket) throw new ConflictException('Resolve all maintenance tickets before reactivating this charger');
      }
      await recordChargerStatus(tx, chargerId, dto.status, actorId, dto.reason || 'Status updated by authorized staff');
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.record({ actorId, action: 'STATUS_CHANGE', entity: 'Charger', entityId: chargerId, metadata: { status: dto.status, reason: dto.reason } });
    const updated = await this.prisma.charger.findUnique({ where: { id: chargerId }, include: { station: true } });
    if (updated) this.events.emitChargerStatus(updated.stationId, { chargerId, chargerCode: updated.chargerCode, status: updated.status });
    return updated;
  }
}
