import { appConfig } from './app.config';
import { argon2Config } from './argon2.config';
import { jwtConfig } from './jwt.config';
import { facebookConfig } from './facebook.config';

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
});
afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('appConfig', () => {
  beforeEach(() => {
    for (const k of ['APP_ENV', 'APP_PORT', 'APP_NAME', 'CORS_ORIGIN']) {
      delete process.env[k];
    }
  });

  it('uses defaults', () => {
    expect(appConfig()).toEqual({
      name: 'NestJS Application',
      port: 3000,
      env: 'development',
      corsOrigin: '*',
    });
  });

  it('reads and trims env values', () => {
    process.env.APP_ENV = ' staging ';
    process.env.APP_PORT = ' 8080 ';
    process.env.APP_NAME = ' My App ';
    process.env.CORS_ORIGIN = ' https://x.dev ';

    expect(appConfig()).toEqual({
      name: 'My App',
      port: 8080,
      env: 'staging',
      corsOrigin: 'https://x.dev',
    });
  });

  it.each(['abc', '0', '-1'])('rejects invalid APP_PORT %p', (port) => {
    process.env.APP_PORT = port;

    expect(() => appConfig()).toThrow('Invalid environment variable: APP_PORT');
  });

  it('forbids wildcard CORS in production', () => {
    process.env.APP_ENV = 'production';

    expect(() => appConfig()).toThrow(/CORS_ORIGIN must be set/);
  });

  it('allows a specific CORS origin in production', () => {
    process.env.APP_ENV = 'production';
    process.env.CORS_ORIGIN = 'https://x.dev';

    expect(appConfig().corsOrigin).toBe('https://x.dev');
  });
});

describe('argon2Config', () => {
  beforeEach(() => {
    for (const k of [
      'MEMORY_COST_NUM',
      'MEMORY_COST_EXP',
      'TIME_COST',
      'PARALLELISM',
    ]) {
      delete process.env[k];
    }
  });

  it('uses defaults (2^16 memory, time 3, parallelism 4)', () => {
    expect(argon2Config()).toEqual({
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
  });

  it('computes memoryCost as NUM ** EXP', () => {
    process.env.MEMORY_COST_NUM = '2';
    process.env.MEMORY_COST_EXP = '10';
    process.env.TIME_COST = '5';
    process.env.PARALLELISM = '2';

    expect(argon2Config()).toEqual({
      memoryCost: 1024,
      timeCost: 5,
      parallelism: 2,
    });
  });

  it.each([
    ['MEMORY_COST_NUM', 'MEMORY_COST'],
    ['MEMORY_COST_EXP', 'MEMORY_COST_LOG'],
    ['TIME_COST', 'TIME_COST'],
    ['PARALLELISM', 'PARALLELISM'],
  ])('rejects invalid %s', (key, name) => {
    process.env[key] = '0';

    expect(() => argon2Config()).toThrow(
      `Invalid environment variable: ${name}`,
    );
  });
});

describe('jwtConfig', () => {
  const keys = [
    'JWT_ACCESS_SECRET',
    'JWT_ACCESS_EXPIRES_IN',
    'JWT_REFRESH_SECRET',
    'JWT_REFRESH_EXPIRES_IN',
  ];

  beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = ' a ';
    process.env.JWT_ACCESS_EXPIRES_IN = '15m';
    process.env.JWT_REFRESH_SECRET = 'r';
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
  });

  it('returns trimmed values', () => {
    expect(jwtConfig()).toEqual({
      accessSecret: 'a',
      accessExpiresIn: '15m',
      refreshSecret: 'r',
      refreshExpiresIn: '7d',
    });
  });

  it.each(keys)('throws when %s is missing', (key) => {
    delete process.env[key];

    expect(() => jwtConfig()).toThrow('Missing JWT configuration');
  });

  it.each(keys)('throws when %s is blank', (key) => {
    process.env[key] = '   ';

    expect(() => jwtConfig()).toThrow('Missing JWT configuration');
  });
});

describe('facebookConfig', () => {
  beforeEach(() => {
    process.env.FACEBOOK_APP_ID = 'id';
    process.env.FACEBOOK_APP_SECRET = 'secret';
    delete process.env.FACEBOOK_SCOPE;
  });

  it('defaults scope to public_profile', () => {
    expect(facebookConfig()).toEqual({
      id: 'id',
      secret: 'secret',
      scope: ['public_profile'],
    });
  });

  it('splits scope on commas and whitespace', () => {
    process.env.FACEBOOK_SCOPE = ' public_profile, email  user_friends,';

    expect(facebookConfig().scope).toEqual([
      'public_profile',
      'email',
      'user_friends',
    ]);
  });

  it.each(['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET'])(
    'throws when %s is missing',
    (key) => {
      delete process.env[key];

      expect(() => facebookConfig()).toThrow(
        'Missing environment variables: FACEBOOK_APP_ID or FACEBOOK_APP_SECRET',
      );
    },
  );
});
