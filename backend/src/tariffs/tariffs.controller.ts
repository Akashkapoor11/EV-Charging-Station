import { Body, Controller, Get, Param, Post, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTariffDto } from './dto/create-tariff.dto';
import { TariffsService } from './tariffs.service';
@ApiTags('Tariffs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tariffs')
export class TariffsController {
  constructor(private readonly tariffs: TariffsService) {}
  @Get() list(@Query('stationId') stationId?: string) { return this.tariffs.list(stationId); }
  @Post(':stationId') @Roles(RoleCode.ADMIN)
  create(@Param('stationId') stationId: string, @Body() dto: CreateTariffDto, @CurrentUser() user: AuthUser) { return this.tariffs.create(stationId, dto, user.id); }
  @Patch(':id/deactivate') @Roles(RoleCode.ADMIN)
  deactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) { return this.tariffs.deactivate(id, user.id); }
}
