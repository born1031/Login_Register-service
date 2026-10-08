import type { Request } from 'express';
import { OAUTH_STATE_COOKIE_KEY, OAuthStateStore } from './oauth-state.store';
import { RedisService } from '../infra/redis/redis.service';

describe('OAuthStateStore', () => {
  let store: OAuthStateStore;
  let redisService: Record<'set' | 'get' | 'delete', jest.Mock>;
  let res: { cookie: jest.Mock; clearCookie: jest.Mock };

  const req = (cookies: Record<string, string> = {}) =>
    ({ cookies, res }) as unknown as Request;

  const verify = (r: Request, state?: string) =>
    new Promise<[Error | null, unknown, unknown]>((resolve) =>
      store.verify(r, state, (err, ok, info) => resolve([err, ok, info])),
    );

  beforeEach(() => {
    redisService = {
      set: jest.fn().mockResolvedValue('OK'),
      get: jest.fn(),
      delete: jest.fn().mockResolvedValue(1),
    };
    res = { cookie: jest.fn(), clearCookie: jest.fn() };
    store = new OAuthStateStore(redisService as unknown as RedisService);
  });

  it('keeps the arity passport uses to pick the PKCE signatures', () => {
    expect(store.store.length).toBe(5);
    expect(store.verify.length).toBe(3);
  });

  describe('store', () => {
    it('saves the verifier in redis and binds the state with a cookie', async () => {
      const state = await new Promise<string | undefined>((resolve, reject) =>
        store.store(req(), 'verifier', undefined, {}, (err, s) =>
          err ? reject(err) : resolve(s),
        ),
      );

      expect(state).toMatch(/^[0-9a-f]{64}$/);
      expect(redisService.set).toHaveBeenCalledWith(
        `oauth_state:${state}`,
        'verifier',
        300,
      );
      expect(res.cookie).toHaveBeenCalledWith(
        OAUTH_STATE_COOKIE_KEY,
        state,
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'lax',
          maxAge: 300_000,
        }),
      );
    });

    it('passes redis errors to passport', async () => {
      redisService.set.mockRejectedValue(new Error('redis down'));

      const err = await new Promise<Error | null>((resolve) =>
        store.store(req(), 'v', undefined, {}, (e) => resolve(e)),
      );

      expect(err?.message).toBe('redis down');
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  describe('verify', () => {
    it('returns the verifier and consumes the state', async () => {
      redisService.get.mockResolvedValue('verifier');

      const [err, ok, info] = await verify(
        req({ [OAUTH_STATE_COOKIE_KEY]: 's' }),
        's',
      );

      expect(err).toBeNull();
      expect(ok).toBe('verifier');
      expect(info).toBe('s');
      expect(redisService.delete).toHaveBeenCalledWith('oauth_state:s');
      expect(res.clearCookie).toHaveBeenCalledWith(
        OAUTH_STATE_COOKIE_KEY,
        expect.anything(),
      );
    });

    it.each([
      ['missing state', {}, undefined],
      ['missing cookie', {}, 's'],
      ['mismatching cookie', { [OAUTH_STATE_COOKIE_KEY]: 'other' }, 's'],
    ])('fails on %s without touching redis', async (_, cookies, state) => {
      const [err, ok, info] = await verify(req(cookies), state);

      expect(err).toBeNull();
      expect(ok).toBe(false);
      expect(info).toEqual({ message: 'Invalid OAuth state' });
      expect(redisService.get).not.toHaveBeenCalled();
    });

    it('fails when the state is unknown or expired', async () => {
      redisService.get.mockResolvedValue(null);

      const [, ok, info] = await verify(
        req({ [OAUTH_STATE_COOKIE_KEY]: 's' }),
        's',
      );

      expect(ok).toBe(false);
      expect(info).toEqual({ message: 'Invalid or expired OAuth state' });
      expect(redisService.delete).not.toHaveBeenCalled();
    });
  });
});
