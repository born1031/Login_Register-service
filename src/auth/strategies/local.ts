import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly authService: AuthService) {
    super({
      usernameField: 'email',
      passwordField: 'password',
    });
  }

  async validate(email: string, password: string): Promise<any> {
    // Implement your user validation logic here
    // For example, you can use the UserService to find the user by email and verify the password
    const user = await this.authService.validateUser({ email, password });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return user;
  }
}
