import { Module } from '@nestjs/common';

import { PrismaModule } from '../../db/prisma.service';
import { ChatsController } from './chats.controller';
import { MessagesController } from './messages.controller';
import { ChatsRepository } from './chats.repository';
import { ChatsService } from './chats.service';

@Module({
  imports: [PrismaModule],
  controllers: [ChatsController, MessagesController],
  providers: [ChatsService, ChatsRepository],
  exports: [ChatsService],
})
export class ChatsModule {}

