import { registerAs } from '@nestjs/config';

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
};

export const mailConfig = registerAs('mail', (): MailConfig => {
  const port = process.env.MAIL_PORT
    ? Number.parseInt(process.env.MAIL_PORT.trim(), 10)
    : 0;
  const user = process.env.MAIL_USER?.trim();
  const pass = process.env.MAIL_PASS?.trim();

  if (!user || !pass) {
    throw new Error('Invalid environment variable: MAIL_USER or MAIL_PASS');
  }

  if (!port || !Number.isFinite(port) || port <= 0) {
    throw new Error('Invalid environment variable: MAIL_PORT');
  }

  return {
    host: process.env.MAIL_HOST?.trim() || 'localhost',
    port,
    secure: port === 465,
    user,
    pass,
  };
});
