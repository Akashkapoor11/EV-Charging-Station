import { Body, Controller, Get, Param, Post, Query, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateStationDto } from './dto/create-station.dto';
import { CreateChargerDto } from './dto/create-charger.dto';
import { UpdateChargerStatusDto } from './dto/update-charger-status.dto';
import { StationsService } from './stations.service';

@ApiTags('Stations and chargers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get('stations') list(
    @Query('city') city?: string,
    @Query('connectorType') connectorType?: string,
    @Query('availableOnly') availableOnly?: string,
  ) { return this.stations.list({ city, connectorType, availableOnly: availableOnly === 'true' }); }

  @Get('stations/:id') get(@Param('id') id: string) { return this.stations.get(id); }

  @Post('stations')
  @Roles(RoleCode.ADMIN)
  create(@Body() dto: CreateStationDto, @CurrentUser() user: AuthUser) { return this.stations.create(dto, user.id); }

  @Patch('stations/:id/deactivate')
  @Roles(RoleCode.ADMIN)
  deactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.stations.deactivate(id, user.id); }

  @Post('stations/:id/chargers')
  @Roles(RoleCode.ADMIN)
  addCharger(@Param('id') id: string, @Body() dto: CreateChargerDto, @CurrentUser() user: AuthUser) { return this.stations.addCharger(id, dto, user.id); }

  @Patch('chargers/:id/status')
  @Roles(RoleCode.ADMIN, RoleCode.STATION_OPERATOR)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateChargerStatusDto, @CurrentUser() user: AuthUser) { return this.stations.updateChargerStatus(id, dto, user.id); }
}
