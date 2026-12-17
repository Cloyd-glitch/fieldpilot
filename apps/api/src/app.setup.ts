import { type INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import { getAllowedOrigins } from './env.js';

export function configureApp(app: INestApplication): INestApplication {
  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  return app;
}
