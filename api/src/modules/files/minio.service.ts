import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Client } from 'minio';

import { AppConfigService } from '../../config/config.module';

export interface PutObjectOptions {
  objectName: string;
  body: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}

@Injectable()
export class MinioService {
  private readonly logger = new Logger(MinioService.name);
  private readonly client: Client;
  private readonly bucket: string;
  private readonly urlExpirySeconds: number;

  constructor(private readonly config: AppConfigService) {
    this.bucket = config.minioBucket;
    this.urlExpirySeconds = config.minioUrlExpirySeconds;
    this.client = new Client({
      endPoint: config.minioEndpoint,
      port: config.minioPort,
      useSSL: config.minioUseSsl,
      accessKey: config.minioAccessKey,
      secretKey: config.minioSecretKey,
    });
  }

  get bucketName(): string {
    return this.bucket;
  }

  get presignedUrlTtl(): number {
    return this.urlExpirySeconds;
  }

  async putObject(options: PutObjectOptions): Promise<void> {
    const meta = {
      'Content-Type': options.contentType,
      'X-Amz-Server-Side-Encryption': 'AES256',
      ...(options.metadata ?? {}),
    };

    try {
      await this.client.putObject(this.bucket, options.objectName, options.body, options.body.length, meta);
    } catch (error) {
      const err = error as Error;
      this.logger.error(`MinIO putObject failed for ${options.objectName}: ${err.message}`, err.stack);
      throw new ServiceUnavailableException('MinIO недоступен, попробуйте позже');
    }
  }

  // краткий RU-комментарий: получить список объектов по префиксу
  async listObjects(prefix: string): Promise<Array<{ name: string; size: number; lastModified: Date }>> {
    const result: Array<{ name: string; size: number; lastModified: Date }> = [];

    return await new Promise((resolve, reject) => {
      try {
        const stream = this.client.listObjectsV2(this.bucket, prefix, true);

        stream.on('data', (obj: any) => {
          if (!obj?.name) return;
          result.push({ name: obj.name, size: obj.size ?? 0, lastModified: obj.lastModified ?? new Date(0) });
        });

        stream.on('end', () => resolve(result));
        stream.on('error', (error: any) => {
          const err = error as Error;
          this.logger.error(`MinIO listObjects failed for prefix ${prefix}: ${err.message}`, err.stack);
          reject(new ServiceUnavailableException('MinIO недоступен при перечислении объектов'));
        });
      } catch (error) {
        const err = error as Error;
        this.logger.error(`MinIO listObjects threw for prefix ${prefix}: ${err.message}`, err.stack);
        reject(new ServiceUnavailableException('MinIO недоступен при перечислении объектов'));
      }
    });
  }

  async generatePresignedUrl(objectName: string, expirySeconds?: number): Promise<string> {
    const expiry = Math.max(1, expirySeconds ?? this.urlExpirySeconds);

    try {
      return await this.client.presignedGetObject(this.bucket, objectName, expiry);
    } catch (error) {
      const err = error as Error;
      this.logger.error(`MinIO presigned URL failed for ${objectName}: ${err.message}`, err.stack);
      throw new ServiceUnavailableException('MinIO недоступен для выдачи ссылки');
    }
  }
}
