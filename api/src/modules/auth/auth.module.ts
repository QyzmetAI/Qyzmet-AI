import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';

import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AituStrategy } from './aitu.strategy';
import { EcpAituController } from './ecp-aitu.controller';
import { EcpStrategy } from './ecp.strategy';
import { LocalStrategy } from './local.strategy';

@Module({
  imports: [UsersModule, PassportModule.register({ defaultStrategy: 'local', session: false })],
  controllers: [AuthController, EcpAituController],
  providers: [AuthService, LocalStrategy, EcpStrategy, AituStrategy],
  exports: [AuthService, PassportModule],
})
export class AuthModule {}
