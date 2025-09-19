import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Roles } from '../../common/decorators/roles.decorator';
import { MinioService } from './minio.service';

type CanvasFileView = {
  objectName: string;
  fileName: string;
  sizeBytes: number;
  updatedAt: string;
  url: string;
  urlExpiresAt: string;
};

class ListCanvasQueryDto {
  // краткий RU-комментарий: ограничение числа объектов
  limit?: number;
}

@ApiTags('files')
@ApiBearerAuth()
@Roles('employee', 'supervisor', 'admin')
@Controller({ path: 'files', version: '1' })
export class FilesController {
  constructor(private readonly minio: MinioService) {}

  @Get('canvas')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Список файлов Canvas с подписанными URL' })
  async listCanvas(@Query() query: ListCanvasQueryDto): Promise<CanvasFileView[]> {
    // краткий RU-комментарий: читаем последние объекты из префикса canvas/
    const limit = Math.max(1, Math.min(Number(query?.limit ?? 50), 200));
    const objects = await this.minio.listObjects('canvas/');

    // сортировка по дате и обрезка по лимиту
    const recent = objects
      .sort((a, b) => (b.lastModified?.getTime?.() ?? 0) - (a.lastModified?.getTime?.() ?? 0))
      .slice(0, limit);

    const views: CanvasFileView[] = [];
    for (const obj of recent) {
      const url = await this.minio.generatePresignedUrl(obj.name);
      const expiresAt = new Date(Date.now() + this.minio.presignedUrlTtl * 1000);
      const fileName = toFileName(obj.name);

      views.push({
        objectName: obj.name,
        fileName,
        sizeBytes: obj.size ?? 0,
        updatedAt: obj.lastModified?.toISOString?.() ?? new Date(0).toISOString(),
        url,
        urlExpiresAt: expiresAt.toISOString(),
      });
    }

    return views;
  }
}

function toFileName(objectName: string): string {
  // краткий RU-комментарий: берем имя файла из последнего сегмента ключа
  const parts = objectName.split('/');
  return parts[parts.length - 1] || objectName;
}

