import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { VehiclesService } from './vehicles.service';
@ApiTags('Vehicles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}
  @Get() @Roles(RoleCode.EV_OWNER, RoleCode.ADMIN)
  list(@CurrentUser() user: AuthUser) { return this.vehicles.list(user.id); }
  @Post() @Roles(RoleCode.EV_OWNER)
  create(@Body() dto: CreateVehicleDto, @CurrentUser() user: AuthUser) { return this.vehicles.create(user.id, dto); }
  @Delete(':id') @Roles(RoleCode.EV_OWNER, RoleCode.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.vehicles.remove(user.id, id); }
}
