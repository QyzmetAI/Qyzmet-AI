import { Body, Controller, HttpCode, HttpStatus, Logger, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/decorators/public.decorator';

import { SessionsService } from './sessions.service';

class LocalLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  username!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(256)
  password!: string;
}

interface LocalAuthRequest extends FastifyRequest {
  user: User;
}

export class LocalLoginResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty({ example: 900 })
  expiresIn!: number;

  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ format: 'uuid' })
  sessionId!: string;
}

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly sessionsService: SessionsService) {}

  @Public()
  @UseGuards(AuthGuard('local'))
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Локальная аутентификация пользователя по паролю' })
  @ApiOkResponse({ description: 'Успешный вход', type: LocalLoginResponseDto })
  async login(@Body() _dto: LocalLoginDto, @Req() req: LocalAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;
    const userAgentHeader = req.headers['user-agent'];
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader ?? undefined;

    let tokens;

    try {
      tokens = await this.sessionsService.issueNewSession(user, {
        ip: req.ip,
        userAgent,
      });
    } catch (error) {
      this.logger.error('Ошибка при создании сессии', error as Error);
      throw error;
    }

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
}
