import { Module } from '@nestjs/common';

import { AntivirusService } from './antivirus.service';
import { MinioService } from './minio.service';

@Module({
  providers: [MinioService, AntivirusService],
  exports: [MinioService, AntivirusService],
})
export class FilesModule {}
