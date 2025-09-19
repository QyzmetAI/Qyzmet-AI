import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  Injectable,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { DOCX_MAX_BYTES, CanvasDocxExporter, DocxExportPayload } from './export.docx';
import { buildCanvasFileName, buildObjectKey, CanvasFileNameContext } from './filename';
import { AntivirusService } from '../files/antivirus.service';
import { MinioService } from '../files/minio.service';
import { AppConfigService } from '../../config/config.module';

export interface CanvasPdfExportPayload extends DocxExportPayload {
  fileNameContext: CanvasFileNameContext;
}

export interface CanvasPdfExportResult {
  bucket: string;
  objectName: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  url: string;
  urlExpiresAt: Date;
}

const PDF_CONTENT_TYPE = 'application/pdf';
const PDF_CONVERT_TIMEOUT_MS = 60_000;

@Injectable()
export class CanvasPdfExporter {
  private readonly logger = new Logger(CanvasPdfExporter.name);
  private readonly sofficePath: string;

  constructor(
    private readonly docxExporter: CanvasDocxExporter,
    private readonly antivirusService: AntivirusService,
    private readonly minioService: MinioService,
    private readonly config: AppConfigService,
  ) {
    this.sofficePath = config.sofficePath;
  }

  async exportMarkdown(payload: CanvasPdfExportPayload): Promise<CanvasPdfExportResult> {
    const docx = this.docxExporter.exportMarkdown({ markdown: payload.markdown } as DocxExportPayload);
    const fileName = buildCanvasFileName(payload.fileNameContext, 'pdf');
    const objectName = buildObjectKey(fileName);
    const workDir = await this.createWorkDir();
    const docxPath = join(workDir, `${randomUUID()}.docx`);
    const pdfPath = replaceExtension(docxPath, 'pdf');

    try {
      await fs.writeFile(docxPath, docx.buffer);
      await this.convertDocxToPdf(docxPath, workDir);

      const pdfBuffer = await fs.readFile(pdfPath);

      if (pdfBuffer.length > DOCX_MAX_BYTES) {
        throw new PayloadTooLargeException('Размер PDF превышает 50 МБ');
      }

      const scanResult = await this.antivirusService.scanFile(pdfPath);

      if (scanResult.status === 'infected') {
        throw new UnprocessableEntityException('Файл отклонён антивирусом');
      }

      const sha256 = createHash('sha256').update(pdfBuffer).digest('hex');
      await this.minioService.putObject({
        objectName,
        body: pdfBuffer,
        contentType: PDF_CONTENT_TYPE,
        metadata: {
          'x-amz-meta-sha256': sha256,
          'x-amz-meta-original-filename': fileName,
        },
      });

      const url = await this.minioService.generatePresignedUrl(objectName);
      const expiresAt = new Date(Date.now() + this.minioService.presignedUrlTtl * 1000);

      this.logger.debug(`canvas.pdf size=${pdfBuffer.length}B object=${objectName}`);

      return {
        bucket: this.minioService.bucketName,
        objectName,
        fileName,
        sizeBytes: pdfBuffer.length,
        sha256,
        url,
        urlExpiresAt: expiresAt,
      };
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private async createWorkDir(): Promise<string> {
    const base = tmpdir();
    const dir = join(base, `canvas-export-${randomUUID()}`);
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  private async convertDocxToPdf(docxPath: string, outputDir: string): Promise<void> {
    const args = ['--headless', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', outputDir, docxPath];

    await new Promise<void>((resolve, reject) => {
      const child = spawn(this.sofficePath, args, { stdio: 'ignore' });
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new ServiceUnavailableException('Конвертация PDF превысила лимит времени'));
      }, PDF_CONVERT_TIMEOUT_MS);

      child.on('error', (error) => {
        clearTimeout(timeout);
        const err = error as NodeJS.ErrnoException;
        if (err.code === 'ENOENT') {
          reject(new ServiceUnavailableException('LibreOffice не установлен'));
          return;
        }

        reject(new InternalServerErrorException('Ошибка запуска LibreOffice'));
      });

      child.on('exit', (code) => {
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }

        reject(new InternalServerErrorException(`LibreOffice завершился с кодом ${code}`));
      });
    });
  }
}

function replaceExtension(path: string, ext: string): string {
  return `${path.replace(/\.[^.]+$/, '')}.${ext}`;
}
