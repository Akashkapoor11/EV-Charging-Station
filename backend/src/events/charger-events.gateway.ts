import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { RoleCode } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    // Read at request time because ConfigModule loads .env after decorators are evaluated.
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      const allowed = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((value) => value.trim());
      callback(null, !origin || allowed.includes(origin));
    },
    credentials: true,
  },
})
export class ChargerEventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(ChargerEventsGateway.name);

  constructor(private readonly jwt: JwtService, private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token || client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (!token) throw new Error('Missing access token');
      const payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET') });
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, isActive: true, roleCode: true } });
      if (!user?.isActive || payload.type !== 'access') throw new Error('Inactive or invalid account');
      client.data.user = user;
      client.emit('realtime:ready', { connected: true, namespace: '/realtime' });
    } catch {
      client.emit('realtime:error', { message: 'Authentication required' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Realtime client disconnected: ${client.id}`);
  }

  @SubscribeMessage('station:subscribe')
  async subscribeStation(@ConnectedSocket() client: Socket, @MessageBody() payload: { stationId: string }) {
    const user = client.data.user as { id: string; roleCode: RoleCode } | undefined;
    if (!user || !payload?.stationId) return { ok: false };
    const staffRoles: RoleCode[] = [RoleCode.ADMIN, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER];
    if (!staffRoles.includes(user.roleCode)) return { ok: false, message: 'Station-room subscriptions are limited to network operations roles' };
    client.join(`station:${payload.stationId}`);
    return { ok: true, stationId: payload.stationId };
  }

  emitChargerStatus(stationId: string, data: Record<string, unknown>) {
    const emittedAt = new Date().toISOString();
    this.server?.to(`station:${stationId}`).emit('charger:status', { ...data, emittedAt });
    // Broadcast only availability fields to authenticated clients; do not leak booking refs or notes.
    this.server?.emit('network:status-changed', {
      stationId,
      chargerId: data.chargerId,
      chargerCode: data.chargerCode,
      status: data.status,
      emittedAt,
    });
  }

  emitSessionUpdate(stationId: string, data: Record<string, unknown>) {
    const emittedAt = new Date().toISOString();
    this.server?.to(`station:${stationId}`).emit('session:updated', { ...data, stationId, emittedAt });
    // The network-wide event is only an invalidation hint, not session or customer data.
    this.server?.emit('network:session-changed', { stationId, type: data.type || data.status || 'UPDATED', emittedAt });
  }
}
