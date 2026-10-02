import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../user/user.service';
import crypto from 'crypto';
import { RedisService } from '../infra/redis/redis.service';
import { User } from '../user/entities';
import { UserValidatorDto } from './dto/validator.dto';
import { SignUpDto } from './dto/signup.dto';
import { CookieOptions, Response } from 'express';
import {
  OAUTH_COOKIE_STATE_KEY,
  OAUTH_COOKIE_CODE_VERIFIER_KEY,
} from './auth.controller';
import { CryptoService } from '../common/crypto/crypto.service';
import { JwtService } from '@nestjs/jwt';
import { ResponseJWT } from '../common/interfaces';
import ms from 'ms';
import { JWTConfig } from '../configs';

@Injectable()
export class AuthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly cryptoService: CryptoService,
    private readonly userService: UserService,
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
  ) {}

  async generateTokens(
    payload: Record<string, unknown>,
  ): Promise<[string, string]> {
    const jwtConfig = this.configService.get('jwt') as JWTConfig;
    const { accessSecret, accessExpiresIn, refreshSecret, refreshExpiresIn } =
      jwtConfig;
    const accessExpiresInSecond = ms(accessExpiresIn as ms.StringValue) / 1000;
    const refreshExpiresInSecond =
      ms(refreshExpiresIn as ms.StringValue) / 1000;

    const subId = crypto
      .createHash('sha256')
      .update(new Date().toISOString())
      .digest('hex');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { subId, ...payload },
        {
          secret: accessSecret,
          expiresIn: Math.floor(accessExpiresInSecond),
        },
      ),
      this.jwtService.signAsync(
        {
          subId,
          ...payload,
        },
        {
          secret: refreshSecret,
          expiresIn: Math.floor(refreshExpiresInSecond),
        },
      ),
    ]);

    // Store the tokens in Redis for session management and revocation.
    await this.redisService.set(
      `access_token:${subId}`,
      accessToken,
      accessExpiresInSecond,
    );
    await this.redisService.set(
      `refresh_token:${subId}`,
      refreshToken,
      refreshExpiresInSecond,
    );

    return [accessToken, refreshToken];
  }

  async generateState(): Promise<string> {
    const state = crypto.randomBytes(32).toString('hex');

    await this.redisService.set(`oauth_state:${state}`, 'valid', 300);

    return state;
  }

  async validateState(state: string): Promise<boolean> {
    const exists = await this.redisService.exists(`oauth_state:${state}`);

    if (exists) {
      await this.redisService.delete(`oauth_state:${state}`);
      return true;
    }

    return false;
  }

  clearOAuthCookies(res: Response): void {
    const cookieOptions: CookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    };

    res.clearCookie(OAUTH_COOKIE_STATE_KEY, cookieOptions);
    res.clearCookie(OAUTH_COOKIE_CODE_VERIFIER_KEY, cookieOptions);
  }

  generatePKCEChallenge(): { codeVerifier: string; codeChallenge: string } {
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    return { codeVerifier, codeChallenge };
  }

  validatePKCEChallenge(codeVerifier: string, codeChallenge: string): boolean {
    const expectedChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    return expectedChallenge === codeChallenge;
  }

  async validateUser(userInfo: UserValidatorDto): Promise<User | null> {
    const { password, ...rest } = userInfo;

    if (!password) {
      return await this.userService
        .find(userInfo, 1, 0)
        .then((users) => users[0] ?? null);
    }

    const user = await this.userService
      .find(rest, 1, 0)
      .then((users) => users[0] ?? null);
    const isPasswordValid = await this.cryptoService.verifyPassword(
      user?.password ?? '',
      password,
    );

    if (isPasswordValid) {
      return user;
    }

    return null;
  }

  async signUp(userInfo: SignUpDto): Promise<User> {
    const { password, ...rest } = userInfo;
    const hashedPassword = await this.cryptoService.hashPassword(password);

    return await this.userService.create({ ...rest, password: hashedPassword });
  }

  async login(user: User): Promise<ResponseJWT> {
    const { userId, name, avatar } = user;
    const payload = { userId, name, avatar };
    const [accessToken, refreshToken] = await this.generateTokens(payload);

    return { accessToken, refreshToken };
  }

  async logout(subId: string): Promise<void> {
    await Promise.all([
      this.redisService.delete(`access_token:${subId}`),
      this.redisService.delete(`refresh_token:${subId}`),
    ]);
  }
}
