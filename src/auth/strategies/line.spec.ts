import { ConfigService } from '@nestjs/config';
import type {
  Profile,
  SessionStoreContext,
  SessionVerifyCallback,
} from 'passport-openidconnect';
import type { Request } from 'express';
import passport from 'passport';
import { UserService } from '../../user/user.service';
import { OAuthStateStore } from '../oauth-state.store';
import { LineStrategy } from './line';

type OidcStateStore = {
  store: (
    req: Request,
    ctx: SessionStoreContext,
    appState: unknown,
    meta: unknown,
    callback: (err: Error | null, handle?: string) => void,
  ) => void;
  verify: (
    req: Request,
    handle: string,
    callback: SessionVerifyCallback,
  ) => void;
};

describe('LineStrategy', () => {
  let strategy: LineStrategy;
  let userService: { find: jest.Mock; create: jest.Mock };
  let oauthStateStore: { store: jest.Mock; verify: jest.Mock };

  const claims = { iss: 'https://access.line.me', sub: 'l-123' };
  const idToken = [
    'header',
    Buffer.from(JSON.stringify(claims)).toString('base64url'),
    'sig',
  ].join('.');

  const profile = (extra: Partial<Profile> = {}) =>
    ({
      id: 'l-123',
      displayName: 'Jane Doe',
      emails: [{ value: 'jane@x.dev' }],
      ...extra,
    }) as Profile;

  const oidcStore = () =>
    (strategy as unknown as { _stateStore: OidcStateStore })._stateStore;

  beforeEach(() => {
    userService = { find: jest.fn().mockResolvedValue([]), create: jest.fn() };
    oauthStateStore = { store: jest.fn(), verify: jest.fn() };
    const configService = {
      getOrThrow: jest.fn(() => ({
        channelId: 'l-id',
        channelSecret: 'l-secret',
        callbackUrl: '/api/auth/line/callback',
        scope: ['openid', 'profile', 'email'],
      })),
    };

    strategy = new LineStrategy(
      configService as unknown as ConfigService,
      userService as unknown as UserService,
      oauthStateStore as unknown as OAuthStateStore,
    );
  });

  it('registers with passport under the "line" name', () => {
    const registered = (
      passport as unknown as { _strategy: (name: string) => unknown }
    )._strategy('line');

    expect(registered).toBe(strategy);
  });

  it('exposes a verify callback with the id token arity', () => {
    // (issuer, profile, context, idToken, verified)
    expect(
      (strategy as unknown as { _verify: () => void })._verify,
    ).toHaveLength(5);
  });

  describe('validate', () => {
    it('returns the existing user linked to the LINE account', async () => {
      const user = { userId: 'u1' };
      userService.find.mockResolvedValue([user]);

      await expect(
        strategy.validate(claims.iss, profile(), {}, idToken),
      ).resolves.toBe(user);
      expect(userService.find).toHaveBeenCalledWith(
        { thirdPartyRawData: { name: 'line', providerUserId: 'l-123' } },
        1,
        0,
      );
      expect(userService.create).not.toHaveBeenCalled();
    });

    it('creates a new user with the decoded id token claims', async () => {
      const user = { userId: 'u2' };
      userService.create.mockResolvedValue(user);

      await expect(
        strategy.validate(claims.iss, profile(), {}, idToken),
      ).resolves.toBe(user);
      expect(userService.create).toHaveBeenCalledWith({
        email: 'jane@x.dev',
        name: 'Jane Doe',
        isEmailVerified: true,
        thirdPartyRawData: [
          {
            name: 'line',
            providerUserId: 'l-123',
            profile: claims,
            linkedAt: expect.any(Date) as Date,
          },
        ],
      });
    });

    it.each([undefined, []])(
      'rejects profiles without an email (emails = %p)',
      async (emails) => {
        await expect(
          strategy.validate(claims.iss, profile({ emails }), {}, idToken),
        ).rejects.toThrow('LINE profile does not contain an email address.');
        expect(userService.find).not.toHaveBeenCalled();
      },
    );

    it('rejects a malformed id token', async () => {
      await expect(
        strategy.validate(claims.iss, profile(), {}, 'not-a-jwt'),
      ).rejects.toThrow(SyntaxError);
      expect(userService.find).not.toHaveBeenCalled();
    });
  });

  describe('state store adapter', () => {
    const req = {} as Request;

    it('stores the serialized context in the OAuth state store', () => {
      const ctx = { nonce: 'n', maxAge: 60 } as SessionStoreContext;
      const callback = jest.fn();

      oidcStore().store(req, ctx, { a: 1 }, { m: 1 }, callback);

      expect(oauthStateStore.store).toHaveBeenCalledWith(
        req,
        JSON.stringify(ctx),
        { a: 1 },
        { m: 1 },
        callback,
      );
    });

    it('restores the context on verify', () => {
      const ctx = { nonce: 'n' };
      oauthStateStore.verify.mockImplementation(
        (_r, _h, cb: (e: null, v: string) => void) =>
          cb(null, JSON.stringify(ctx)),
      );
      const callback = jest.fn();

      oidcStore().verify(req, 'state', callback);

      expect(oauthStateStore.verify).toHaveBeenCalledWith(
        req,
        'state',
        expect.any(Function),
      );
      expect(callback).toHaveBeenCalledWith(null, ctx);
    });

    it('fails verification when the state is invalid', () => {
      const info = { message: 'Invalid OAuth state' };
      oauthStateStore.verify.mockImplementation(
        (_r, _h, cb: (e: null, v: false, i: object) => void) =>
          cb(null, false, info),
      );
      const callback = jest.fn();

      oidcStore().verify(req, 'state', callback);

      expect(callback).toHaveBeenCalledWith(null, false, info);
    });

    it('propagates state store errors', () => {
      const err = new Error('redis down');
      oauthStateStore.verify.mockImplementation(
        (_r, _h, cb: (e: Error) => void) => cb(err),
      );
      const callback = jest.fn();

      oidcStore().verify(req, 'state', callback);

      expect(callback).toHaveBeenCalledWith(err, false, undefined);
    });

    it('passes context parse errors to the callback', () => {
      oauthStateStore.verify.mockImplementation(
        (_r, _h, cb: (e: null, v: string) => void) => cb(null, '{bad json'),
      );
      const callback = jest.fn();

      oidcStore().verify(req, 'state', callback);

      expect(callback).toHaveBeenCalledWith(expect.any(SyntaxError));
    });
  });
});
