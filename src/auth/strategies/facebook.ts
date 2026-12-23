import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-facebook';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StateStore } from 'passport-oauth2';
import { UserService } from '../../user/user.service';
import { OAuthStateStore } from '../oauth-state.store';
import { isProduction } from '../../common/utils';

@Injectable()
export class FacebookStrategy extends PassportStrategy(Strategy, 'facebook') {
  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
    oauthStateStore: OAuthStateStore,
  ) {
    super({
      clientID: configService.getOrThrow<string>('facebook.id'),
      clientSecret: configService.getOrThrow<string>('facebook.secret'),
      callbackURL: '/api/auth/facebook/callback',
      scope: configService.getOrThrow<string[]>('facebook.scope'),
      pkce: true,
      state: true,
      store: oauthStateStore as unknown as StateStore,
    });
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: (err: any, user?: any) => void,
  ): Promise<void> {
    try {
      const providerUserId = profile.id;
      let email = profile.emails?.[0]?.value;
      // The non-production placeholder below is not a real, verified address.
      const isEmailVerified = !!email;

      if (!email) {
        if (isProduction(this.configService)) {
          done(new Error('Email not found in Facebook profile'));
          return;
        }

        console.warn(`Facebook not provide email for test environment`);

        email = `test-${providerUserId}@mail.com`;
      }

      const [existingUser] = await this.userService.find(
        { thirdPartyRawData: { name: 'facebook', providerUserId } },
        1,
        0,
      );

      if (existingUser) {
        done(null, existingUser);
        return;
      }

      // If the user does not exist, create a new user
      const newUser = await this.userService.create({
        email,
        name: profile.displayName,
        isEmailVerified,
        thirdPartyRawData: [
          {
            name: 'facebook',
            providerUserId,
            profile: profile._json as Record<string, unknown>,
            linkedAt: new Date(),
          },
        ],
      });

      done(null, newUser);
    } catch (err) {
      done(err);
    }
  }
}
