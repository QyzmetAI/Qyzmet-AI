import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import type { SearchItemDto, SearchSource } from './search.service';
import { SearchService } from './search.service';

const ALLOWED_SOURCES: SearchSource[] = ['chat', 'im', 'template', 'canvas', 'case'];

class SearchQueryDto {
  @IsString()
  q!: string;

  // CSV: chat,im,template,canvas,case
  @IsOptional()
  @IsString()
  types?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

@ApiTags('search')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'search', version: '1' })
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Глобальный полнотекстовый поиск (объединенный)' })
  async search(@Query() query: SearchQueryDto, @Req() req: AuthenticatedRequest): Promise<SearchItemDto[]> {
    const user = req.user;

    const types = parseTypes(query.types);
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;

    // Без логов запроса (PII), только фактический поиск
    return this.searchService.search({
      userId: user.userId,
      userRole: user.role.toLowerCase() as any,
      q: query.q,
      types,
      from,
      to,
      page: query.page,
      pageSize: query.pageSize,
    });
  }
}

function parseTypes(typesCsv?: string): SearchSource[] | undefined {
  if (!typesCsv) return undefined;
  const set = new Set(
    typesCsv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => ALLOWED_SOURCES.includes(s as SearchSource)) as SearchSource[],
  );
  if (set.size === 0) return undefined;
  return Array.from(set.values());
}

