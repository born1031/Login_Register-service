import { ConfigService } from '@nestjs/config';

// Environments where the Swagger UI and OpenAPI document are served.
// Anything else (production, test, typos) is denied by default.
const SWAGGER_ENVS = ['development', 'dev', 'staging', 'stg'];

const getEnv = (configService: ConfigService): string =>
  configService.get<string>('app.env', 'development').toLowerCase();

export const isProduction = (configService: ConfigService): boolean => {
  return getEnv(configService) === 'production';
};

// Both conditions are required: SWAGGER_ENABLED=true and a DEV / STG APP_ENV.
export const isSwaggerEnabled = (configService: ConfigService): boolean => {
  const enabled = configService.get<boolean>('app.swaggerEnabled', false);

  return enabled === true && SWAGGER_ENVS.includes(getEnv(configService));
};
