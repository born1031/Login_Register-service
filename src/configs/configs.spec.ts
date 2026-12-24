import { appConfig } from './app.config';
import { argon2Config } from './argon2.config';
import { jwtConfig } from './jwt.config';
import { facebookConfig } from './facebook.config';
import { mailConfig } from './mail.config';

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
});
afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe('appConfig', () => {
  beforeEach(() => {
    for (const k of [
      'APP_ENV',
      'APP_PORT',
      'APP_NAME',
      'APP_DOMAIN',
      'SWAGGER_ENABLED',
    ]) {
      delete process.env[k];
    }
  });

  it('uses defaults', () => {
    expect(appConfig()).toEqual({
      name: 'NestJS Application',
      port: 3000,
      env: 'development',
      domain: '*',
      swaggerEnabled: false,
    });
  });

  it('reads and trims env values', () => {
    process.env.APP_ENV = ' staging ';
    process.env.APP_PORT = ' 8080 ';
    process.env.APP_NAME = ' My App ';
    process.env.APP_DOMAIN = ' https://x.dev ';
    process.env.SWAGGER_ENABLED = ' TRUE ';

    expect(appConfig()).toEqual({
      name: 'My App',
      port: 8080,
      env: 'staging',
      domain: 'https://x.dev',
      swaggerEnabled: true,
    });
  });

  it.each(['false', '1', 'yes', ''])(
    'keeps Swagger off for SWAGGER_ENABLED=%p',
    (value) => {
      process.env.SWAGGER_ENABLED = value;

      expect(appConfig().swaggerEnabled).toBe(false);
    },
  );

  it.each(['abc', '0', '-1'])('rejects invalid APP_PORT %p', (port) => {
    process.env.APP_PORT = port;

    expect(() => appConfig()).toThrow('Invalid environment variable: APP_PORT');
  });

  it('forbids wildcard domain in production', () => {
    process.env.APP_ENV = 'production';

    expect(() => appConfig()).toThrow(/APP_DOMAIN must be set/);
  });

  it('allows a specific domain in production', () => {
    process.env.APP_ENV = 'production';
    process.env.APP_DOMAIN = 'https://x.dev';

    expect(appConfig().domain).toBe('https://x.dev');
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

describe('mailConfig', () => {
  beforeEach(() => {
    process.env.MAIL_USER = ' user ';
    process.env.MAIL_PASS = ' pass ';
    process.env.MAIL_PORT = ' 587 ';
    delete process.env.MAIL_HOST;
    delete process.env.MAIL_SECURE;
  });

  it('returns trimmed values with host defaulting to localhost', () => {
    expect(mailConfig()).toEqual({
      host: 'localhost',
      port: 587,
      secure: false,
      user: 'user',
      pass: 'pass',
    });
  });

  it('reads MAIL_HOST', () => {
    process.env.MAIL_HOST = ' smtp.x.dev ';

    expect(mailConfig().host).toBe('smtp.x.dev');
  });

  it('enables secure when port is 465', () => {
    process.env.MAIL_PORT = '465';

    expect(mailConfig()).toMatchObject({ port: 465, secure: true });
  });

  it('derives secure from the port only', () => {
    process.env.MAIL_SECURE = 'true';

    expect(mailConfig().secure).toBe(false);
  });

  it.each(['MAIL_USER', 'MAIL_PASS'])('throws when %s is missing', (key) => {
    delete process.env[key];

    expect(() => mailConfig()).toThrow(
      'Invalid environment variable: MAIL_USER or MAIL_PASS',
    );
  });

  it.each(['MAIL_USER', 'MAIL_PASS'])('throws when %s is blank', (key) => {
    process.env[key] = '   ';

    expect(() => mailConfig()).toThrow(
      'Invalid environment variable: MAIL_USER or MAIL_PASS',
    );
  });

  it.each([undefined, 'abc', '0', '-1'])(
    'rejects invalid MAIL_PORT %p',
    (port) => {
      if (port === undefined) delete process.env.MAIL_PORT;
      else process.env.MAIL_PORT = port;

      expect(() => mailConfig()).toThrow(
        'Invalid environment variable: MAIL_PORT',
      );
    },
  );
});
