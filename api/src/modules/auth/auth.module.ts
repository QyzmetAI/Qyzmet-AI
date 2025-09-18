import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AituStrategy } from './aitu.strategy';
import { EcpAituController } from './ecp-aitu.controller';
import { EcpStrategy } from './ecp.strategy';
import { LocalStrategy } from './local.strategy';
import { SessionsService } from './sessions.service';
import { JwtStrategy } from './jwt.strategy';
import { RefreshStrategy } from './refresh.strategy';
import { SessionsController } from './sessions.controller';

@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: 'jwt', session: false }),
    JwtModule.register({}),
  ],
  controllers: [AuthController, EcpAituController, SessionsController],
  providers: [AuthService, SessionsService, LocalStrategy, EcpStrategy, AituStrategy, JwtStrategy, RefreshStrategy],
  exports: [AuthService, SessionsService, PassportModule, JwtModule],
})
export class AuthModule {}