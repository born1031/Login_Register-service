import { registerAs } from '@nestjs/config';

export type JWTConfig = {
  accessSecret: string;
  accessExpiresIn: string;
  refreshSecret: string;
  refreshExpiresIn: string;
};

export const jwtConfig = registerAs('jwt', (): JWTConfig => {
  const config = {
    accessSecret: process.env.JWT_ACCESS_SECRET?.trim(),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN?.trim(),
    refreshSecret: process.env.JWT_REFRESH_SECRET?.trim(),
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN?.trim(),
  };

  if (
    Object.values(config).some((value) => {
      return value === undefined || value === null || value === '';
    })
  ) {
    throw new Error('Missing JWT configuration');
  }

  return config as JWTConfig;
});
