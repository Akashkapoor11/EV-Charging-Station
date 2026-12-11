import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  const accessSecret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
  const refreshSecret = config.getOrThrow<string>('JWT_REFRESH_SECRET');
  if (accessSecret.length < 32 || refreshSecret.length < 32 || accessSecret === refreshSecret) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different secrets of at least 32 characters.');
  }
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  const origins = (config.get<string>('CLIENT_URL') || 'http://localhost:5173').split(',').map((x) => x.trim());
  app.enableCors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'] });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true, transformOptions: { enableImplicitConversion: true } }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Green Mobility Charge Hub API')
    .setDescription('REST API for EV charging station discovery, slot booking, sessions, billing, maintenance and reporting.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, { swaggerOptions: { persistAuthorization: true } });

  const port = Number(config.get('PORT') || 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`GreenHub API listening at http://localhost:${port}/api/v1`);
  console.log(`Swagger UI available at http://localhost:${port}/docs`);
}

bootstrap().catch((error) => {
  console.error('API failed to start', error);
  process.exit(1);
});
