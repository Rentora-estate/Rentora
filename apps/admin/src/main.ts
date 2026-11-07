import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AdminModule } from './admin.module';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://192.168.10.63:3000',
];

const PRIVATE_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

async function bootstrap() {
  const app = await NestFactory.create(AdminModule);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.enableShutdownHooks();

  app.enableCors({
    origin: (origin, callback) => {
      if (
        !origin ||
        DEFAULT_ALLOWED_ORIGINS.includes(origin) ||
        (process.env.NODE_ENV !== 'production' &&
          PRIVATE_LAN_ORIGIN_REGEX.test(origin))
      ) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`), false);
      }
    },
    credentials: true,
  });

  const port = Number(process.env.ADMIN_PORT) || 2020;
  await app.listen(port, '0.0.0.0');
  console.log(`Admin running on port - ${port}`);
}

void bootstrap();
