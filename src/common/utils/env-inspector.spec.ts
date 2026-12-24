import { ConfigService } from '@nestjs/config';
import { isProduction, isSwaggerEnabled } from './env-inspector';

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

describe('isSwaggerEnabled', () => {
  const makeConfig = (env?: string, swaggerEnabled?: boolean) =>
    ({
      get: (key: string, fallback: unknown) => {
        if (key === 'app.env') return env ?? fallback;
        if (key === 'app.swaggerEnabled') return swaggerEnabled ?? fallback;
        return fallback;
      },
    }) as unknown as ConfigService;

  it.each(['development', 'dev', 'staging', 'stg', 'STG', 'Development'])(
    'returns true for %p when SWAGGER_ENABLED is on',
    (env) => {
      expect(isSwaggerEnabled(makeConfig(env, true))).toBe(true);
    },
  );

  it.each(['production', 'prod', 'test', 'uat', ''])(
    'returns false for %p even when SWAGGER_ENABLED is on',
    (env) => {
      expect(isSwaggerEnabled(makeConfig(env, true))).toBe(false);
    },
  );

  it.each(['development', 'staging'])(
    'returns false for %p when SWAGGER_ENABLED is off',
    (env) => {
      expect(isSwaggerEnabled(makeConfig(env, false))).toBe(false);
    },
  );

  it('is off by default (SWAGGER_ENABLED not set)', () => {
    expect(isSwaggerEnabled(makeConfig())).toBe(false);
    expect(isSwaggerEnabled(makeConfig('development'))).toBe(false);
  });
});
