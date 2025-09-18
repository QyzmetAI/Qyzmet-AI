import { Module } from '@nestjs/common';

import { PrismaModule } from '../../db/prisma.service';
import { ChatsRepository } from './chats.repository';
import { ChatsService } from './chats.service';

@Module({
  imports: [PrismaModule],
  providers: [ChatsService, ChatsRepository],
  exports: [ChatsService],
})
export class ChatsModule {}

