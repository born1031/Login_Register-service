import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { RedisService } from '../infra/redis/redis.service';
import { UserService } from '../user/user.service';
import { User } from '../user/entities';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: { signAsync: jest.Mock };
  let redisService: Record<'set' | 'get' | 'delete' | 'exists', jest.Mock>;
  let cryptoService: Record<'hashPassword' | 'verifyPassword', jest.Mock>;
  let userService: Record<
    'find' | 'findOneWithPassword' | 'create' | 'update',
    jest.Mock
  >;

  const jwtConfig = {
    accessSecret: 'access-secret',
    accessExpiresIn: '15m',
    refreshSecret: 'refresh-secret',
    refreshExpiresIn: '7d',
  };

  beforeEach(async () => {
    jwtService = {
      signAsync: jest
        .fn()
        .mockImplementation((_p, opts: { secret: string }) =>
          Promise.resolve(`token-for-${opts.secret}`),
        ),
    };
    redisService = {
      set: jest.fn().mockResolvedValue('OK'),
      get: jest.fn(),
      delete: jest.fn().mockResolvedValue(1),
      exists: jest.fn(),
    };
    cryptoService = {
      hashPassword: jest.fn().mockResolvedValue('hashed'),
      verifyPassword: jest.fn(),
    };
    userService = {
      find: jest.fn(),
      findOneWithPassword: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: ConfigService,
          useValue: {
            get: (k: string) => (k === 'jwt' ? jwtConfig : undefined),
          },
        },
        { provide: CryptoService, useValue: cryptoService },
        { provide: UserService, useValue: userService },
        { provide: RedisService, useValue: redisService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('generateTokens', () => {
    it('signs access and refresh tokens with their own secret and expiry', async () => {
      const tokens = await service.generateTokens({ userId: 'u1' });

      expect(tokens).toEqual([
        'token-for-access-secret',
        'token-for-refresh-secret',
      ]);

      const [[accessPayload, accessOpts], [refreshPayload, refreshOpts]] =
        jwtService.signAsync.mock.calls as [
          [{ subId: string }, unknown],
          [{ subId: string }, unknown],
        ];
      expect(accessPayload).toMatchObject({ userId: 'u1' });
      expect(accessPayload.subId).toMatch(/^[0-9a-f]{64}$/);
      expect(refreshPayload.subId).toBe(accessPayload.subId);
      expect(accessOpts).toEqual({ secret: 'access-secret', expiresIn: 900 });
      expect(refreshOpts).toEqual({
        secret: 'refresh-secret',
        expiresIn: 604800,
      });
    });

    it('stores both tokens in redis keyed by subId with matching ttl', async () => {
      await service.generateTokens({});

      const [[{ subId }]] = jwtService.signAsync.mock.calls as [
        [{ subId: string }],
      ];
      expect(redisService.set).toHaveBeenCalledWith(
        `access_token:${subId}`,
        'token-for-access-secret',
        900,
      );
      expect(redisService.set).toHaveBeenCalledWith(
        `refresh_token:${subId}`,
        'token-for-refresh-secret',
        604800,
      );
    });
  });

  describe('validateUser', () => {
    const user = { userId: 'u1', email: 'a@b.co', password: 'hash' } as User;

    it('without password: looks up by the full info', async () => {
      userService.find.mockResolvedValue([user]);

      await expect(service.validateUser({ email: 'a@b.co' })).resolves.toBe(
        user,
      );
      expect(userService.find).toHaveBeenCalledWith({ email: 'a@b.co' }, 1, 0);
      expect(cryptoService.verifyPassword).not.toHaveBeenCalled();
    });

    it('without password: returns null when not found', async () => {
      userService.find.mockResolvedValue([]);

      await expect(
        service.validateUser({ email: 'x@y.zz' }),
      ).resolves.toBeNull();
    });

    it('with password: verifies the hash and returns the user without it', async () => {
      userService.findOneWithPassword.mockResolvedValue(user);
      cryptoService.verifyPassword.mockResolvedValue(true);

      const result = await service.validateUser({
        email: 'a@b.co',
        password: 'pw',
      });

      expect(userService.findOneWithPassword).toHaveBeenCalledWith({
        email: 'a@b.co',
      });
      expect(userService.find).not.toHaveBeenCalled();
      expect(cryptoService.verifyPassword).toHaveBeenCalledWith('hash', 'pw');
      expect(result).toEqual({ userId: 'u1', email: 'a@b.co' });
      expect(result).not.toHaveProperty('password');
    });

    it('with password: returns null when the password is wrong', async () => {
      userService.findOneWithPassword.mockResolvedValue(user);
      cryptoService.verifyPassword.mockResolvedValue(false);

      await expect(
        service.validateUser({ email: 'a@b.co', password: 'bad' }),
      ).resolves.toBeNull();
    });

    it('with password: returns null when the user does not exist', async () => {
      userService.findOneWithPassword.mockResolvedValue(null);

      await expect(
        service.validateUser({ email: 'x@y.zz', password: 'pw' }),
      ).resolves.toBeNull();
      expect(cryptoService.verifyPassword).not.toHaveBeenCalled();
    });

    it('with password: returns null when the user has no password set', async () => {
      userService.findOneWithPassword.mockResolvedValue({
        userId: 'u2',
        email: 'a@b.co',
      });

      await expect(
        service.validateUser({ email: 'a@b.co', password: 'pw' }),
      ).resolves.toBeNull();
      expect(cryptoService.verifyPassword).not.toHaveBeenCalled();
    });
  });

  describe('signUp', () => {
    it('hashes the password before creating the user', async () => {
      userService.create.mockResolvedValue({ userId: 'u1' });

      await expect(
        service.signUp({
          email: 'a@b.co',
          password: 'S3cur3!Passw0rd',
          name: 'N',
        }),
      ).resolves.toEqual({ userId: 'u1' });
      expect(cryptoService.hashPassword).toHaveBeenCalledWith(
        'S3cur3!Passw0rd',
      );
      expect(userService.create).toHaveBeenCalledWith({
        email: 'a@b.co',
        name: 'N',
        password: 'hashed',
      });
    });

    it('propagates creation errors', async () => {
      userService.create.mockRejectedValue(new Error('dup'));

      await expect(
        service.signUp({ email: 'a@b.co', password: 'x' }),
      ).rejects.toThrow('dup');
    });
  });

  describe('login', () => {
    it('issues tokens with userId/name/avatar only', async () => {
      const spy = jest
        .spyOn(service, 'generateTokens')
        .mockResolvedValue(['a', 'r']);

      const res = await service.login({
        userId: 'u1',
        name: 'N',
        avatar: 'img',
        email: 'a@b.co',
        password: 'hash',
      });

      expect(spy).toHaveBeenCalledWith({
        userId: 'u1',
        name: 'N',
        avatar: 'img',
      });
      expect(res).toEqual({ accessToken: 'a', refreshToken: 'r' });
    });
  });

  describe('logout', () => {
    it('removes both tokens from redis', async () => {
      await service.logout('sub');

      expect(redisService.delete).toHaveBeenCalledWith('access_token:sub');
      expect(redisService.delete).toHaveBeenCalledWith('refresh_token:sub');
    });
  });

  describe('verifyEmail', () => {
    const token = Buffer.from('u1:abc123', 'utf8').toString('base64url');

    it('marks the user verified and deletes the token when it matches', async () => {
      redisService.get.mockResolvedValue(token);
      userService.update.mockResolvedValue({ userId: 'u1' });

      await expect(service.verifyEmail(token)).resolves.toBe(true);
      expect(redisService.get).toHaveBeenCalledWith('email-verify:u1');
      expect(userService.update).toHaveBeenCalledWith('u1', {
        isEmailVerified: true,
      });
      expect(redisService.delete).toHaveBeenCalledWith('email-verify:u1');
    });

    it('keeps the token when the user update fails', async () => {
      redisService.get.mockResolvedValue(token);
      userService.update.mockRejectedValue(new Error('db down'));

      await expect(service.verifyEmail(token)).rejects.toThrow('db down');
      expect(redisService.delete).not.toHaveBeenCalled();
    });

    it('returns false when no token is stored (expired or unknown)', async () => {
      redisService.get.mockResolvedValue(null);

      await expect(service.verifyEmail(token)).resolves.toBe(false);
      expect(userService.update).not.toHaveBeenCalled();
      expect(redisService.delete).not.toHaveBeenCalled();
    });

    it('returns false when the stored token differs', async () => {
      redisService.get.mockResolvedValue(
        Buffer.from('u1:other', 'utf8').toString('base64url'),
      );

      await expect(service.verifyEmail(token)).resolves.toBe(false);
      expect(userService.update).not.toHaveBeenCalled();
    });

    it('looks up by the userId decoded from a malformed token', async () => {
      redisService.get.mockResolvedValue(null);

      await expect(service.verifyEmail('garbage')).resolves.toBe(false);
      expect(redisService.get).toHaveBeenCalledWith(
        `email-verify:${Buffer.from('garbage', 'base64url').toString('utf8').split(':')[0]}`,
      );
    });

    it('propagates redis lookup errors', async () => {
      redisService.get.mockRejectedValue(new Error('redis down'));

      await expect(service.verifyEmail(token)).rejects.toThrow('redis down');
    });
  });
});
