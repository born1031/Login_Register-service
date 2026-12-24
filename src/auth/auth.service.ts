import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../user/user.service';
import crypto from 'crypto';
import { RedisService } from '../infra/redis/redis.service';
import { User } from '../user/entities';
import { UserValidatorDto } from './dto/validator.dto';
import { SignUpDto } from './dto/signup.dto';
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

  async validateUser(userInfo: UserValidatorDto): Promise<User | null> {
    const { password, ...rest } = userInfo;

    if (!password) {
      return await this.userService
        .find(userInfo, 1, 0)
        .then((users) => users[0] ?? null);
    }

    // The hash is only in this lookup; find() responses never include it.
    const user = await this.userService.findOneWithPassword(rest);

    if (!user || !user.password) {
      return null;
    }

    const { password: hash, ...safeUser } = user;
    const isPasswordValid = await this.cryptoService.verifyPassword(
      hash,
      password,
    );

    // Return the user without the hash so it does not travel further (req.user).
    return isPasswordValid ? safeUser : null;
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

  async verifyEmail(token: string): Promise<boolean> {
    const decodedString = Buffer.from(token, 'base64url').toString('utf8');
    const userId = decodedString.split(':')[0];
    if (token === (await this.redisService.get(`email-verify:${userId}`))) {
      // Only consume the token once the user is actually marked verified.
      await this.userService.update(userId, { isEmailVerified: true });
      await this.redisService.delete(`email-verify:${userId}`);

      return true;
    }

    return false;
  }
}
