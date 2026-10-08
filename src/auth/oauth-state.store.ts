import { Injectable } from '@nestjs/common';
import crypto from 'crypto';
import type { CookieOptions, Request } from 'express';
import { RedisService } from '../infra/redis/redis.service';

export const OAUTH_STATE_COOKIE_KEY = 'oauth_state';
const OAUTH_STATE_TTL_SECONDS = 5 * 60;

type StoreCallback = (err: Error | null, state?: string) => void;
type VerifyCallback = (
  err: Error | null,
  ok?: string | false,
  info?: string | { message: string },
) => void;

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
});

const toError = (err: unknown): Error =>
  err instanceof Error ? err : new Error(JSON.stringify(err));

/**
 * State store for passport-oauth2 with PKCE enabled (`pkce: true`).
 *
 * - The PKCE code verifier is kept server-side in Redis, keyed by state.
 * - The state is bound to the browser by a short-lived httpOnly cookie,
 *   so a callback started from another browser is rejected.
 *
 * Notice: passport picks the call signature by function arity,
 * so `store` must keep 5 params and `verify` must keep 3.
 */
@Injectable()
export class OAuthStateStore {
  constructor(private readonly redisService: RedisService) {}

  store(
    req: Request,
    verifier: string,
    _state: unknown,
    _meta: unknown,
    callback: StoreCallback,
  ): void {
    const state = crypto.randomBytes(32).toString('hex');

    this.redisService
      .set(this.key(state), verifier, OAUTH_STATE_TTL_SECONDS)
      .then(() => {
        req.res?.cookie(OAUTH_STATE_COOKIE_KEY, state, {
          ...cookieOptions(),
          maxAge: OAUTH_STATE_TTL_SECONDS * 1000,
        });
        callback(null, state);
      })
      .catch((err) => callback(toError(err)));
  }

  verify(
    req: Request,
    providedState: string | undefined,
    callback: VerifyCallback,
  ): void {
    const cookies = req.cookies as Record<string, string | undefined>;
    const stateFromCookie = cookies?.[OAUTH_STATE_COOKIE_KEY];

    req.res?.clearCookie(OAUTH_STATE_COOKIE_KEY, cookieOptions());

    if (!providedState || providedState !== stateFromCookie) {
      callback(null, false, { message: 'Invalid OAuth state' });
      return;
    }

    this.consume(providedState)
      .then((verifier) => {
        if (!verifier) {
          callback(null, false, { message: 'Invalid or expired OAuth state' });
          return;
        }

        callback(null, verifier, providedState);
      })
      .catch((err) => callback(toError(err)));
  }

  private async consume(state: string): Promise<string | null> {
    const key = this.key(state);
    const verifier = await this.redisService.get(key);

    if (verifier) {
      await this.redisService.delete(key);
    }

    return verifier;
  }

  private key(state: string): string {
    return `oauth_state:${state}`;
  }
}
