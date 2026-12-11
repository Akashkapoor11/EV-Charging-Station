import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { UpdateTicketStatusDto } from './dto/update-ticket-status.dto';
import { MaintenanceService } from './maintenance.service';
@ApiTags('Maintenance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}
  @Get('technicians') @Roles(RoleCode.ADMIN, RoleCode.STATION_OPERATOR)
  technicians() { return this.maintenance.listTechnicians(); }
  @Get() list(@CurrentUser() user: AuthUser) { return this.maintenance.list(user.id, user.roleCode); }
  @Post() create(@Body() dto: CreateTicketDto, @CurrentUser() user: AuthUser) { return this.maintenance.create(user.id, user.roleCode, dto); }
  @Patch(':id/assign') @Roles(RoleCode.ADMIN, RoleCode.STATION_OPERATOR)
  assign(@Param('id') id: string, @Body() dto: AssignTicketDto, @CurrentUser() user: AuthUser) { return this.maintenance.assign(id, user.id, dto); }
  @Patch(':id/status') @Roles(RoleCode.ADMIN, RoleCode.STATION_OPERATOR, RoleCode.MAINTENANCE_TECHNICIAN)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTicketStatusDto, @CurrentUser() user: AuthUser) { return this.maintenance.updateStatus(id, user.id, user.roleCode, dto); }
}
