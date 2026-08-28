import { Injectable } from '@nestjs/common';
import { UserService } from '../user/user.service';
import crypto from 'crypto';
import { RedisService } from '../redis/redis.service';
import { User } from '../user/entities';
import { UserValidatorDto } from './dto/validator.dto';
import { SignUpDto } from './dto/signup.dto';
import { CookieOptions, Response } from 'express';
import {
  OAUTH_COOKIE_STATE_KEY,
  OAUTH_COOKIE_CODE_VERIFIER_KEY,
} from './auth.controller';
import { CryptoService } from '../crypto/crypto.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly cryptoService: CryptoService,
    private readonly userService: UserService,
    private readonly redisService: RedisService,
  ) {}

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

  generatePkceChallenge(): { codeVerifier: string; codeChallenge: string } {
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    return { codeVerifier, codeChallenge };
  }

  validatePkceChallenge(codeVerifier: string, codeChallenge: string): boolean {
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
}
