import { registerAs } from '@nestjs/config';

export type FacebookConfig = {
  id: string;
  secret: string;
  scope: string[];
};

export const facebookConfig = registerAs('facebook', (): FacebookConfig => {
  const id = process.env.FACEBOOK_APP_ID;
  const secret = process.env.FACEBOOK_APP_SECRET;
  const scope = (process.env.FACEBOOK_SCOPE || 'public_profile')
    .split(/[\s,]+/)
    .filter(Boolean);

  if (!id || !secret) {
    throw new Error(
      'Missing environment variables: FACEBOOK_APP_ID or FACEBOOK_APP_SECRET',
    );
  }

  return {
    id,
    secret,
    scope,
  };
});
