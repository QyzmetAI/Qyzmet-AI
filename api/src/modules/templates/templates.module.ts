import { Module } from '@nestjs/common';

import { TemplatesController } from './templates.controller';
import { TemplatePreviewService } from './preview.service';
import { TemplatesService } from './templates.service';

@Module({
  controllers: [TemplatesController],
  providers: [TemplatesService, TemplatePreviewService],
  exports: [TemplatesService, TemplatePreviewService],
})
export class TemplatesModule {}
