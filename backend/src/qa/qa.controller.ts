import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AnalyzeRequirementsDto, CreateExecutionDto } from './qa.dto';
import { QaService } from './qa.service';
@ApiTags('QA Workbench')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('qa')
export class QaController {
  constructor(private readonly qa: QaService) {}
  @Post('analyze') analyze(@Body() dto: AnalyzeRequirementsDto) { return this.qa.analyze(dto); }
  @Post('scenarios') scenarios(@Body() dto: AnalyzeRequirementsDto) { return this.qa.generateScenarios(dto); }
  @Get('test-data') testData() { return this.qa.generateTestData(); }
  @Post('executions') createExecution(@Body() dto: CreateExecutionDto, @CurrentUser() user: AuthUser) { return this.qa.createExecution(user.id, dto); }
  @Get('executions') executions(@CurrentUser() user: AuthUser) { return this.qa.executions(user.id, user.roleCode); }
}
