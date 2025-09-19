import { Module } from '@nestjs/common';

import { FilesModule } from '../files/files.module';
import { CanvasController } from './canvas.controller';
import { CanvasDocxExporter } from './export.docx';
import { CanvasPdfExporter } from './export.pdf';

@Module({
  imports: [FilesModule],
  controllers: [CanvasController],
  providers: [CanvasDocxExporter, CanvasPdfExporter],
  exports: [CanvasDocxExporter, CanvasPdfExporter],
})
export class CanvasModule {}
