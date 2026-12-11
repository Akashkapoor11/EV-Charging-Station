import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { CreateTariffDto } from './dto/create-tariff.dto';

@Injectable()
export class TariffsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}
  list(stationId?: string) {
    return this.prisma.tariff.findMany({ where: { isActive: true, ...(stationId ? { stationId } : {}) }, include: { station: { select: { id: true, name: true, city: true } } }, orderBy: { effectiveFrom: 'desc' } });
  }
  async create(stationId: string, dto: CreateTariffDto, actorId: string) {
    if (dto.peakStartTime === dto.peakEndTime) throw new BadRequestException('Peak start and end must differ; equal values would ambiguously represent a 24-hour tariff window');
    if (dto.currency && !/^[A-Z]{3}$/.test(dto.currency)) throw new BadRequestException('Currency must be a three-letter uppercase ISO-style code');
    const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
    if (Number.isNaN(effectiveFrom.getTime())) throw new BadRequestException('Tariff effectiveFrom must be a valid date');
    if (effectiveFrom.getTime() < Date.now() - 60_000) throw new BadRequestException('Backdated tariff changes are not permitted; choose now or a future effective time');
    const tariff = await this.prisma.$transaction(async (tx) => {
      const station = await tx.station.findUnique({ where: { id: stationId, isActive: true }, select: { id: true } });
      if (!station) throw new NotFoundException('Station not found');
      await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${stationId} FOR UPDATE`;
      const latest = await tx.tariff.findFirst({ where: { stationId, isActive: true }, orderBy: { effectiveFrom: 'desc' } });
      if (latest && latest.effectiveFrom.getTime() >= effectiveFrom.getTime()) {
        throw new BadRequestException('A tariff must be scheduled after the latest active tariff; deactivate or correct the existing schedule first');
      }
      // Close the preceding active period exactly when this tariff begins. Historical
      // invoices retain their tariff snapshot and remain reproducible.
      await tx.tariff.updateMany({
        where: { stationId, isActive: true, effectiveTo: null, effectiveFrom: { lt: effectiveFrom } },
        data: { effectiveTo: effectiveFrom },
      });
      return tx.tariff.create({
        data: {
          name: dto.name,
          baseRatePerKwh: dto.baseRatePerKwh,
          peakRatePerKwh: dto.peakRatePerKwh,
          idleFeePerMinute: dto.idleFeePerMinute,
          peakStartTime: dto.peakStartTime,
          peakEndTime: dto.peakEndTime,
          currency: dto.currency || 'INR',
          effectiveFrom,
          stationId,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.record({ actorId, action: 'CREATE', entity: 'Tariff', entityId: tariff.id });
    return tariff;
  }
  async deactivate(id: string, actorId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const initial = await tx.tariff.findUnique({ where: { id } });
      if (!initial) throw new NotFoundException('Tariff not found');
      await tx.$queryRaw`SELECT id FROM "Station" WHERE id = ${initial.stationId} FOR UPDATE`;
      const tariff = await tx.tariff.findUnique({ where: { id } });
      if (!tariff) throw new NotFoundException('Tariff not found');
      if (!tariff.isActive) throw new BadRequestException('Tariff is already inactive');
      const now = new Date();
      const isFuture = tariff.effectiveFrom > now;
      const alreadyExpired = tariff.effectiveTo !== null && tariff.effectiveTo <= now;
      const result = await tx.tariff.update({
        where: { id },
        data: {
          isActive: false,
          // Preserve historical dates. Cancelling a future schedule closes it at its
          // planned start, while deactivating a current tariff ends it immediately.
          effectiveTo: alreadyExpired ? tariff.effectiveTo : isFuture ? tariff.effectiveFrom : now,
        },
      });

      if (isFuture) {
        const [previous, next] = await Promise.all([
          tx.tariff.findFirst({
            where: { stationId: tariff.stationId, isActive: true, effectiveFrom: { lt: tariff.effectiveFrom } },
            orderBy: { effectiveFrom: 'desc' },
          }),
          tx.tariff.findFirst({
            where: { stationId: tariff.stationId, isActive: true, effectiveFrom: { gt: tariff.effectiveFrom } },
            orderBy: { effectiveFrom: 'asc' },
          }),
        ]);
        // Restore the prior tariff's interval when a scheduled change is cancelled.
        // If another future tariff follows, the prior period ends at that next start.
        if (previous) {
          await tx.tariff.update({
            where: { id: previous.id },
            data: { effectiveTo: next?.effectiveFrom ?? null },
          });
        }
      }
      return result;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit.record({ actorId, action: 'DEACTIVATE', entity: 'Tariff', entityId: id });
    return updated;
  }
}
