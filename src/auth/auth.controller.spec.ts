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
    'signUp' | 'login' | 'logout' | 'generateTokens',
    jest.Mock
  >;
  const authenticate = (passport as unknown as { authenticate: unknown })
    .authenticate as jest.Mock<
    unknown,
    [string, object, (e: unknown, u?: unknown) => unknown]
  >;

  const makeRes = () => {
    const listeners: Record<string, () => void> = {};
    return {
      once: jest.fn((event: string, fn: () => void) => {
        listeners[event] = fn;
      }),
      emit: (event: string) => listeners[event]?.(),
    } as unknown as Response & { emit: (event: string) => void };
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

  describe('localLogin', () => {
    it('issues tokens for the user set by the local guard', async () => {
      const user = { userId: 'u1' };
      authService.login.mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
      });

      const res = await controller.localLogin(req({ user }));

      expect(authService.login).toHaveBeenCalledWith(user);
      expect(res).toEqual({
        code: 200,
        message: 'Authentication successful',
        data: { accessToken: 'a', refreshToken: 'r' },
      });
    });
  });

  describe('oauthLogin', () => {
    it('rejects unsupported providers, including local', async () => {
      for (const provider of ['unknown', 'local']) {
        await expect(
          controller.oauthLogin(provider, req(), makeRes()),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(authenticate).not.toHaveBeenCalled();
    });

    it('resolves once passport has sent the redirect', async () => {
      const res = makeRes();
      authenticate.mockImplementation(() => () => res.emit('finish'));

      await controller.oauthLogin('google', req(), res);

      expect(authenticate).toHaveBeenCalledWith('google', {
        session: false,
      });
    });

    it.each(['google', 'facebook', 'line'])(
      'accepts the %s provider',
      async (provider) => {
        const res = makeRes();
        authenticate.mockImplementation(() => () => res.emit('finish'));

        await controller.oauthLogin(provider, req(), res);

        expect(authenticate).toHaveBeenCalledWith(provider, {
          session: false,
        });
      },
    );

    it('rejects when passport calls next with an error', async () => {
      authenticate.mockImplementation(
        () => (_req: unknown, _res: unknown, next: (e?: unknown) => void) =>
          next(new Error('redis down')),
      );

      await expect(
        controller.oauthLogin('google', req(), makeRes()),
      ).rejects.toThrow('redis down');
    });
  });

  describe('oauthCallback', () => {
    it('rejects unsupported providers, including local', async () => {
      for (const provider of ['github', 'local']) {
        await expect(
          controller.oauthCallback(provider, req(), makeRes()),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });

    it('authenticates via passport and responds with tokens', async () => {
      const user = { userId: 'u1' };
      authService.login.mockResolvedValue({
        accessToken: 'a',
        refreshToken: 'r',
      });
      authenticate.mockImplementation(
        (_s, _o, cb: (e: unknown, u?: unknown) => unknown) => () =>
          cb(null, user),
      );

      const res = await controller.oauthCallback('google', req(), makeRes());

      expect(authenticate).toHaveBeenCalledWith(
        'google',
        { session: false },
        expect.any(Function),
      );
      expect(authService.login).toHaveBeenCalledWith(user);
      expect(res).toEqual({
        code: 200,
        message: 'Authentication successful',
        data: { accessToken: 'a', refreshToken: 'r' },
      });
    });

    it('rejects with the passport failure message when no user', async () => {
      authenticate.mockImplementation(
        (_s, _o, cb: (e: unknown, u?: unknown, i?: unknown) => unknown) => () =>
          cb(null, false, { message: 'Invalid OAuth state' }),
      );

      const promise = controller.oauthCallback('google', req(), makeRes());

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(promise).rejects.toThrow('Invalid OAuth state');
      expect(authService.login).not.toHaveBeenCalled();
    });

    it('propagates passport errors', async () => {
      const err = new Error('Failed to obtain access token');
      authenticate.mockImplementation((_s, _o, cb) => () => cb(err));

      await expect(
        controller.oauthCallback('google', req(), makeRes()),
      ).rejects.toBe(err);
    });

    it('wraps non-Error passport failures into Error', async () => {
      authenticate.mockImplementation(
        (_s, _o, cb) => () => cb({ reason: 'x' }),
      );

      await expect(
        controller.oauthCallback('google', req(), makeRes()),
      ).rejects.toThrow('{"reason":"x"}');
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
