import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Session, User } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { AppConfigService } from '../../config/config.module';
import { SessionsService, RefreshJwtPayload } from './sessions.service';

export interface RefreshRequestContext {
  user: User;
  session: Session;
  refreshToken: string;
  payload: RefreshJwtPayload;
}

@Injectable()
export class RefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    private readonly configService: AppConfigService,
    private readonly sessionsService: SessionsService,
  ) {
    super({
      secretOrKey: configService.jwtRefreshSecret,
      jwtFromRequest: ExtractJwt.fromBodyField('refreshToken'),
      passReqToCallback: true,
      ignoreExpiration: false,
    });
  }

  async validate(req: FastifyRequest, payload: RefreshJwtPayload): Promise<RefreshRequestContext> {
    const refreshToken = this.extractToken(req);
    const { user, session } = await this.sessionsService.validateRefreshToken(payload, refreshToken);

    return {
      user,
      session,
      refreshToken,
      payload,
    };
  }

  private extractToken(req: FastifyRequest): string {
    const token = (req.body as Record<string, unknown> | undefined)?.refreshToken;

    if (typeof token !== 'string') {
      throw new UnauthorizedException('Токен обновления отсутствует');
    }

    const trimmed = token.trim();

    if (!trimmed) {
      throw new UnauthorizedException('Токен обновления отсутствует');
    }

    return trimmed;
  }
}