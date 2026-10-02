import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infra/redis/redis.service';
import type { Request } from 'express';
import { JWTConfig } from '../../configs';

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  private extractBearerTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];

    if (type?.toLowerCase() !== 'bearer' && !token) {
      return undefined;
    }

    return token;
  }

  private async extractPayloadFromJWT(
    token: string,
    secret: string,
  ): Promise<Record<string, unknown>> {
    return await this.jwtService.verifyAsync<Record<string, unknown>>(token, {
      secret,
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractBearerTokenFromHeader(request);
    const url = context.switchToHttp().getRequest<Request>().url;

    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const jwtConfig = this.configService.get('jwt') as JWTConfig;
      let payload: Record<string, unknown> & { subId?: string };
      let redisKey: string;

      // Check if the request is for the refresh token endpoint
      if (/\/refresh$/g.test(url)) {
        // Validate the JWT refresh token
        payload = await this.extractPayloadFromJWT(
          token,
          jwtConfig.refreshSecret,
        );

        redisKey = 'refresh_token';
      } else {
        // Validate the JWT access token
        payload = await this.extractPayloadFromJWT(
          token,
          jwtConfig.accessSecret,
        );

        redisKey = 'access_token';
      }

      if (!payload) {
        throw new Error('Unauthorized token');
      }

      const { subId } = payload;
      const tokenInRedis = await this.redisService.get(`${redisKey}:${subId}`);

      if (!subId || !tokenInRedis || token !== tokenInRedis) {
        throw new UnauthorizedException('Invalid token session');
      }

      request.user = payload;

      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unauthorized';
      throw new UnauthorizedException(message);
    }
  }
}
