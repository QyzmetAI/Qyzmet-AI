import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { FastifyReply } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import { CanvasDocxExporter } from './export.docx';

class ExportCanvasDto {
  @IsString()
  @MaxLength(40000)
  markdown!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}

@ApiTags('canvas')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'canvas', version: '1' })
export class CanvasController {
  constructor(private readonly exporter: CanvasDocxExporter) {}

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Экспорт Canvas в DOCX' })
  async exportDocx(@Body() dto: ExportCanvasDto, @Res() reply: FastifyReply): Promise<void> {
    const { buffer, byteLength, contentType } = this.exporter.exportMarkdown({ markdown: dto.markdown ?? '' });
    const fileName = buildFileName(dto.title);

    reply.header('Content-Type', contentType);
    reply.header('Content-Length', byteLength.toString());
    reply.header('Content-Disposition', buildContentDisposition(fileName));
    reply.send(buffer);
  }
}

function buildFileName(title?: string): string {
  const fallback = 'canvas-export';
  if (!title) {
    return `${fallback}.docx`;
  }

  const trimmed = title.trim();

  if (!trimmed) {
    return `${fallback}.docx`;
  }

  const sanitized = trimmed.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '').replace(/\s+/g, '_');
  const safeSource = sanitized || fallback;
  const limited = safeSource.slice(0, 64);

  return `${limited}.docx`;
}

function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(fileName);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
