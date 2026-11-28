import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Swagger is a local development tool: it pre-fills the demo sign-in, so it must never be
 * reachable in a shared or public environment. It is mounted only when SWAGGER_ENABLED=true,
 * and never when NODE_ENV=production.
 */
export function isSwaggerEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.SWAGGER_ENABLED === 'true' && env.NODE_ENV !== 'production';
}

/** Mounts Swagger at /docs when enabled. Returns whether it was mounted. */
export function setupSwagger(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (!isSwaggerEnabled(env)) return false;
  const config = new DocumentBuilder()
    .setTitle('WhiteBank Lending API')
    .setVersion('0.1')
    // Sign in with POST /auth/login, then authorize with the returned token.
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));
  return true;
}
