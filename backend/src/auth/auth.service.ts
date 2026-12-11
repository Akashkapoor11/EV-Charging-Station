import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RoleCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('An account with this email already exists');
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: { name: dto.name.trim(), email, phone: dto.phone, passwordHash, roleCode: RoleCode.EV_OWNER },
      select: { id: true, name: true, email: true, roleCode: true },
    });
    await this.audit.record({ actorId: user.id, action: 'REGISTER', entity: 'User', entityId: user.id });
    return this.issueTokens(user);
  }

  async login(emailInput: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: emailInput.toLowerCase().trim() } });
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const result = await this.issueTokens({ id: user.id, name: user.name, email: user.email, roleCode: user.roleCode });
    await this.audit.record({ actorId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id });
    return result;
  }

  async refresh(refreshToken?: string) {
    if (!refreshToken) throw new UnauthorizedException('Refresh session is missing');
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh session expired; sign in again');
    }
    if (payload.type !== 'refresh') throw new UnauthorizedException();
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user?.isActive || !user.refreshTokenHash) throw new UnauthorizedException('Refresh session is no longer active');
    const actual = createHash('sha256').update(refreshToken).digest();
    const expected = Buffer.from(user.refreshTokenHash, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException('Refresh session was rotated or revoked');
    }
    const tokens = await this.createTokenBundle({ id: user.id, name: user.name, email: user.email, roleCode: user.roleCode });
    // Compare-and-swap makes refresh-token rotation single-use even when two
    // refresh requests arrive concurrently with the same cookie.
    const rotated = await this.prisma.user.updateMany({
      where: { id: user.id, refreshTokenHash: user.refreshTokenHash },
      data: { refreshTokenHash: tokens.refreshTokenHash },
    });
    if (rotated.count !== 1) throw new UnauthorizedException('Refresh token has already been rotated or revoked');
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: { id: user.id, name: user.name, email: user.email, roleCode: user.roleCode },
    };
  }

  async logout(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: null } });
    await this.audit.record({ actorId: userId, action: 'LOGOUT', entity: 'User', entityId: userId });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phone: true, roleCode: true, isActive: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  private async createTokenBundle(user: { id: string; name: string; email: string; roleCode: RoleCode }) {
    const payload = { sub: user.id, email: user.email, roleCode: user.roleCode };
    const accessToken = await this.jwt.signAsync({ ...payload, type: 'access' }, {
      secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: (this.config.get<string>('ACCESS_TOKEN_TTL') || '15m') as any,
    });
    const refreshToken = await this.jwt.signAsync({ sub: user.id, type: 'refresh' }, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: (this.config.get<string>('REFRESH_TOKEN_TTL') || '7d') as any,
    });
    return {
      accessToken,
      refreshToken,
      refreshTokenHash: createHash('sha256').update(refreshToken).digest('hex'),
    };
  }

  private async issueTokens(user: { id: string; name: string; email: string; roleCode: RoleCode }) {
    const tokens = await this.createTokenBundle(user);
    await this.prisma.user.update({ where: { id: user.id }, data: { refreshTokenHash: tokens.refreshTokenHash } });
    return {
      accessToken: tokens.accessToken,
      user: { id: user.id, name: user.name, email: user.email, roleCode: user.roleCode },
      refreshToken: tokens.refreshToken,
    };
  }
}
