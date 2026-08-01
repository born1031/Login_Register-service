import { registerAs } from '@nestjs/config';

export type AppConfig = {
  name: string;
  port: number;
  env: string;
  corsOrigin: string;
};

export const appConfig = registerAs('app', (): AppConfig => {
  const port = process.env.APP_PORT
    ? Number.parseInt(process.env.APP_PORT.trim(), 10)
    : 3000;

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: APP_PORT');
  }

  return {
    name: process.env.APP_NAME?.trim() || 'NestJS Application',
    port,
    env: process.env.APP_ENV?.trim() || 'development',
    corsOrigin: process.env.CORS_ORIGIN?.trim() || '*',
  };
});
