import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // Only the backoffice server calls the API (ADR-002 R2); CORS stays narrow for local tools.
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3001' });

  // Local tool only (SWAGGER_ENABLED=true, never in production): see swagger.ts.
  setupSwagger(app);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
