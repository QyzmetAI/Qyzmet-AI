import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, IsUrl, Length, Max, Min, MinLength, validateSync } from 'class-validator';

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

  @IsOptional()
  @IsString()
  DEV_ADMIN_USERNAME?: string;

  @IsOptional()
  @IsString()
  DEV_ADMIN_PASSWORD?: string;

  @IsOptional()
  @IsString()
  DEV_ADMIN_FULL_NAME?: string;

  @IsOptional()
  @IsString()
  DEV_ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  @Length(12, 12)
  DEV_ADMIN_IIN?: string;

  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  @IsOptional()
  DEV_ADMIN_FORCE_RESET = false;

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

  @IsUrl({ require_tld: false })
  @MinLength(1)
  LLM_BASE_URL = 'http://localhost:8000';

  @IsString()
  @MinLength(1)
  MINIO_ENDPOINT = 'localhost';

  @Transform(({ value }) => Number(value ?? 9000))
  @IsInt()
  @Min(1)
  @Max(65535)
  MINIO_PORT = 9000;

  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  @IsOptional()
  MINIO_USE_SSL = false;

  @IsString()
  @MinLength(3)
  MINIO_ACCESS_KEY!: string;

  @IsString()
  @MinLength(6)
  MINIO_SECRET_KEY!: string;

  @IsString()
  @MinLength(3)
  MINIO_BUCKET!: string;

  @Transform(({ value }) => Number(value ?? 900))
  @IsInt()
  @Min(60)
  @Max(7 * 24 * 60 * 60)
  MINIO_URL_EXPIRY = 900;

  @IsString()
  @MinLength(1)
  CLAMAV_HOST = 'clamav';

  @Transform(({ value }) => Number(value ?? 3310))
  @IsInt()
  @Min(1)
  @Max(65535)
  CLAMAV_PORT = 3310;

  @IsOptional()
  @IsString()
  SOFFICE_PATH = 'soffice';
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

export interface DevAdminConfig {
  username: string;
  password: string;
  fullName: string;
  email: string;
  iin: string;
  forceReset: boolean;
}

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

    const defaultOrigins = 'http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001';

    return (origins ?? defaultOrigins)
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

  get llmBaseUrl(): string {
    return this.configService.get<string>('LLM_BASE_URL', { infer: true });
  }

  get minioEndpoint(): string {
    return this.configService.get<string>('MINIO_ENDPOINT', { infer: true });
  }

  get minioPort(): number {
    return this.configService.get<number>('MINIO_PORT', { infer: true });
  }

  get minioUseSsl(): boolean {
    return this.configService.get<boolean>('MINIO_USE_SSL', { infer: true });
  }

  get devAdmin(): DevAdminConfig {
    return {
      username: this.configService.get<string>('DEV_ADMIN_USERNAME', { infer: true }) ?? 'admin',
      password: this.configService.get<string>('DEV_ADMIN_PASSWORD', { infer: true }) ?? 'DevPass12345!',
      fullName: this.configService.get<string>('DEV_ADMIN_FULL_NAME', { infer: true }) ?? 'Dev Administrator',
      email: this.configService.get<string>('DEV_ADMIN_EMAIL', { infer: true }) ?? 'admin@example.com',
      iin: this.configService.get<string>('DEV_ADMIN_IIN', { infer: true }) ?? '000000000001',
      forceReset: this.configService.get<boolean>('DEV_ADMIN_FORCE_RESET', { infer: true }) ?? false,
    };
  }

  get minioAccessKey(): string {
    return this.configService.get<string>('MINIO_ACCESS_KEY', { infer: true });
  }

  get minioSecretKey(): string {
    return this.configService.get<string>('MINIO_SECRET_KEY', { infer: true });
  }

  get minioBucket(): string {
    return this.configService.get<string>('MINIO_BUCKET', { infer: true });
  }

  get minioUrlExpirySeconds(): number {
    return this.configService.get<number>('MINIO_URL_EXPIRY', { infer: true });
  }

  get clamavHost(): string {
    return this.configService.get<string>('CLAMAV_HOST', { infer: true });
  }

  get clamavPort(): number {
    return this.configService.get<number>('CLAMAV_PORT', { infer: true });
  }

  get sofficePath(): string {
    return this.configService.get<string>('SOFFICE_PATH', { infer: true });
  }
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
