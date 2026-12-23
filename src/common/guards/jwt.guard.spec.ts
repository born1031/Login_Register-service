import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtGuard } from './jwt.guard';
import { RedisService } from '../../infra/redis/redis.service';

describe('JwtGuard', () => {
  let guard: JwtGuard;
  let jwtService: { verifyAsync: jest.Mock };
  let redisService: { get: jest.Mock };

  const jwtConfig = { accessSecret: 'acc', refreshSecret: 'ref' };

  const ctx = (headers: Record<string, string>, url = '/user') => {
    const request: Record<string, unknown> = { headers, url };
    return {
      request,
      context: {
        switchToHttp: () => ({ getRequest: () => request }),
      } as unknown as ExecutionContext,
    };
  };

  beforeEach(() => {
    jwtService = { verifyAsync: jest.fn() };
    redisService = { get: jest.fn() };
    guard = new JwtGuard(
      jwtService as unknown as JwtService,
      { get: () => jwtConfig } as unknown as ConfigService,
      redisService as unknown as RedisService,
    );
  });

  it.each([
    ['no authorization header', {}],
    ['empty bearer', { authorization: 'Bearer' }],
  ])('rejects when there is %s', async (_, headers) => {
    const { context } = ctx(headers);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('accepts a valid access token that matches the one stored in redis', async () => {
    const payload = { subId: 'sub', userId: 'u1' };
    jwtService.verifyAsync.mockResolvedValue(payload);
    redisService.get.mockResolvedValue('tok');
    const { context, request } = ctx({ authorization: 'Bearer tok' });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('tok', {
      secret: 'acc',
    });
    expect(redisService.get).toHaveBeenCalledWith('access_token:sub');
    expect(request.user).toBe(payload);
  });

  it('uses the refresh secret and refresh key on /refresh endpoints', async () => {
    jwtService.verifyAsync.mockResolvedValue({ subId: 'sub' });
    redisService.get.mockResolvedValue('tok');
    const { context } = ctx(
      { authorization: 'Bearer tok' },
      '/auth/token/refresh',
    );

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).toHaveBeenCalledWith('tok', {
      secret: 'ref',
    });
    expect(redisService.get).toHaveBeenCalledWith('refresh_token:sub');
  });

  it('rejects a token revoked from redis (logout)', async () => {
    jwtService.verifyAsync.mockResolvedValue({ subId: 'sub' });
    redisService.get.mockResolvedValue(null);
    const { context } = ctx({ authorization: 'Bearer tok' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      'Invalid token session',
    );
  });

  it('rejects a token that differs from the stored one', async () => {
    jwtService.verifyAsync.mockResolvedValue({ subId: 'sub' });
    redisService.get.mockResolvedValue('other');
    const { context } = ctx({ authorization: 'Bearer tok' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      'Invalid token session',
    );
  });

  it('rejects a payload without subId', async () => {
    jwtService.verifyAsync.mockResolvedValue({ userId: 'u1' });
    redisService.get.mockResolvedValue('tok');
    const { context } = ctx({ authorization: 'Bearer tok' });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('turns JWT verification failures into UnauthorizedException', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const { context } = ctx({ authorization: 'Bearer tok' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('jwt expired'),
    );
  });
});
