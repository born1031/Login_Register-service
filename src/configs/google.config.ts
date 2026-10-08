import { registerAs } from '@nestjs/config';

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
};

export const googleConfig = registerAs('google', (): GoogleConfig => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(
      'Missing environment variables: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET',
    );
  }

  return {
    clientId,
    clientSecret,
  };
});
