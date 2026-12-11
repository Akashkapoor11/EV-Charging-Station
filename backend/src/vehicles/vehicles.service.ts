import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { AuditService } from '../audit.service';

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}
  list(ownerId: string) { return this.prisma.vehicle.findMany({ where: { ownerId, isActive: true }, orderBy: { createdAt: 'desc' } }); }
  async create(ownerId: string, dto: CreateVehicleDto) {
    const registrationNo = dto.registrationNo.toUpperCase().replace(/\s+/g, '');
    if (await this.prisma.vehicle.findUnique({ where: { registrationNo } })) throw new ConflictException('Vehicle registration already exists');
    const vehicle = await this.prisma.vehicle.create({ data: { ...dto, registrationNo, ownerId } });
    await this.audit.record({ actorId: ownerId, action: 'CREATE', entity: 'Vehicle', entityId: vehicle.id });
    return vehicle;
  }
  async remove(ownerId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      // This row lock is shared by booking creation/rescheduling and session start.
      // It prevents a concurrent workflow from using a vehicle while it is deactivated.
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      const vehicle = await tx.vehicle.findFirst({ where: { id, ownerId, isActive: true } });
      if (!vehicle) throw new NotFoundException('Active vehicle not found');
      const [upcomingBookings, connectedSessions] = await Promise.all([
        tx.booking.count({ where: { vehicleId: id, status: 'CONFIRMED', endAt: { gt: new Date() } } }),
        tx.chargingSession.count({ where: { vehicleId: id, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } }),
      ]);
      if (upcomingBookings) throw new ConflictException('Cancel upcoming bookings before deactivating this vehicle');
      if (connectedSessions) throw new ConflictException('Disconnect the vehicle from its charger before deactivating this vehicle');
      await tx.vehicle.update({ where: { id }, data: { isActive: false } });
    });
    await this.audit.record({ actorId: ownerId, action: 'DEACTIVATE', entity: 'Vehicle', entityId: id });
    return { id, isActive: false };
  }
}
