import { Module } from '@nestjs/common';

import { AppConfigModule } from '../../config/config.module';
import { PrismaModule } from '../../db/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { ChatsModule } from '../chats/chats.module';
import { TemplatesModule } from '../templates/templates.module';
import { UsersModule } from '../users/users.module';
import { ImController } from './im.controller';
import { ImGateway } from './im.gateway';
import { ImRepository } from './im.repository';
import { ImService } from './im.service';
import { AttachmentsGuard } from './attachments.guard';
import { ReadReceiptsService } from './read-receipts.service';

@Module({
  imports: [PrismaModule, AppConfigModule, AuthModule, UsersModule, ChatsModule, TemplatesModule],
  controllers: [ImController],
  providers: [ImService, ImRepository, ImGateway, AttachmentsGuard, ReadReceiptsService],
  exports: [ImService],
})
export class ImModule {}
