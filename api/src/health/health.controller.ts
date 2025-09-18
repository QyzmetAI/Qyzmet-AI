import { Controller, Get } from '@nestjs/common';

import { APP_NAME } from '../common/constants';

@Controller('health')
export class HealthController {
  @Get('liveness')
  liveness() {
    return {
      status: 'ok',
      service: APP_NAME,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('readiness')
  readiness() {
    return {
      status: 'ok',
      service: APP_NAME,
      timestamp: new Date().toISOString(),
      checks: {
        api: 'ready',
      },
    };
  }
}
