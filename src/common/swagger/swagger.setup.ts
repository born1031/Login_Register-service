import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { isSwaggerEnabled } from '../utils';

export const SWAGGER_PATH = 'api/docs';
export const BEARER_AUTH = 'access-token';

/**
 * Serve the Swagger UI at /api/docs and the OpenAPI JSON at /api/docs-json.
 * Off by default: needs SWAGGER_ENABLED=true, and is only served in DEV / STG
 * (APP_ENV = development | dev | staging | stg), never in production.
 *
 * Returns whether the docs were mounted.
 */
export const setupSwagger = (
  app: INestApplication,
  configService: ConfigService,
): boolean => {
  if (!isSwaggerEnabled(configService)) {
    return false;
  }

  const env = configService.get<string>('app.env', 'development');
  const config = new DocumentBuilder()
    .setTitle(configService.get<string>('app.name', 'NestJS Application'))
    .setDescription(
      'Login / Register service API. Errors are returned as RFC 9457 Problem Details.',
    )
    .setVersion(process.env.npm_package_version ?? '0.0.1')
    .addTag('auth', 'Sign up, login, OAuth, tokens and email verification')
    .addTag('user', 'User management (login required)')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Access token. For POST /api/auth/token/refresh use the refresh token instead.',
      },
      BEARER_AUTH,
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    customSiteTitle: `API Docs (${env})`,
    swaggerOptions: { persistAuthorization: true },
  });

  new Logger('Swagger').log(`Swagger UI enabled at /${SWAGGER_PATH} (${env})`);

  return true;
};
