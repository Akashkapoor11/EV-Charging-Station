import { UnauthorizedException } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service';

describe('AuthService.refresh token rotation', () => {
  function setup(updateCounts: number[]) {
    const currentRefreshToken = 'old-refresh-token';
    const oldHash = createHash('sha256').update(currentRefreshToken).digest('hex');
    const user = {
      id: 'owner-1', name: 'Demo Owner', email: 'owner@greenhub.demo',
      roleCode: RoleCode.EV_OWNER, isActive: true, refreshTokenHash: oldHash,
    };
    let signed = 0;
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({ sub: user.id, type: 'refresh' }),
      signAsync: jest.fn().mockImplementation(async () => `issued-token-${++signed}`),
    };
    const config = {
      getOrThrow: jest.fn((key: string) => key === 'JWT_ACCESS_SECRET' ? 'a'.repeat(40) : 'b'.repeat(40)),
      get: jest.fn((key: string) => key === 'ACCESS_TOKEN_TTL' ? '15m' : '7d'),
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        updateMany: jest.fn().mockImplementation(async () => ({ count: updateCounts.shift() ?? 0 })),
        update: jest.fn().mockResolvedValue(undefined),
      },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    return { service: new AuthService(prisma as never, jwt as never, config as never, audit as never), prisma, currentRefreshToken, oldHash };
  }

  it('rotates the stored hash with a compare-and-swap condition', async () => {
    const { service, prisma, currentRefreshToken, oldHash } = setup([1]);
    const result = await service.refresh(currentRefreshToken);
    expect(result.user.id).toBe('owner-1');
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'owner-1', refreshTokenHash: oldHash },
      data: { refreshTokenHash: expect.any(String) },
    });
  });

  it('rejects a refresh request when another request has already rotated the token', async () => {
    const { service, prisma, currentRefreshToken } = setup([0]);
    await expect(service.refresh(currentRefreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
  });
});
