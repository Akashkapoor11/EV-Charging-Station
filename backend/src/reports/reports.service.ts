import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type DayPartKey = 'NIGHT' | 'MORNING' | 'AFTERNOON' | 'EVENING';

const DAY_PARTS: Array<{ key: DayPartKey; label: string }> = [
  { key: 'NIGHT', label: 'Night (00:00–05:59)' },
  { key: 'MORNING', label: 'Morning (06:00–11:59)' },
  { key: 'AFTERNOON', label: 'Afternoon (12:00–17:59)' },
  { key: 'EVENING', label: 'Evening (18:00–23:59)' },
];

function formatterForTimeZone(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
  } catch {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });
  }
}

function dayPartForHour(hour: number): DayPartKey {
  if (hour < 6) return 'NIGHT';
  if (hour < 12) return 'MORNING';
  if (hour < 18) return 'AFTERNOON';
  return 'EVENING';
}

/**
 * Split an instant range into station-local dayparts at one-minute granularity.
 * This avoids incorrectly assigning a session that crosses a 06:00/12:00/18:00
 * boundary entirely to the daypart in which it started.
 */
export function accumulateDayParts(startMs: number, endMs: number, formatter: Intl.DateTimeFormat) {
  const totals: Record<DayPartKey, number> = { NIGHT: 0, MORNING: 0, AFTERNOON: 0, EVENING: 0 };
  let cursor = startMs;
  while (cursor < endMs) {
    const nextMinute = (Math.floor(cursor / 60_000) + 1) * 60_000;
    const segmentEnd = Math.min(endMs, nextMinute);
    const midpoint = cursor + (segmentEnd - cursor) / 2;
    const hour = Number(formatter.format(new Date(midpoint)));
    totals[dayPartForHour(Number.isFinite(hour) ? hour : 0)] += (segmentEnd - cursor) / 60_000;
    cursor = segmentEnd;
  }
  return totals;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(days = 30) {
    const safeDays = Math.min(365, Math.max(1, Math.floor(days) || 30));
    const from = new Date(Date.now() - safeDays * 86_400_000);
    const [stations, chargerRows, bookings, sessions, invoices, openFaults, activeBookings, connectedSessions] = await Promise.all([
      this.prisma.station.count({ where: { isActive: true } }),
      this.prisma.charger.findMany({ where: { station: { isActive: true } }, select: { id: true, status: true } }),
      this.prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.chargingSession.findMany({ where: { startedAt: { gte: from }, status: 'COMPLETED' }, include: { invoice: true, station: true } }),
      this.prisma.invoice.findMany({ where: { createdAt: { gte: from } }, select: { totalAmount: true, paymentStatus: true } }),
      this.prisma.maintenanceTicket.count({ where: { status: { not: 'RESOLVED' } } }),
      this.prisma.booking.findMany({ where: { status: 'CONFIRMED', startAt: { lte: new Date() }, endAt: { gt: new Date() } }, select: { chargerId: true } }),
      this.prisma.chargingSession.findMany({ where: { status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null }, select: { chargerId: true } }),
    ]);
    const busyIds = new Set([...activeBookings.map((x) => x.chargerId), ...connectedSessions.map((x) => x.chargerId)]);
    const byStatus: Record<string, number> = {};
    for (const charger of chargerRows) {
      const effective = charger.status === 'AVAILABLE' && busyIds.has(charger.id) ? 'RESERVED' : charger.status;
      byStatus[effective] = (byStatus[effective] || 0) + 1;
    }
    const bookingByStatus = Object.fromEntries(bookings.map((x) => [x.status, x._count._all]));
    const revenue = invoices.reduce((sum, invoice) => sum + Number(invoice.totalAmount), 0);
    const energy = sessions.reduce((sum, session) => sum + session.energyKwh, 0);
    const paidRevenue = invoices.filter((x) => x.paymentStatus === 'PAID').reduce((sum, x) => sum + Number(x.totalAmount), 0);
    const daily = new Map<string, { date: string; revenue: number; energyKwh: number; sessions: number }>();
    for (const session of sessions) {
      const date = session.startedAt.toISOString().slice(0, 10);
      const item = daily.get(date) || { date, revenue: 0, energyKwh: 0, sessions: 0 };
      item.revenue += Number(session.invoice?.totalAmount || 0);
      item.energyKwh += session.energyKwh;
      item.sessions += 1;
      daily.set(date, item);
    }
    return {
      periodDays: safeDays,
      stations,
      chargers: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), byStatus },
      bookings: { total: Object.values(bookingByStatus).reduce((a, b) => a + b, 0), byStatus: bookingByStatus },
      sessions: sessions.length,
      energyDeliveredKwh: Number(energy.toFixed(2)),
      billedRevenue: Number(revenue.toFixed(2)),
      paidRevenue: Number(paidRevenue.toFixed(2)),
      unpaidInvoices: invoices.filter((x) => x.paymentStatus === 'UNPAID').length,
      openFaults,
      daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  async utilization(from?: string, to?: string) {
    const { start, end } = this.dateRange(from, to);
    const minutes = Math.max(1, (end.getTime() - start.getTime()) / 60_000);
    const stations = await this.prisma.station.findMany({
      where: { isActive: true },
      include: {
        chargers: { select: { id: true, status: true } },
        sessions: {
          where: {
            status: { in: ['IN_PROGRESS', 'COMPLETED'] },
            startedAt: { lt: end },
            OR: [{ completedAt: null }, { completedAt: { gt: start } }],
          },
          select: { startedAt: true, completedAt: true },
        },
      },
    });

    const capacityCache = new Map<string, ReturnType<typeof accumulateDayParts>>();
    return stations.map((station) => {
      const timeZone = station.timeZone || 'Asia/Kolkata';
      const formatter = formatterForTimeZone(timeZone);
      let capacityByPart = capacityCache.get(timeZone);
      if (!capacityByPart) {
        capacityByPart = accumulateDayParts(start.getTime(), end.getTime(), formatter);
        capacityCache.set(timeZone, capacityByPart);
      }
      const usedByPart: Record<DayPartKey, number> = { NIGHT: 0, MORNING: 0, AFTERNOON: 0, EVENING: 0 };

      for (const session of station.sessions) {
        const actualStart = Math.max(session.startedAt.getTime(), start.getTime());
        const actualEnd = Math.min((session.completedAt || new Date()).getTime(), end.getTime());
        if (actualEnd <= actualStart) continue;
        const contribution = accumulateDayParts(actualStart, actualEnd, formatter);
        for (const part of DAY_PARTS) usedByPart[part.key] += contribution[part.key];
      }

      const usedMinutes = Object.values(usedByPart).reduce((sum, value) => sum + value, 0);
      const capacityMinutes = Math.max(1, station.chargers.length * minutes);
      const byTimeOfDay = DAY_PARTS.map((part) => {
        const used = usedByPart[part.key];
        const capacity = station.chargers.length * capacityByPart[part.key];
        return {
          dayPart: part.key,
          label: part.label,
          usedMinutes: Math.round(used),
          capacityMinutes: Math.round(capacity),
          utilizationPercent: capacity > 0 ? Number(Math.min(100, (used / capacity) * 100).toFixed(2)) : 0,
        };
      });

      return {
        stationId: station.id,
        station: station.name,
        city: station.city,
        timeZone: station.timeZone,
        chargerCount: station.chargers.length,
        usedMinutes: Math.round(usedMinutes),
        availableCapacityMinutes: Math.round(capacityMinutes),
        utilizationPercent: Number(Math.min(100, (usedMinutes / capacityMinutes) * 100).toFixed(2)),
        byTimeOfDay,
      };
    });
  }

  async revenue(from?: string, to?: string) {
    const { start, end } = this.dateRange(from, to);
    const sessions = await this.prisma.chargingSession.findMany({
      where: { status: 'COMPLETED', completedAt: { gte: start, lte: end } },
      include: { station: true, invoice: true },
    });
    const grouped = new Map<string, { stationId: string; station: string; city: string; sessions: number; energyKwh: number; revenue: number; paidRevenue: number }>();
    for (const session of sessions) {
      const item = grouped.get(session.stationId) || { stationId: session.stationId, station: session.station.name, city: session.station.city, sessions: 0, energyKwh: 0, revenue: 0, paidRevenue: 0 };
      item.sessions += 1;
      item.energyKwh += session.energyKwh;
      item.revenue += Number(session.invoice?.totalAmount || 0);
      if (session.invoice?.paymentStatus === 'PAID') item.paidRevenue += Number(session.invoice.totalAmount);
      grouped.set(session.stationId, item);
    }
    return [...grouped.values()].map((item) => ({
      ...item,
      energyKwh: Number(item.energyKwh.toFixed(2)),
      revenue: Number(item.revenue.toFixed(2)),
      paidRevenue: Number(item.paidRevenue.toFixed(2)),
    }));
  }

  private dateRange(from?: string, to?: string) {
    const start = from ? new Date(from) : new Date(Date.now() - 30 * 86_400_000);
    const end = to ? new Date(to) : new Date();
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new BadRequestException('Report date range must contain valid ISO date values');
    if (end <= start) throw new BadRequestException('Report end date must be after its start date');
    if (end.getTime() - start.getTime() > 366 * 86_400_000) throw new BadRequestException('Report date range cannot exceed 366 days');
    return { start, end };
  }

  async faults() {
    const now = new Date();
    const [tickets, allTickets] = await Promise.all([
      this.prisma.maintenanceTicket.findMany({
        where: { status: { not: 'RESOLVED' } },
        include: { charger: { include: { station: true } }, assignedTo: { select: { name: true } } },
        orderBy: { openedAt: 'asc' },
      }),
      this.prisma.maintenanceTicket.findMany({ select: { openedAt: true, resolvedAt: true, downtimeMinutes: true } }),
    ]);
    const openDowntimeMinutes = tickets.reduce((sum, ticket) => sum + Math.max(0, Math.round((now.getTime() - ticket.openedAt.getTime()) / 60_000)), 0);
    const totalDowntimeMinutes = allTickets.reduce((sum, ticket) => {
      if (ticket.resolvedAt) return sum + Math.max(0, ticket.downtimeMinutes);
      return sum + Math.max(0, Math.round((now.getTime() - ticket.openedAt.getTime()) / 60_000));
    }, 0);
    return {
      openCount: tickets.length,
      criticalCount: tickets.filter((ticket) => ticket.priority === 'CRITICAL').length,
      openDowntimeMinutes,
      totalDowntimeMinutes,
      resolvedCount: allTickets.filter((ticket) => ticket.resolvedAt !== null).length,
      tickets,
    };
  }

  async bookings(days?: number) {
    const groups = await this.prisma.booking.groupBy({ by: ['status'], _count: { _all: true } });
    const from = days ? new Date(Date.now() - days * 86_400_000) : undefined;
    const recent = await this.prisma.booking.findMany({
      where: from ? { createdAt: { gte: from } } : undefined,
      include: { station: true, charger: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { counts: Object.fromEntries(groups.map((x) => [x.status, x._count._all])), recent };
  }
}
