import { registerAs } from '@nestjs/config';

export type AppConfig = {
  name: string;
  port: number;
  env: string;
  corsOrigin: string;
};

export const appConfig = registerAs('app', (): AppConfig => {
  const env = process.env.APP_ENV?.trim() || 'development';
  const corsOrigin = process.env.CORS_ORIGIN?.trim() || '*';
  const port = process.env.APP_PORT
    ? Number.parseInt(process.env.APP_PORT.trim(), 10)
    : 3000;

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: APP_PORT');
  }

  if (env === 'production' && corsOrigin === '*') {
    throw new Error(
      'In production environment, CORS_ORIGIN must be set to a specific origin instead of "*".',
    );
  }

  return {
    name: process.env.APP_NAME?.trim() || 'NestJS Application',
    port,
    env,
    corsOrigin,
  };
});
