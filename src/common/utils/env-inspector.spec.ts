import { ConfigService } from '@nestjs/config';
import { isProduction } from './env-inspector';

describe('isProduction', () => {
  const get = jest.fn(
    (_key: string, fallback: string, env?: string) => env ?? fallback,
  );
  const makeConfig = (env?: string) =>
    ({
      get: (key: string, fallback: string) => get(key, fallback, env),
    }) as unknown as ConfigService;

  beforeEach(() => get.mockClear());

  it.each(['production', 'PRODUCTION', 'Production'])(
    'returns true for %p',
    (env) => {
      expect(isProduction(makeConfig(env))).toBe(true);
    },
  );

  it.each(['development', 'staging', 'test', 'prod'])(
    'returns false for %p',
    (env) => {
      expect(isProduction(makeConfig(env))).toBe(false);
    },
  );

  it('defaults to development when app.env is not set', () => {
    expect(isProduction(makeConfig())).toBe(false);
    expect(get).toHaveBeenCalledWith('app.env', 'development', undefined);
  });
});
