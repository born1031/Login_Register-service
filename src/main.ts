import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { GlobalExceptionFilter } from './common/exception_filters';
import cookieParser from 'cookie-parser';
import { setupSwagger } from './common/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Set global prefix for all routes
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });

  // Use global exception filter - RFC 9457 Problem Details
  app.useGlobalFilters(new GlobalExceptionFilter());

  // CORS configuration
  app.enableCors({
    origin: configService.get<string>('app.domain', '*'),
    credentials: true,
  });

  // Use global validation pipe for request validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Parse cookies from incoming requests globally
  app.use(cookieParser());

  // TODO: add rate limit for all API requests.

  // Swagger UI at /api/docs, only with SWAGGER_ENABLED=true in DEV / STG
  setupSwagger(app, configService);

  await app.listen(configService.get<number>('app.port', 3000));

  console.log(`Application is running on: ${await app.getUrl()}`);
}

void bootstrap();
