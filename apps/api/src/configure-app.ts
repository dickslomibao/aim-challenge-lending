import { INestApplication, ValidationPipe } from '@nestjs/common';
import {
  ProblemDetailsFilter,
  validationProblemFactory,
} from '@whitebank/core';

/** Shared by main.ts and e2e tests so both run the same pipes and filters. */
export function configureApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationProblemFactory,
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
}
