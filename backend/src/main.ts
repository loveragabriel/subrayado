import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Railway puts two proxies in front of the app (verified on staging: with
  // 1 hop req.ip alternated between proxy addresses). Trusting exactly two
  // hops makes req.ip the client address without letting a forged
  // X-Forwarded-For pick it. Without this every client would share a single
  // throttling bucket.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 2));
  app.enableCors({
    origin: process.env.ALLOWED_ORIGIN,
    // The throttler sends the seconds left until the limit resets; the
    // frontend shows them instead of a vague "wait a minute"
    exposedHeaders: ['Retry-After'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown properties
      forbidNonWhitelisted: true,
      transform: true, // auto-transform payloads to DTO instances
    }),
  );
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
