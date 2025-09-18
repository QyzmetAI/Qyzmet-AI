import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/decorators/public.decorator';

import { SimulatedIdentityDto } from './dto/simulated-identity.dto';
import { LocalLoginResponseDto } from './auth.controller';

interface SimulatedAuthRequest extends FastifyRequest {
  user: User;
}

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class EcpAituController {
  @Public()
  @UseGuards(AuthGuard('ecp'))
  @Post('ecp/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Симулированный вход через ЭЦП' })
  @ApiOkResponse({ description: 'Успешный вход через ЭЦП', type: LocalLoginResponseDto })
  async ecpLogin(@Body() _dto: SimulatedIdentityDto, @Req() req: SimulatedAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;

    return {
      success: true,
      userId: user.id,
      role: user.role,
    };
  }

  @Public()
  @UseGuards(AuthGuard('aitu'))
  @Post('aitu/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Симулированный вход через Aitu' })
  @ApiOkResponse({ description: 'Успешный вход через Aitu', type: LocalLoginResponseDto })
  async aituLogin(@Body() _dto: SimulatedIdentityDto, @Req() req: SimulatedAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;

    return {
      success: true,
      userId: user.id,
      role: user.role,
    };
  }
}
