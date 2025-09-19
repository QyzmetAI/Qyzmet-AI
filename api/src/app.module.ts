import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { RbacGuard } from './common/guards/rbac.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { AppConfigModule } from './config/config.module';
import { PrismaModule } from './db/prisma.service';
import { UsersModule } from './modules/users/users.module';
import { ChatsModule } from './modules/chats/chats.module';
import { AuthModule } from './modules/auth/auth.module';
import { TemplatesModule } from './modules/templates/templates.module';
import { LlmModule } from './modules/llm/llm.module';
import { CanvasModule } from './modules/canvas/canvas.module';
import { FilesModule } from './modules/files/files.module';
import { ImModule } from './modules/im/im.module';
import { JournalModule } from './modules/journal/journal.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { SearchModule } from './modules/search/search.module';
import { HealthController } from './health/health.controller';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [AppConfigModule, PrismaModule, UsersModule, ChatsModule, AuthModule, TemplatesModule, LlmModule, CanvasModule, FilesModule, ImModule, JournalModule, AnalyticsModule, AdminModule, SearchModule],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RbacGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
  ],
})
export class AppModule {}
