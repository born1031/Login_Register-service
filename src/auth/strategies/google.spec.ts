import { ConfigService } from '@nestjs/config';
import type { Profile } from 'passport-google-oauth20';
import { UserService } from '../../user/user.service';
import { OAuthStateStore } from '../oauth-state.store';
import { GoogleStrategy } from './google';

describe('GoogleStrategy', () => {
  let strategy: GoogleStrategy;
  let userService: { find: jest.Mock; create: jest.Mock };
  let configService: { getOrThrow: jest.Mock };
  let done: jest.Mock;

  const config: Record<string, unknown> = {
    'google.clientId': 'g-id',
    'google.clientSecret': 'g-secret',
    google: { clientId: 'g-id', clientSecret: 'g-secret' },
  };

  const profile = (extra: Partial<Profile> = {}) =>
    ({
      id: 'g-123',
      emails: [{ value: 'jane@x.dev', verified: true }],
      _json: { sub: 'g-123' },
      ...extra,
    }) as Profile;

  beforeEach(() => {
    done = jest.fn();
    userService = { find: jest.fn().mockResolvedValue([]), create: jest.fn() };
    configService = {
      getOrThrow: jest.fn((key: string) => {
        if (!(key in config)) throw new Error(`Missing ${key}`);
        return config[key];
      }),
    };

    strategy = new GoogleStrategy(
      configService as unknown as ConfigService,
      userService as unknown as UserService,
      {} as OAuthStateStore,
    );
  });

  it('registers under the "google" name and reads its config', () => {
    expect(strategy.name).toBe('google');
    expect(configService.getOrThrow).toHaveBeenCalledWith('google');
  });

  it('returns the existing user linked to the Google account', async () => {
    const user = { userId: 'u1' };
    userService.find.mockResolvedValue([user]);

    await strategy.validate('at', 'rt', profile(), done);

    expect(userService.find).toHaveBeenCalledWith(
      { thirdPartyRawData: { name: 'google', providerUserId: 'g-123' } },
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
      isEmailVerified: true,
      thirdPartyRawData: [
        {
          name: 'google',
          providerUserId: 'g-123',
          profile: { sub: 'g-123' },
          linkedAt: expect.any(Date) as Date,
        },
      ],
    });
    expect(done).toHaveBeenCalledWith(null, user);
  });

  it.each([undefined, []])(
    'rejects profiles without an email (emails = %p)',
    async (emails) => {
      await strategy.validate('at', 'rt', profile({ emails }), done);

      expect(done).toHaveBeenCalledWith(
        new Error('Google profile does not contain an email address.'),
      );
      expect(userService.find).not.toHaveBeenCalled();
      expect(userService.create).not.toHaveBeenCalled();
    },
  );

  it('propagates user service errors', async () => {
    userService.find.mockRejectedValue(new Error('db down'));

    await expect(
      strategy.validate('at', 'rt', profile(), done),
    ).rejects.toThrow('db down');
    expect(done).not.toHaveBeenCalled();
  });
});
