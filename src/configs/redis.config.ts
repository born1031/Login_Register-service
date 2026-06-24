import { registerAs } from '@nestjs/config';

export type RedisConfig = {
  host: string;
  port: number;
  password?: string;
};

export const redisConfig = registerAs('redis', (): RedisConfig => {
  const host = process.env.REDIS_HOST || 'localhost';
  const portRaw = process.env.REDIS_PORT;
  const port = portRaw ? Number.parseInt(portRaw, 10) : 6379;
  const password = process.env.REDIS_PASSWORD;

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: REDIS_PORT');
  }

  return {
    host,
    port,
    password,
  };
});
