import { Controller, Get } from '@nestjs/common';

/** Liveness check for the dev environment and deploys. */
@Controller()
export class AppController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
