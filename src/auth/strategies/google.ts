import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy, VerifyCallback } from 'passport-google-oauth20';
import type { StateStore } from 'passport-oauth2';
import { ConfigService } from '@nestjs/config';
import { GoogleConfig } from '../../configs';
import { UserService } from '../../user/user.service';
import { OAuthStateStore } from '../oauth-state.store';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  private readonly config: GoogleConfig;

  constructor(
    private readonly configService: ConfigService,
    private readonly userService: UserService,
    oauthStateStore: OAuthStateStore,
  ) {
    super({
      clientID: configService.getOrThrow<string>('google.clientId'),
      clientSecret: configService.getOrThrow<string>('google.clientSecret'),
      // Must match an "Authorized redirect URI" in Google Cloud Console.
      callbackURL: '/api/auth/google/callback',
      scope: ['profile', 'email'],
      pkce: true,
      state: true,
      // @types/passport-oauth2 does not type the PKCE store signature.
      store: oauthStateStore as unknown as StateStore,
    });

    this.config = this.configService.getOrThrow<GoogleConfig>('google');
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): Promise<void> {
    const email = profile.emails?.[0]?.value;

    if (!email) {
      done(new Error('Google profile does not contain an email address.'));
      return;
    }

    const [existingUser] = await this.userService.find(
      {
        thirdPartyRawData: { name: 'google', providerUserId: profile.id },
      },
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
      isEmailVerified: true,
      thirdPartyRawData: [
        {
          name: 'google',
          providerUserId: profile.id,
          profile: profile._json,
          linkedAt: new Date(),
        },
      ],
    });

    done(null, newUser);
  }
}
