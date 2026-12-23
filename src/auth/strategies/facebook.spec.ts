import { ConfigService } from '@nestjs/config';
import type { Profile } from 'passport-facebook';
import { UserService } from '../../user/user.service';
import { OAuthStateStore } from '../oauth-state.store';
import { FacebookStrategy } from './facebook';

describe('FacebookStrategy', () => {
  let strategy: FacebookStrategy;
  let userService: { find: jest.Mock; create: jest.Mock };
  let env: string;
  let done: jest.Mock;

  const config: Record<string, unknown> = {
    'facebook.id': 'fb-id',
    'facebook.secret': 'fb-secret',
    'facebook.scope': ['public_profile', 'email'],
  };

  const profile = (extra: Partial<Profile> = {}) =>
    ({
      id: 'fb-123',
      displayName: 'Jane Doe',
      emails: [{ value: 'jane@x.dev' }],
      _json: { id: 'fb-123' },
      ...extra,
    }) as Profile;

  beforeEach(() => {
    env = 'development';
    done = jest.fn();
    userService = { find: jest.fn().mockResolvedValue([]), create: jest.fn() };
    const configService = {
      getOrThrow: jest.fn((key: string) => config[key]),
      get: jest.fn(() => env),
    };

    strategy = new FacebookStrategy(
      configService as unknown as ConfigService,
      userService as unknown as UserService,
      {} as OAuthStateStore,
    );
  });

  it('registers under the "facebook" name', () => {
    expect(strategy.name).toBe('facebook');
  });

  it('returns the existing user linked to the Facebook account', async () => {
    const user = { userId: 'u1' };
    userService.find.mockResolvedValue([user]);

    await strategy.validate('at', 'rt', profile(), done);

    expect(userService.find).toHaveBeenCalledWith(
      { thirdPartyRawData: { name: 'facebook', providerUserId: 'fb-123' } },
      1,
      0,
    );
    expect(userService.create).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledWith(null, user);
  });

  it('creates a new user when none is linked', async () => {
    const user = { userId: 'u2' };
    userService.create.mockResolvedValue(user);

    await strategy.validate('at', 'rt', profile(), done);

    expect(userService.create).toHaveBeenCalledWith({
      email: 'jane@x.dev',
      name: 'Jane Doe',
      isEmailVerified: true,
      thirdPartyRawData: [
        {
          name: 'facebook',
          providerUserId: 'fb-123',
          profile: { id: 'fb-123' },
          linkedAt: expect.any(Date) as Date,
        },
      ],
    });
    expect(done).toHaveBeenCalledWith(null, user);
  });

  it('falls back to a placeholder email outside production', async () => {
    userService.create.mockResolvedValue({ userId: 'u3' });

    await strategy.validate('at', 'rt', profile({ emails: undefined }), done);

    expect(userService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'test-fb-123@mail.com',
        isEmailVerified: false,
      }),
    );
  });

  it('rejects profiles without an email in production', async () => {
    env = 'production';

    await strategy.validate('at', 'rt', profile({ emails: [] }), done);

    expect(done).toHaveBeenCalledWith(
      new Error('Email not found in Facebook profile'),
    );
    expect(userService.find).not.toHaveBeenCalled();
    expect(userService.create).not.toHaveBeenCalled();
  });

  it('passes user service errors to done', async () => {
    const err = new Error('db down');
    userService.find.mockRejectedValue(err);

    await strategy.validate('at', 'rt', profile(), done);

    expect(done).toHaveBeenCalledWith(err);
  });
});
