import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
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
  let userService: Record<'find' | 'create', jest.Mock>;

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
    userService = { find: jest.fn(), create: jest.fn() };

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

  describe('OAuth state', () => {
    it('generateState stores a random 64-hex state for 5 minutes', async () => {
      const state = await service.generateState();

      expect(state).toMatch(/^[0-9a-f]{64}$/);
      expect(redisService.set).toHaveBeenCalledWith(
        `oauth_state:${state}`,
        'valid',
        300,
      );
      await expect(service.generateState()).resolves.not.toBe(state);
    });

    it('validateState returns true and consumes a known state', async () => {
      redisService.exists.mockResolvedValue(1);

      await expect(service.validateState('s')).resolves.toBe(true);
      expect(redisService.delete).toHaveBeenCalledWith('oauth_state:s');
    });

    it('validateState returns false for unknown/expired state', async () => {
      redisService.exists.mockResolvedValue(0);

      await expect(service.validateState('s')).resolves.toBe(false);
      expect(redisService.delete).not.toHaveBeenCalled();
    });
  });

  describe('clearOAuthCookies', () => {
    it('clears state and code_verifier cookies', () => {
      const clearCookie = jest.fn();
      const res = { clearCookie } as unknown as Response;

      service.clearOAuthCookies(res);

      const opts: unknown = expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
      });
      expect(clearCookie).toHaveBeenCalledWith('state', opts);
      expect(clearCookie).toHaveBeenCalledWith('code_verifier', opts);
    });
  });

  describe('PKCE', () => {
    it('generates a verifier/challenge pair that validates', () => {
      const { codeVerifier, codeChallenge } = service.generatePKCEChallenge();

      expect(codeVerifier).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(service.validatePKCEChallenge(codeVerifier, codeChallenge)).toBe(
        true,
      );
    });

    it('rejects a mismatching verifier', () => {
      const { codeChallenge } = service.generatePKCEChallenge();

      expect(service.validatePKCEChallenge('other', codeChallenge)).toBe(false);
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

    it('with password: finds without the password and verifies the hash', async () => {
      userService.find.mockResolvedValue([user]);
      cryptoService.verifyPassword.mockResolvedValue(true);

      await expect(
        service.validateUser({ email: 'a@b.co', password: 'pw' }),
      ).resolves.toBe(user);
      expect(userService.find).toHaveBeenCalledWith({ email: 'a@b.co' }, 1, 0);
      expect(cryptoService.verifyPassword).toHaveBeenCalledWith('hash', 'pw');
    });

    it('with password: returns null when the password is wrong', async () => {
      userService.find.mockResolvedValue([user]);
      cryptoService.verifyPassword.mockResolvedValue(false);

      await expect(
        service.validateUser({ email: 'a@b.co', password: 'bad' }),
      ).resolves.toBeNull();
    });

    it('with password: returns null when the user does not exist', async () => {
      userService.find.mockResolvedValue([]);
      cryptoService.verifyPassword.mockResolvedValue(false);

      await expect(
        service.validateUser({ email: 'x@y.zz', password: 'pw' }),
      ).resolves.toBeNull();
      expect(cryptoService.verifyPassword).toHaveBeenCalledWith('', 'pw');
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
});
