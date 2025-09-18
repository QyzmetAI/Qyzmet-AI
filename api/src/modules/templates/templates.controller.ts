import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LanguageCode, TemplateStatus } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';

import { TemplatesService, TemplateSpecInput, TemplateSpecsInput, TemplateView } from './templates.service';
import { TemplatePreviewService, TemplatePreviewPayload } from './preview.service';

class TemplateSpecDto implements TemplateSpecInput {
  @IsString()
  @MinLength(20)
  @MaxLength(20000)
  markdown!: string;
}

class TemplateSpecsDto implements TemplateSpecsInput {
  @ValidateNested()
  @Type(() => TemplateSpecDto)
  ru!: TemplateSpecDto;

  @ValidateNested()
  @Type(() => TemplateSpecDto)
  kz!: TemplateSpecDto;
}

class OptionalTemplateSpecsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => TemplateSpecDto)
  ru?: TemplateSpecDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => TemplateSpecDto)
  kz?: TemplateSpecDto;
}

class CreateTemplateDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  titleRu!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  titleKz!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionRu?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionKz?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ValidateNested()
  @Type(() => TemplateSpecsDto)
  specs!: TemplateSpecsDto;
}

class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  titleRu?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  titleKz?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionRu?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionKz?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => OptionalTemplateSpecsDto)
  specs?: OptionalTemplateSpecsDto;
}

class ListTemplatesQueryDto {
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

class TemplatePreviewQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? (value as string).toUpperCase() : value))
  @IsEnum(LanguageCode)
  lang?: LanguageCode;
}

@ApiTags('templates')
@ApiBearerAuth()
@Roles('admin')
@Controller({ path: 'templates', version: '1' })
export class TemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly previewService: TemplatePreviewService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Получить список шаблонов' })
  async list(@Query() query: ListTemplatesQueryDto): Promise<TemplateView[]> {
    return this.templatesService.listTemplates(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить шаблон по идентификатору' })
  async getById(@Param('id') id: string): Promise<TemplateView> {
    return this.templatesService.getTemplateById(id);
  }

  @Get(':id/preview')
  @ApiOperation({ summary: 'Предпросмотр шаблона (dry-run для Canvas)' })
  async preview(
    @Param('id') id: string,
    @Query() query: TemplatePreviewQueryDto,
  ): Promise<TemplatePreviewPayload> {
    const lang = query.lang ?? LanguageCode.RU;
    return this.previewService.generatePreview(id, lang);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Создать новый шаблон (RU/KZ)' })
  async create(@Body() dto: CreateTemplateDto, @Req() req: AuthenticatedRequest): Promise<TemplateView> {
    const user = req.user;

    return this.templatesService.createTemplate({
      ownerId: user.userId,
      titleRu: dto.titleRu,
      titleKz: dto.titleKz,
      descriptionRu: dto.descriptionRu ?? null,
      descriptionKz: dto.descriptionKz ?? null,
      tags: dto.tags ?? [],
      status: dto.status,
      specs: dto.specs,
    });
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Обновить шаблон и выпустить новую версию' })
  async update(@Param('id') id: string, @Body() dto: UpdateTemplateDto): Promise<TemplateView> {
    return this.templatesService.updateTemplate(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Архивировать и удалить шаблон' })
  async remove(@Param('id') id: string, @Req() req: AuthenticatedRequest): Promise<void> {
    await this.templatesService.deleteTemplate(id, req.user.userId);
  }
}

