import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiBody, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/decorators/public.decorator';

import { LocalLoginResponseDto } from './auth.controller';
import { AuthenticatedUser } from './jwt.strategy';
import { RefreshRequestContext } from './refresh.strategy';
import { SessionsService, SessionItemDto } from './sessions.service';

class RefreshTokenRequestDto {
  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}

class SessionItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  userAgent!: string | null;

  @ApiProperty({ nullable: true })
  ip!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  lastUsedAt!: string;

  @ApiProperty({ example: false })
  current!: boolean;
}

interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

interface RefreshGuardRequest extends FastifyRequest {
  user: RefreshRequestContext;
  body: RefreshTokenRequestDto;
}

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Public()
  @UseGuards(AuthGuard('jwt-refresh'))
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Обновление пары токенов' })
  @ApiBody({ type: RefreshTokenRequestDto })
  @ApiOkResponse({ description: 'Новая пара токенов', type: LocalLoginResponseDto })
  async refresh(@Body() _dto: RefreshTokenRequestDto, @Req() req: RefreshGuardRequest): Promise<LocalLoginResponseDto> {
    const { user, session, refreshToken, payload } = req.user;
    const userAgentHeader = req.headers['user-agent'];
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader ?? undefined;

    const tokens = await this.sessionsService.rotateSession(user, session, refreshToken, payload, {
      ip: req.ip,
      userAgent,
    });

    return {
      success: true,
      userId: user.id,
      role: user.role,
      expiresIn: tokens.accessTokenExpiresIn,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      sessionId: tokens.sessionId,
    };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Получение списка активных сессий' })
  @ApiOkResponse({ description: 'Список активных сессий', type: SessionItemResponseDto, isArray: true })
  async listSessions(@Req() req: AuthenticatedRequest): Promise<SessionItemResponseDto[]> {
    const auth = req.user;
    const sessions = await this.sessionsService.listSessions(auth.userId);

    return sessions.map((session: SessionItemDto) => ({
      id: session.id,
      userAgent: session.userAgent,
      ip: session.ip,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      current: session.id === auth.sessionId,
    }));
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Завершить указанную сессию' })
  @ApiNoContentResponse({ description: 'Сессия завершена' })
  async revokeSession(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    const auth = req.user;

    await this.sessionsService.revokeSession(auth.userId, sessionId);

    if (sessionId === auth.sessionId) {
      await this.sessionsService.markAccessTokenRevoked(auth.tokenJti, auth.tokenExp);
    }
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('sessions')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Завершить все сессии пользователя' })
  @ApiNoContentResponse({ description: 'Все сессии завершены' })
  async revokeAll(@Req() req: AuthenticatedRequest): Promise<void> {
    const auth = req.user;

    await this.sessionsService.revokeAllSessions(auth.userId);
    await this.sessionsService.markAccessTokenRevoked(auth.tokenJti, auth.tokenExp);
  }
}
