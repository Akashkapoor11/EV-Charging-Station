import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() {
    return this.prisma.user.findMany({
      select: { id: true, name: true, email: true, phone: true, roleCode: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: CreateUserDto, actorId: string) {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email already exists');
    const user = await this.prisma.user.create({
      data: { name: dto.name, email, phone: dto.phone, passwordHash: await bcrypt.hash(dto.password, 12), roleCode: dto.roleCode },
      select: { id: true, name: true, email: true, roleCode: true, isActive: true },
    });
    await this.audit.record({ actorId, action: 'CREATE', entity: 'User', entityId: user.id });
    return user;
  }

  async deactivate(id: string, actorId: string) {
    if (id === actorId) throw new ConflictException('Administrators cannot deactivate their own account');
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const result = await this.prisma.user.update({ where: { id }, data: { isActive: false, refreshTokenHash: null } });
    await this.audit.record({ actorId, action: 'DEACTIVATE', entity: 'User', entityId: id });
    return { id: result.id, isActive: result.isActive };
  }

  async reactivate(id: string, actorId: string) {
    if (id === actorId) throw new ConflictException('Cannot reactivate your own account via this endpoint');
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.isActive) throw new ConflictException('User account is already active');
    const result = await this.prisma.user.update({ where: { id }, data: { isActive: true } });
    await this.audit.record({ actorId, action: 'REACTIVATE', entity: 'User', entityId: id });
    return { id: result.id, isActive: result.isActive };
  }
}
