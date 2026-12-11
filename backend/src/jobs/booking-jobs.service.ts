import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { BookingStatus, ChargerStatus, Prisma } from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { recordChargerStatus } from '../common/utils/charger-status';
import { ChargerEventsGateway } from '../events/charger-events.gateway';
import { NotificationsService } from '../notifications/notifications.service';

const QUEUE_NAME = 'greenhub-booking-jobs';
const NO_SHOW_GRACE_MS = 15 * 60 * 1000;

@Injectable()
export class BookingJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingJobsService.name);
  private queue?: Queue;
  private worker?: Worker;
  private readonly redisConnection: Record<string, unknown>;

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly events: ChargerEventsGateway, private readonly notifications: NotificationsService) {
    const redisUrl = new URL(config.get<string>('REDIS_URL') || 'redis://localhost:6379');
    this.redisConnection = {
      host: redisUrl.hostname || 'localhost',
      port: Number(redisUrl.port || 6379),
      ...(redisUrl.password ? { password: decodeURIComponent(redisUrl.password) } : {}),
      ...(redisUrl.username ? { username: decodeURIComponent(redisUrl.username) } : {}),
      maxRetriesPerRequest: null,
    };
  }

  async onModuleInit() {
    this.queue = new Queue(QUEUE_NAME, { connection: this.redisConnection as any });
    this.queue.on('error', (error) => this.logger.warn(`Booking queue connection error: ${error.message}`));
    this.worker = new Worker(QUEUE_NAME, (job) => this.process(job), { connection: this.redisConnection as any, concurrency: 5 });
    this.worker.on('failed', (job, error) => this.logger.error(`Job ${job?.name} failed: ${error.message}`));
    this.worker.on('error', (error) => this.logger.error(`Booking worker error: ${error.message}`));
    this.logger.log('BullMQ booking worker initialized');
    // Recreate delayed jobs after a Redis flush/recovery or application restart.
    void this.ensurePendingBookingJobs();
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }

  async scheduleBookingJobs(bookingId: string, startAt: Date) {
    if (!this.queue) return;
    try {
      await Promise.all([
        this.queue.remove(`booking-start-${bookingId}`).catch(() => undefined),
        this.queue.remove(`no-show-${bookingId}`).catch(() => undefined),
      ]);
      const now = Date.now();
      if (startAt.getTime() > now) {
        await this.queue.add('activate-booking', { bookingId }, {
          delay: startAt.getTime() - now,
          jobId: `booking-start-${bookingId}`,
          removeOnComplete: 500,
          removeOnFail: 1000,
        });
      }
      const noShowAt = startAt.getTime() + NO_SHOW_GRACE_MS;
      if (noShowAt > now) {
        await this.queue.add('auto-no-show', { bookingId }, {
          delay: noShowAt - now,
          jobId: `no-show-${bookingId}`,
          removeOnComplete: 500,
          removeOnFail: 1000,
        });
      }
    } catch (error) {
      // Booking persistence must not report failure merely because Redis is unavailable.
      // The database reconciliation task below is the durable fallback.
      this.logger.warn(`Unable to schedule delayed jobs for booking ${bookingId}: ${(error as Error).message}`);
    }
  }

  async removeBookingJobs(bookingId: string) {
    if (!this.queue) return;
    try {
      await Promise.all([
        this.queue.remove(`booking-start-${bookingId}`).catch(() => undefined),
        this.queue.remove(`no-show-${bookingId}`).catch(() => undefined),
      ]);
    } catch (error) {
      this.logger.warn(`Unable to remove delayed jobs for booking ${bookingId}: ${(error as Error).message}`);
    }
  }

  @Cron('*/1 * * * *')
  async reconcileBookingState() {
    // Database reconciliation is deliberately independent of Redis. If Redis is down,
    // overdue no-shows and just-started reservations still converge within one minute.
    await this.findAndMarkOverdue();
    await this.activateDueBookings();
    await this.ensurePendingBookingJobs();
  }

  private async ensurePendingBookingJobs() {
    if (!this.queue) return;
    try {
      const now = new Date();
      const bookings = await this.prisma.booking.findMany({
        where: { status: BookingStatus.CONFIRMED, endAt: { gt: now } },
        select: { id: true, startAt: true },
        orderBy: { startAt: 'asc' },
        take: 500,
      });
      for (const booking of bookings) {
        const startJobId = `booking-start-${booking.id}`;
        const noShowJobId = `no-show-${booking.id}`;
        if (booking.startAt.getTime() > now.getTime() && !(await this.queue.getJob(startJobId))) {
          await this.queue.add('activate-booking', { bookingId: booking.id }, {
            delay: booking.startAt.getTime() - now.getTime(), jobId: startJobId, removeOnComplete: 500, removeOnFail: 1000,
          });
        }
        const noShowAt = booking.startAt.getTime() + NO_SHOW_GRACE_MS;
        if (noShowAt > now.getTime() && !(await this.queue.getJob(noShowJobId))) {
          await this.queue.add('auto-no-show', { bookingId: booking.id }, {
            delay: noShowAt - now.getTime(), jobId: noShowJobId, removeOnComplete: 500, removeOnFail: 1000,
          });
        }
      }
    } catch (error) {
      this.logger.warn(`Unable to reconcile delayed booking jobs: ${(error as Error).message}`);
    }
  }

  private async process(job: Job) {
    if (job.name === 'activate-booking') return this.activateBooking(job.data.bookingId);
    if (job.name === 'auto-no-show') return this.markNoShow(job.data.bookingId);
  }

  private async activateDueBookings() {
    const now = new Date();
    const graceStart = new Date(now.getTime() - NO_SHOW_GRACE_MS);
    const bookings = await this.prisma.booking.findMany({
      where: { status: BookingStatus.CONFIRMED, startAt: { lte: now, gt: graceStart }, endAt: { gt: now } },
      select: { id: true },
      take: 200,
    });
    for (const booking of bookings) await this.activateBooking(booking.id);
  }

  private async runSerializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error: any) {
        if (error?.code === 'P2034' && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
          continue;
        }
        throw error;
      }
    }
    throw new Error('Serializable transaction retries exhausted');
  }

  private async activateBooking(bookingId: string) {
    try {
      const activated = await this.runSerializable(async (tx) => {
        const booking = await tx.booking.findUnique({ where: { id: bookingId } });
        if (!booking || booking.status !== BookingStatus.CONFIRMED) return null;
        await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${booking.chargerId} FOR UPDATE`;
        const fresh = await tx.booking.findUnique({ where: { id: bookingId } });
        const now = new Date();
        if (!fresh || fresh.status !== BookingStatus.CONFIRMED || fresh.startAt > now || fresh.endAt <= now || fresh.startAt.getTime() + NO_SHOW_GRACE_MS <= now.getTime()) return null;
        const activeSession = await tx.chargingSession.findFirst({ where: { bookingId, status: 'IN_PROGRESS' } });
        if (activeSession) return null;
        const charger = await tx.charger.findUnique({ where: { id: fresh.chargerId } });
        if (!charger || charger.status !== ChargerStatus.AVAILABLE) return null;
        await recordChargerStatus(tx, charger.id, ChargerStatus.RESERVED, null, 'Booking slot started');
        return { stationId: booking.stationId, chargerId: charger.id, chargerCode: charger.chargerCode };
      });
      if (activated) this.events.emitChargerStatus(activated.stationId, { chargerId: activated.chargerId, chargerCode: activated.chargerCode, status: ChargerStatus.RESERVED, reason: 'Booking slot started' });
    } catch (error) {
      this.logger.error(`Unable to activate booking ${bookingId}`, error as any);
    }
  }

  private async findAndMarkOverdue() {
    const cutoff = new Date(Date.now() - NO_SHOW_GRACE_MS);
    const candidates = await this.prisma.booking.findMany({
      where: { status: BookingStatus.CONFIRMED, startAt: { lte: cutoff } },
      select: { id: true },
      take: 200,
    });
    for (const candidate of candidates) await this.markNoShow(candidate.id);
  }

  private async markNoShow(bookingId: string) {
    try {
      const released = await this.runSerializable(async (tx) => {
        const booking = await tx.booking.findUnique({ where: { id: bookingId } });
        if (!booking || booking.status !== BookingStatus.CONFIRMED) return null;
        await tx.$queryRaw`SELECT id FROM "Charger" WHERE id = ${booking.chargerId} FOR UPDATE`;
        const freshBooking = await tx.booking.findUnique({ where: { id: bookingId } });
        if (!freshBooking || freshBooking.status !== BookingStatus.CONFIRMED) return null;
        if (freshBooking.startAt.getTime() + NO_SHOW_GRACE_MS > Date.now()) return null;
        const session = await tx.chargingSession.findFirst({ where: { bookingId, status: 'IN_PROGRESS' } });
        if (session) return null;
        await tx.booking.update({ where: { id: bookingId }, data: { status: 'NO_SHOW', cancellationReason: 'Session was not started within 15 minutes of slot start' } });
        const now = new Date();
        const activeBooking = await tx.booking.findFirst({
          where: { chargerId: booking.chargerId, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gt: now } },
        });
        const connectedSession = await tx.chargingSession.findFirst({ where: { chargerId: booking.chargerId, status: { in: ['IN_PROGRESS', 'COMPLETED'] }, disconnectedAt: null } });
        if (!activeBooking && !connectedSession) {
          const charger = await tx.charger.findUnique({ where: { id: booking.chargerId } });
          if (charger && (charger.status === ChargerStatus.RESERVED || charger.status === ChargerStatus.AVAILABLE)) {
            await recordChargerStatus(tx, booking.chargerId, ChargerStatus.AVAILABLE, null, 'No-show booking auto-released');
          }
        }
        await tx.auditLog.create({ data: { action: 'AUTO_NO_SHOW', entity: 'Booking', entityId: booking.id, metadata: { bookingRef: booking.bookingRef, reason: '15-minute start grace expired' } } });
        return { chargerId: freshBooking.chargerId, bookingRef: freshBooking.bookingRef, userId: freshBooking.userId };
      });
      if (released) {
        const charger = await this.prisma.charger.findUnique({ where: { id: released.chargerId }, select: { id: true, chargerCode: true, stationId: true, status: true } });
        if (charger) this.events.emitChargerStatus(charger.stationId, { chargerId: charger.id, chargerCode: charger.chargerCode, status: charger.status, reason: 'No-show booking released', bookingRef: released.bookingRef });
        if (charger) this.events.emitSessionUpdate(charger.stationId, { type: 'BOOKING_NO_SHOW', bookingRef: released.bookingRef });
        await this.notifications.notify({ userId: released.userId, type: 'BOOKING_NO_SHOW', title: 'Booking released as no-show', message: `Booking ${released.bookingRef} was cancelled because the session did not start within 15 minutes of the slot start.`, entityType: 'Booking', entityId: bookingId });
      }
    } catch (error) {
      this.logger.error(`No-show processing failed for booking ${bookingId}`, error as any);
    }
  }
}
