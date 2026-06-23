import { registerAs } from '@nestjs/config';

export type AppConfig = {
  name: string;
  port: number;
  env: string;
};

export const appConfig = registerAs('app', (): AppConfig => {
  const name = process.env.APP_NAME || 'NestJS Application';
  const portRaw = process.env.APP_PORT;
  const env = process.env.APP_ENV || 'development';
  const port = portRaw ? Number.parseInt(portRaw, 10) : 3000;

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: APP_PORT');
  }

  return {
    name,
    port,
    env,
  };
});
