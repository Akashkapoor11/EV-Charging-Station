import { AuditService } from './audit.service';
import { PrismaService } from './prisma/prisma.service';

describe('AuditService', () => {
  const prisma = { auditLog: { findMany: jest.fn(), create: jest.fn() } } as unknown as PrismaService;
  let service: AuditService;

  beforeEach(() => { jest.clearAllMocks(); service = new AuditService(prisma); });

  it('returns recent filtered records with actor identity', async () => {
    (prisma.auditLog.findMany as jest.Mock).mockResolvedValue([]);
    await service.list({ entity: 'Booking', action: 'CREATE', take: 10 });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { entity: 'Booking', action: 'CREATE' },
      take: 10,
      include: { actor: { select: { id: true, name: true, email: true } } },
    }));
  });

  it('caps audit queries at 250 records', async () => {
    (prisma.auditLog.findMany as jest.Mock).mockResolvedValue([]);
    await service.list({ take: 1000 });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 250 }));
  });
});
