import { Module } from '@nestjs/common';

import { AppConfigModule } from '../../config/config.module';
import { PrismaModule } from '../../db/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ImController } from './im.controller';
import { ImGateway } from './im.gateway';
import { ImRepository } from './im.repository';
import { ImService } from './im.service';

@Module({
  imports: [PrismaModule, AppConfigModule, AuthModule, UsersModule],
  controllers: [ImController],
  providers: [ImService, ImRepository, ImGateway],
  exports: [ImService],
})
export class ImModule {}
