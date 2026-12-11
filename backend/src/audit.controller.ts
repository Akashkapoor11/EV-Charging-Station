import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { Roles } from './common/decorators/roles.decorator';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.OPERATIONS_MANAGER)
  list(
    @Query('entity') entity?: string,
    @Query('action') action?: string,
    @Query('take') take?: string,
  ) {
    const parsedTake = Number(take);
    return this.audit.list({
      entity: entity?.trim() || undefined,
      action: action?.trim() || undefined,
      take: Number.isInteger(parsedTake) && parsedTake > 0 ? Math.min(parsedTake, 250) : 100,
    });
  }
}
