import { Module } from '@nestjs/common';

import { CanvasController } from './canvas.controller';
import { CanvasDocxExporter } from './export.docx';

@Module({
  controllers: [CanvasController],
  providers: [CanvasDocxExporter],
  exports: [CanvasDocxExporter],
})
export class CanvasModule {}
