import './env.js'; // must stay first: @fieldpilot/db reads DATABASE_URL when imported
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

const app = await NestFactory.create(AppModule, { rawBody: true }); // rawBody: webhooks
configureApp(app);
await app.listen(process.env.PORT ?? 3001);
