import { registerAs } from '@nestjs/config';

export type MongoDBConfig = {
  uri: string | undefined;
  database: string;
};

export const mongodbConfig = registerAs('mongoDB', (): MongoDBConfig => {
  const port = process.env.MONGO_DB_PORT
    ? Number.parseInt(process.env.MONGO_DB_PORT.trim(), 10)
    : 27017;
  const database = process.env.MONGO_DB_NAME?.trim();

  if (!database) {
    throw new Error('Missing required environment variable: MONGO_DB_NAME');
  }

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: MONGO_DB_PORT');
  }

  return {
    uri: process.env.MONGO_DB_URI?.trim(),
    database,
  };
});
