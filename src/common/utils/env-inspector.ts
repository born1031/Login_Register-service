import { ConfigService } from '@nestjs/config';

export const isProduction = (configService: ConfigService): boolean => {
  const env = configService.get<string>('app.env', 'development').toLowerCase();

  return env === 'production';
};
