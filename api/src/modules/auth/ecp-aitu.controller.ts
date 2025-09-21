import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/decorators/public.decorator';

import { SimulatedIdentityDto } from './dto/simulated-identity.dto';
import { LocalLoginResponseDto } from './auth.controller';
import { SessionsService } from './sessions.service';

interface SimulatedAuthRequest extends FastifyRequest {
  user: User;
}

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class EcpAituController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Public()
  @UseGuards(AuthGuard('ecp'))
  @Post('ecp/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Симулированный вход через ЭЦП' })
  @ApiOkResponse({ description: 'Успешный вход через ЭЦП', type: LocalLoginResponseDto })
  async ecpLogin(@Body() _dto: SimulatedIdentityDto, @Req() req: SimulatedAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;

    return this.buildLoginResponse(user, req);
  }

  @Public()
  @UseGuards(AuthGuard('aitu'))
  @Post('aitu/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Симулированный вход через Aitu' })
  @ApiOkResponse({ description: 'Успешный вход через Aitu', type: LocalLoginResponseDto })
  async aituLogin(@Body() _dto: SimulatedIdentityDto, @Req() req: SimulatedAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;

    return this.buildLoginResponse(user, req);
  }

  private async buildLoginResponse(user: User, req: SimulatedAuthRequest): Promise<LocalLoginResponseDto> {
    const userAgentHeader = req.headers['user-agent'];
    const userAgent = Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader ?? undefined;

    const tokens = await this.sessionsService.issueNewSession(user, {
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
}
