import { registerAs } from '@nestjs/config';

export type RedisConfig = {
  host: string;
  port: number;
  password?: string;
};

export const redisConfig = registerAs('redis', (): RedisConfig => {
  const port = process.env.REDIS_PORT
    ? Number.parseInt(process.env.REDIS_PORT.trim(), 10)
    : 6379;
  const password = process.env.REDIS_PASSWORD?.trim();

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: REDIS_PORT');
  }

  return {
    host: process.env.REDIS_HOST?.trim() || 'localhost',
    port,
    password,
  };
});
