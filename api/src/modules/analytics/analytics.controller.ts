import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString } from 'class-validator';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AnalyticsSummaryResult } from './analytics.service';
import { AnalyticsService } from './analytics.service';

class SummaryQueryDto {
  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;
}

@ApiTags('analytics')
@ApiBearerAuth()
@Roles('supervisor', 'admin')
@Controller({ path: 'analytics', version: '1' })
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Сводка за период (totals, per-employee, IM, жалобы)' })
  async getSummary(@Query() query: SummaryQueryDto): Promise<AnalyticsSummaryResult> {
    // Преобразуем ISO-строки в Date
    const from = new Date(query.from);
    const to = new Date(query.to);
    return this.analytics.getSummary({ from, to });
  }
}

