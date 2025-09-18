import { Controller, Get } from '@nestjs/common';

import { Public } from '../common/decorators/public.decorator';

import { APP_NAME } from '../common/constants';

@Controller('health')
export class HealthController {
  @Public()
  @Get('liveness')
  liveness() {
    return {
      status: 'ok',
      service: APP_NAME,
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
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
