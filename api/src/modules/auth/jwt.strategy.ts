import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { UserRole } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { AppConfigService } from '../../config/config.module';
import { SessionsService, AccessJwtPayload } from './sessions.service';
import { UsersService } from '../users/users.service';

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
  sessionId: string;
  tokenJti: string;
  tokenExp: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: AppConfigService,
    private readonly sessionsService: SessionsService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.jwtAccessSecret,
      ignoreExpiration: false,
    });
  }

  async validate(payload: AccessJwtPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Неверный тип токена');
    }

    if (!payload.jti || !payload.sid || !payload.exp) {
      throw new UnauthorizedException('Недействительный токен');
    }

    if (await this.sessionsService.isAccessTokenRevoked(payload.jti)) {
      throw new UnauthorizedException('Токен уже отозван');
    }

    await this.sessionsService.ensureSessionActive(payload.sid);

    const user = await this.usersService.getUserById(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }

    return {
      userId: user.id,
      role: user.role,
      sessionId: payload.sid,
      tokenJti: payload.jti,
      tokenExp: payload.exp,
    };
  }
}