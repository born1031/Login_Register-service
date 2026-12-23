import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-openidconnect';
import type {
  Profile,
  SessionStoreContext,
  SessionVerifyCallback,
} from 'passport-openidconnect';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import { LineConfig } from '../../configs';
import { UserService } from '../../user/user.service';
import { User } from '../../user/entities';
import { OAuthStateStore } from '../oauth-state.store';

const LINE_ISSUER = 'https://access.line.me';

/**
 * Adapt OAuthStateStore to the passport-openidconnect store interface.
 *
 * passport-openidconnect has no PKCE, it stores a context (nonce, maxAge)
 * instead of a code verifier, so the context is serialized into the same slot.
 */
const toOidcStateStore = (oauthStateStore: OAuthStateStore) => ({
  store(
    req: Request,
    ctx: SessionStoreContext,
    appState: unknown,
    meta: unknown,
    callback: (err: Error | null, handle?: string) => void,
  ): void {
    oauthStateStore.store(req, JSON.stringify(ctx), appState, meta, callback);
  },

  verify(req: Request, handle: string, callback: SessionVerifyCallback): void {
    oauthStateStore.verify(req, handle, (err, serializedCtx, info) => {
      if (err || !serializedCtx) {
        callback(err, false, info);
        return;
      }

      try {
        callback(null, JSON.parse(serializedCtx) as SessionStoreContext);
      } catch (parseErr) {
        callback(parseErr as Error);
      }
    });
  },
});

const decodeIdToken = (idToken: string): Record<string, unknown> =>
  JSON.parse(
    Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString(),
  ) as Record<string, unknown>;

@Injectable()
export class LineStrategy extends PassportStrategy(Strategy, 'line', true) {
  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
    oauthStateStore: OAuthStateStore,
  ) {
    const config = configService.getOrThrow<LineConfig>('line');

    super({
      issuer: LINE_ISSUER,
      authorizationURL: 'https://access.line.me/oauth2/v2.1/authorize',
      tokenURL: 'https://api.line.me/oauth2/v2.1/token',
      userInfoURL: 'https://api.line.me/oauth2/v2.1/userinfo',
      clientID: config.channelId,
      clientSecret: config.channelSecret,
      callbackURL: config.callbackUrl,
      scope: config.scope,
      // Any truthy value makes passport-openidconnect generate a random nonce.
      nonce: 'true',
      store: toOidcStateStore(oauthStateStore),
    });
  }

  /**
   * Notice: passport-openidconnect picks the verify signature by arity,
   * keep these 4 params so the raw id token claims are available.
   */
  async validate(
    _issuer: string,
    profile: Profile,
    _context: object,
    idToken: string,
  ): Promise<User> {
    const claims = decodeIdToken(idToken);
    const email = profile.emails?.[0]?.value;

    if (!email) {
      throw new Error('LINE profile does not contain an email address.');
    }

    const [existingUser] = await this.userService.find(
      {
        thirdPartyRawData: { name: 'line', providerUserId: profile.id },
      },
      1,
      0,
    );

    if (existingUser) {
      return existingUser;
    }

    // If the user does not exist, create a new user
    return await this.userService.create({
      email,
      name: profile.displayName,
      isEmailVerified: true,
      thirdPartyRawData: [
        {
          name: 'line',
          providerUserId: profile.id,
          profile: claims,
          linkedAt: new Date(),
        },
      ],
    });
  }
}
