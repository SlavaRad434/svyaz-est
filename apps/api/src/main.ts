import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { config } from './config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({
    origin: config.webOrigin,
    credentials: true,
  });
  await app.listen(config.port);
  console.log(`apps/api слушает :${config.port} (CORS: ${config.webOrigin})`);
}

bootstrap().catch((error) => {
  console.error('не удалось запустить сервер:', error);
  process.exit(1);
});
