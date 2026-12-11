import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingJobsService } from '../jobs/booking-jobs.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
@Module({ imports: [NotificationsModule], controllers: [BookingsController], providers: [BookingsService, BookingJobsService], exports: [BookingsService, BookingJobsService] })
export class BookingsModule {}
