import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { StartSessionDto } from './dto/start-session.dto';
import { StopSessionDto } from './dto/stop-session.dto';
import { SessionsService } from './sessions.service';
@ApiTags('Charging sessions and invoices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}
  @Get() @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER)
  list(@CurrentUser() user: AuthUser) { return this.sessions.list(user.id, user.roleCode); }
  @Get(':id') @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR, RoleCode.OPERATIONS_MANAGER)
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.sessions.get(id, user.id, user.roleCode); }
  @Post('start') @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR)
  start(@Body() dto: StartSessionDto, @CurrentUser() user: AuthUser) { return this.sessions.start(user.id, user.roleCode, dto); }
  @Post(':id/stop') @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR)
  stop(@Param('id') id: string, @Body() dto: StopSessionDto, @CurrentUser() user: AuthUser) { return this.sessions.stop(id, user.id, user.roleCode, dto); }
  @Post(':id/unplug') @Roles(RoleCode.ADMIN, RoleCode.EV_OWNER, RoleCode.STATION_OPERATOR)
  unplug(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.sessions.unplug(id, user.id, user.roleCode); }
  @Post(':id/pay') @Roles(RoleCode.EV_OWNER)
  pay(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.sessions.pay(id, user.id, user.roleCode); }
}
