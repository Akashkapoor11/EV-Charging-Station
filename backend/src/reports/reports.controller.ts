import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReportsService } from './reports.service';

@ApiTags('Dashboard and reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleCode.ADMIN, RoleCode.OPERATIONS_MANAGER, RoleCode.STATION_OPERATOR)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  dashboard(@Query('days') days?: string) {
    return this.reports.dashboard(Math.min(365, Math.max(1, Number(days) || 30)));
  }

  @Get('utilization')
  utilization(@Query('from') from?: string, @Query('to') to?: string, @Query('days') days?: string) {
    if (!from && days) {
      const d = Math.min(365, Math.max(1, Number(days) || 30));
      const toDate = new Date().toISOString();
      const fromDate = new Date(Date.now() - d * 86_400_000).toISOString();
      return this.reports.utilization(fromDate, toDate);
    }
    return this.reports.utilization(from, to);
  }

  @Get('revenue')
  revenue(@Query('from') from?: string, @Query('to') to?: string, @Query('days') days?: string) {
    if (!from && days) {
      const d = Math.min(365, Math.max(1, Number(days) || 30));
      const toDate = new Date().toISOString();
      const fromDate = new Date(Date.now() - d * 86_400_000).toISOString();
      return this.reports.revenue(fromDate, toDate);
    }
    return this.reports.revenue(from, to);
  }

  @Get('faults')
  faults() { return this.reports.faults(); }

  @Get('bookings')
  bookings(@Query('days') days?: string) {
    const d = days ? Math.min(365, Math.max(1, Number(days) || 30)) : undefined;
    return this.reports.bookings(d);
  }
}
