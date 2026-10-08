import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import passport from 'passport';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtGuard } from '../common/guards';

jest.mock('passport', () => ({
  __esModule: false,
  authenticate: jest.fn(),
}));

describe('AuthController', () => {
  let controller: AuthController;
  let authService: Record<
    | 'signUp'
    | 'login'
    | 'logout'
    | 'generateTokens'
    | 'generateState'
    | 'validateState'
    | 'generatePKCEChallenge'
    | 'clearOAuthCookies',
    jest.Mock
  >;
  const authenticate = (passport as unknown as { authenticate: unknown })
    .authenticate as jest.Mock<
    unknown,
    [string, object, (e: unknown, u?: unknown) => unknown]
  >;

  const makeRes = () =>
    ({ json: jest.fn(), cookie: jest.fn() }) as unknown as Response & {
      json: jest.Mock;
      cookie: jest.Mock;
    };
  const req = (extra: object = {}) =>
    ({ cookies: {}, ...extra }) as unknown as Request;

  beforeEach(async () => {
    authenticate.mockReset();
    authService = {
      signUp: jest.fn(),
      login: jest.fn(),
      logout: jest.fn(),
      generateTokens: jest.fn(),
      generateState: jest.fn(),
      validateState: jest.fn(),
      generatePKCEChallenge: jest.fn(),
      clearOAuthCookies: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    })
      .overrideGuard(JwtGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AuthController);
  });

  describe('signup', () => {
    it('creates the user and returns 201 message without leaking the user', async () => {
      authService.signUp.mockResolvedValue({ userId: 'u1' });
      const dto = { email: 'a@b.co', password: 'S3cur3!Passw0rd' };

      const res = await controller.signup(dto);

      expect(authService.signUp).toHaveBeenCalledWith(dto);
      expect(res).toEqual({
        code: 201,
        message: 'User created successfully, please verify your email address.',
      });
    });

    it('propagates service errors', async () => {
      authService.signUp.mockRejectedValue(new Error('dup'));

      await expect(
        controller.signup({ email: 'a@b.co', password: 'x' }),
      ).rejects.toThrow('dup');
    });
  });

  describe('login', () => {
    it('rejects unsupported providers', async () => {
      await expect(
        controller.login('google', req(), makeRes()),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('local: authenticates via passport and responds with tokens', async () => {
      const user = { userId: 'u1' };
      authService.login.mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
      });
      authenticate.mockImplementation(
        (_s, _o, cb: (e: unknown, u?: unknown) => Promise<void>) => () =>
          cb(null, user),
      );
      const res = makeRes();

      await controller.login('local', req(), res);

      expect(authenticate).toHaveBeenCalledWith(
        'local',
        expect.objectContaining({ session: false }),
        expect.any(Function),
      );
      expect(authService.login).toHaveBeenCalledWith(user);
      expect(res.json).toHaveBeenCalledWith({
        code: 200,
        message: 'Authentication successful',
        data: { accessToken: 'a', refreshToken: 'r' },
      });
    });

    it('local: rejects with BadRequestException when passport yields no user', async () => {
      authenticate.mockImplementation((_s, _o, cb) => () => cb(null, false));
      const res = makeRes();

      await expect(
        controller.login('local', req(), res),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(res.json).not.toHaveBeenCalled();
    });

    it('local: propagates passport errors (e.g. invalid credentials)', async () => {
      const err = new UnauthorizedException('Invalid email or password');
      authenticate.mockImplementation((_s, _o, cb) => () => cb(err));

      await expect(controller.login('local', req(), makeRes())).rejects.toBe(
        err,
      );
    });

    it('local: wraps non-Error passport failures into Error', async () => {
      authenticate.mockImplementation(
        (_s, _o, cb) => () => cb({ reason: 'x' }),
      );

      await expect(controller.login('local', req(), makeRes())).rejects.toThrow(
        '{"reason":"x"}',
      );
    });

    it('local: rejects when passport calls next with an error', async () => {
      authenticate.mockImplementation(
        () => (_req: unknown, _res: unknown, next: (e?: unknown) => void) =>
          next(new Error('missing credentials')),
      );

      await expect(controller.login('local', req(), makeRes())).rejects.toThrow(
        'missing credentials',
      );
    });
  });

  describe('callback', () => {
    it('rejects unsupported providers', async () => {
      await expect(
        controller.callback('github', 's', req(), makeRes()),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects the local provider', async () => {
      await expect(
        controller.callback('local', 's', req(), makeRes()),
      ).rejects.toThrow('Local provider does not support callback endpoint');
    });
  });

  describe('logout', () => {
    it('revokes the session identified by subId', async () => {
      authService.logout.mockResolvedValue(undefined);

      const res = await controller.logout(req({ user: { subId: 'sub' } }));

      expect(authService.logout).toHaveBeenCalledWith('sub');
      expect(res).toEqual({
        code: 200,
        message: 'User logged out successfully',
      });
    });

    it('throws UnauthorizedException when subId is missing', async () => {
      await expect(controller.logout(req({ user: {} }))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(authService.logout).not.toHaveBeenCalled();
    });
  });

  describe('refreshTokens', () => {
    it('issues new tokens without iat/exp/subId, then revokes the old session', async () => {
      const order: string[] = [];
      authService.generateTokens.mockImplementation(() => {
        order.push('generate');
        return Promise.resolve(['newA', 'newR']);
      });
      authService.logout.mockImplementation(() => {
        order.push('logout');
        return Promise.resolve();
      });

      const res = await controller.refreshTokens(
        req({
          user: { subId: 'old', userId: 'u1', name: 'N', iat: 1, exp: 2 },
        }),
      );

      expect(authService.generateTokens).toHaveBeenCalledWith({
        userId: 'u1',
        name: 'N',
      });
      expect(authService.logout).toHaveBeenCalledWith('old');
      expect(order).toEqual(['generate', 'logout']);
      expect(res).toEqual({
        code: 200,
        message: 'Tokens refreshed successfully',
        data: { accessToken: 'newA', refreshToken: 'newR' },
      });
    });

    it('throws UnauthorizedException when subId is missing', async () => {
      await expect(
        controller.refreshTokens(req({ user: { userId: 'u1' } })),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(authService.generateTokens).not.toHaveBeenCalled();
    });
  });
});
