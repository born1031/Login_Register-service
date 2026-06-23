import { registerAs } from '@nestjs/config';

export type MongoDBConfig = {
  uri: string | undefined;
  host: string;
  port: number;
  database: string;
};

export const mongodbConfig = registerAs('mongoDB', (): MongoDBConfig => {
  const uri = process.env.MONGO_DB_URI;
  const host = process.env.MONGO_DB_HOST || 'localhost';
  const portRaw = process.env.MONGO_DB_PORT;
  const port = portRaw ? Number.parseInt(portRaw, 10) : 27017;
  const database = process.env.MONGO_DB_NAME?.trim();

  if (!database) {
    throw new Error('Missing required environment variable: MONGO_DB_NAME');
  }

  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: MONGO_DB_PORT');
  }

  return {
    uri,
    host,
    port,
    database,
  };
});
