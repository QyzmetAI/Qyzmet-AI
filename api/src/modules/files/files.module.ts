import { Module } from '@nestjs/common';

import { AntivirusService } from './antivirus.service';
import { MinioService } from './minio.service';
import { FilesController } from './files.controller';

@Module({
  controllers: [FilesController],
  providers: [MinioService, AntivirusService],
  exports: [MinioService, AntivirusService],
})
export class FilesModule {}
