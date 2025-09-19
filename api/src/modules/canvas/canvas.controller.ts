import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import type { FastifyReply } from 'fastify';

import { Roles } from '../../common/decorators/roles.decorator';
import { CanvasDocxExporter } from './export.docx';
import { CanvasPdfExportPayload, CanvasPdfExporter } from './export.pdf';
import { buildCanvasFileName, CanvasFileNameContext } from './filename';

enum CanvasExportFormat {
  DOCX = 'docx',
  PDF = 'pdf',
}

class ExportCanvasDto {
  @IsString()
  @MaxLength(40000)
  markdown!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  departmentCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  documentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  caseId?: string;

  @IsOptional()
  @IsEnum(CanvasExportFormat)
  format?: CanvasExportFormat;
}

@ApiTags('canvas')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'canvas', version: '1' })
export class CanvasController {
  constructor(
    private readonly docxExporter: CanvasDocxExporter,
    private readonly pdfExporter: CanvasPdfExporter,
  ) {}

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Экспорт Canvas в DOCX или PDF' })
  async export(@Body() dto: ExportCanvasDto, @Res() reply: FastifyReply): Promise<void> {
    const format = dto.format ?? CanvasExportFormat.DOCX;
    const fileNameContext = toFileNameContext(dto);

    if (format === CanvasExportFormat.PDF) {
      await this.handlePdfExport(dto, fileNameContext, reply);
      return;
    }

    await this.handleDocxExport(dto, fileNameContext, reply);
  }

  private async handleDocxExport(dto: ExportCanvasDto, context: CanvasFileNameContext, reply: FastifyReply): Promise<void> {
    const { buffer, byteLength, contentType } = this.docxExporter.exportMarkdown({ markdown: dto.markdown ?? '' });
    const fileName = buildCanvasFileName(context, 'docx');

    reply.header('Content-Type', contentType);
    reply.header('Content-Length', byteLength.toString());
    reply.header('Content-Disposition', buildContentDisposition(fileName));
    reply.send(buffer);
  }

  private async handlePdfExport(dto: ExportCanvasDto, context: CanvasFileNameContext, reply: FastifyReply): Promise<void> {
    const payload: CanvasPdfExportPayload = {
      markdown: dto.markdown ?? '',
      fileNameContext: context,
    };
    const result = await this.pdfExporter.exportMarkdown(payload);

    reply.header('Content-Type', 'application/json');
    reply.send({
      bucket: result.bucket,
      objectName: result.objectName,
      fileName: result.fileName,
      sizeBytes: result.sizeBytes,
      sha256: result.sha256,
      url: result.url,
      urlExpiresAt: result.urlExpiresAt.toISOString(),
    });
  }
}

function toFileNameContext(dto: ExportCanvasDto): CanvasFileNameContext {
  return {
    departmentCode: dto.departmentCode ?? null,
    documentType: dto.documentType ?? dto.title ?? null,
    caseId: dto.caseId ?? null,
    fallback: dto.title ?? null,
  };
}

function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, '_');
  const encoded = encodeURIComponent(fileName);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
