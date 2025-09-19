import { Module } from '@nestjs/common';

import { PrismaModule } from '../../db/prisma.service';
import { CasesController } from './cases.controller';
import { TasksController } from './tasks.controller';
import { RemindersCron } from './reminders.cron';

@Module({
  imports: [PrismaModule],
  controllers: [CasesController, TasksController],
  providers: [RemindersCron],
})
export class JournalModule {}

