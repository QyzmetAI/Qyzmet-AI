import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min, MinLength, validateSync } from 'class-validator';

type RawConfig = Record<string, unknown>;

class EnvironmentVariables {
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT = 3000;

  @IsOptional()
  @IsString()
  API_CORS_ORIGINS?: string;

  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  @IsOptional()
  SWAGGER_ENABLED = false;

  @IsString()
  @MinLength(1)
  DATABASE_URL!: string;

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @MinLength(32)
  JWT_REFRESH_SECRET!: string;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(60)
  @Max(3600)
  JWT_ACCESS_TTL = 15 * 60;

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(24 * 60 * 60)
  @Max(90 * 24 * 60 * 60)
  JWT_REFRESH_TTL = 30 * 24 * 60 * 60;

  @IsString()
  @MinLength(1)
  REDIS_URL!: string;
}

function validate(config: RawConfig): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(errors.toString());
  }

  return validatedConfig;
}

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      expandVariables: true,
      cache: true,
      envFilePath: ['.env.local', '.env'],
      validate,
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<EnvironmentVariables, true>) {}

  get port(): number {
    return this.configService.get<number>('API_PORT', { infer: true });
  }

  get swaggerEnabled(): boolean {
    return this.configService.get<boolean>('SWAGGER_ENABLED', { infer: true });
  }

  get corsOrigins(): string[] {
    const origins = this.configService.get<string>('API_CORS_ORIGINS', { infer: true });

    return (origins ?? 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  get databaseUrl(): string {
    return this.configService.get<string>('DATABASE_URL', { infer: true });
  }

  get jwtAccessSecret(): string {
    return this.configService.get<string>('JWT_ACCESS_SECRET', { infer: true });
  }

  get jwtRefreshSecret(): string {
    return this.configService.get<string>('JWT_REFRESH_SECRET', { infer: true });
  }

  get jwtAccessTtlSeconds(): number {
    return this.configService.get<number>('JWT_ACCESS_TTL', { infer: true });
  }

  get jwtRefreshTtlSeconds(): number {
    return this.configService.get<number>('JWT_REFRESH_TTL', { infer: true });
  }

  get redisUrl(): string {
    return this.configService.get<string>('REDIS_URL', { infer: true });
  }
}

