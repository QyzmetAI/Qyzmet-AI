import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

import { AppConfigService } from '../../config/config.module';

type AntivirusStatus = 'clean' | 'infected';

export interface AntivirusScanResult {
  status: AntivirusStatus;
  output: string;
}

const CLAMDSCAN_TIMEOUT_MS = 60_000;

@Injectable()
export class AntivirusService {
  private readonly logger = new Logger(AntivirusService.name);

  constructor(private readonly config: AppConfigService) {}

  async scanFile(filePath: string): Promise<AntivirusScanResult> {
    const configPath = await this.writeTempConfig();

    try {
      return await this.runClamdscan(filePath, configPath);
    } finally {
      await fs.unlink(configPath).catch(() => undefined);
    }
  }

  private async writeTempConfig(): Promise<string> {
    const tmpDirectory = tmpdir();
    const filePath = join(tmpDirectory, `clamdscan-${randomUUID()}.conf`);
    const content = `TCPSocket ${this.config.clamavPort}\nTCPAddr ${this.config.clamavHost}\n`;

    await fs.writeFile(filePath, content, { encoding: 'utf8' });

    return filePath;
  }

  private runClamdscan(filePath: string, configPath: string): Promise<AntivirusScanResult> {
    return new Promise((resolve, reject) => {
      const args = [`--config-file=${configPath}`, '--fdpass', '--no-summary', filePath];
      const child = spawn('clamdscan', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new ServiceUnavailableException('ClamAV сканирование превысило лимит времени'));
      }, CLAMDSCAN_TIMEOUT_MS);

      child.stdout?.on('data', (chunk) => {
        stdout += chunk.toString();
      });

      child.stderr?.on('data', (chunk) => {
        stderr += chunk.toString();
      });

      child.on('error', (error) => {
        clearTimeout(timeout);
        const err = error as NodeJS.ErrnoException;

        if (err.code === 'ENOENT') {
          this.logger.error('clamdscan binary not found');
          reject(new ServiceUnavailableException('ClamAV не установлен'));
          return;
        }

        this.logger.error(`clamdscan failed: ${err.message}`, err.stack);
        reject(new ServiceUnavailableException('ClamAV недоступен'));
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        const output = stdout || stderr;

        if (code === 0) {
          resolve({ status: 'clean', output });
          return;
        }

        if (code === 1) {
          this.logger.warn(`ClamAV обнаружил угрозу: ${output}`);
          resolve({ status: 'infected', output });
          return;
        }

        this.logger.error(`clamdscan завершился с кодом ${code}: ${output}`);
        reject(new ServiceUnavailableException('ClamAV недоступен'));
      });
    });
  }
}
