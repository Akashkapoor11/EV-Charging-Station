import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';

describe('NotificationsService', () => {
  const prisma = {
    notification: {
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  } as unknown as PrismaService;
  let service: NotificationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new NotificationsService(prisma);
  });

  it('scopes notification lists to the authenticated owner', async () => {
    (prisma.notification.findMany as jest.Mock).mockResolvedValue([]);
    await service.listForUser('user-1', true);
    expect(prisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1', readAt: null },
      take: 50,
      orderBy: { createdAt: 'desc' },
    }));
  });

  it('marks only the owner notification as read', async () => {
    (prisma.notification.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.notification.findFirst as jest.Mock).mockResolvedValue({ id: 'n-1', userId: 'user-1', readAt: new Date() });
    const result = await service.markRead('user-1', 'n-1');
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'n-1', userId: 'user-1', readAt: null } }));
    expect(result.changed).toBe(true);
  });

  it('does not throw from a post-commit notification side effect', async () => {
    (prisma.notification.create as jest.Mock).mockRejectedValue(new Error('database unavailable'));
    const result = await service.notify({ userId: 'user-1', type: 'BOOKING_CONFIRMED', title: 'Confirmed', message: 'Booking confirmed' });
    expect(result).toBeNull();
  });
});
