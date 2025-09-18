import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';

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
}

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  @UseGuards(AuthGuard('local'))
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Локальная аутентификация пользователя по паролю' })
  @ApiOkResponse({ description: 'Успешный вход', type: LocalLoginResponseDto })
  async login(@Body() _dto: LocalLoginDto, @Req() req: LocalAuthRequest): Promise<LocalLoginResponseDto> {
    const user = req.user;

    return {
      success: true,
      userId: user.id,
      role: user.role,
    };
  }
}

