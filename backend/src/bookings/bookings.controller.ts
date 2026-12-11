import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateBookingDto } from './dto/create-booking.dto';
import { RescheduleBookingDto } from './dto/reschedule-booking.dto';
import { BookingsService } from './bookings.service';
@ApiTags('Bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}
  @Get() @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER)
  list(@CurrentUser() user: AuthUser) { return this.bookings.list(user.id, user.roleCode); }
  @Post() @Roles(RoleCode.EV_OWNER)
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: AuthUser) { return this.bookings.create(user.id, dto); }
  @Patch(':id/cancel') @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR)
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.bookings.cancel(id, user.id, user.roleCode); }
  @Patch(':id/reschedule') @Roles(RoleCode.EV_OWNER)
  reschedule(@Param('id') id: string, @Body() dto: RescheduleBookingDto, @CurrentUser() user: AuthUser) { return this.bookings.reschedule(id, user.id, dto); }
}
