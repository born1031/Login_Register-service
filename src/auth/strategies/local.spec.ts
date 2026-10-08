import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { LocalStrategy } from './local';

describe('LocalStrategy', () => {
  let strategy: LocalStrategy;
  let authService: { validateUser: jest.Mock };

  beforeEach(() => {
    authService = { validateUser: jest.fn() };
    strategy = new LocalStrategy(authService as unknown as AuthService);
  });

  it('returns the user when credentials are valid', async () => {
    const user = { userId: 'u1' };
    authService.validateUser.mockResolvedValue(user);

    await expect(strategy.validate('a@b.co', 'pw')).resolves.toBe(user);
    expect(authService.validateUser).toHaveBeenCalledWith({
      email: 'a@b.co',
      password: 'pw',
    });
  });

  it('throws UnauthorizedException when credentials are invalid', async () => {
    authService.validateUser.mockResolvedValue(null);

    await expect(strategy.validate('a@b.co', 'bad')).rejects.toThrow(
      new UnauthorizedException('Invalid email or password'),
    );
  });
});
