import { SignUpDto } from './dto/signup.dto';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  BadRequestException,
  Req,
  Request,
  Res,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import passport from 'passport';
import { AuthService } from './auth.service';
import type {
  NextFunction,
  Request as ExpressRequest,
  Response,
} from 'express';
import { ResponseJWT } from '../common/interfaces';
import { User } from '../user/entities';
import { JwtGuard } from '../common/guards';

// TODO: support other providers in the future.
// const OAUTH_PROVIDERS = ['google', 'facebook', 'github', 'line'];
const OAUTH_PROVIDERS = ['google', 'line'];

type PassportInfo = { message?: string } | string | undefined;

const toError = (err: unknown): Error =>
  err instanceof Error ? err : new Error(JSON.stringify(err));

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private assertOAuthProvider(provider: string): void {
    if (!OAUTH_PROVIDERS.includes(provider)) {
      throw new BadRequestException(`Unsupported OAuth provider: ${provider}`);
    }
  }

  /**
   * Run the OAuth authorization step, which ends with a redirect to the provider.
   */
  private async runPassportRedirect(
    strategy: string,
    req: ExpressRequest,
    res: Response,
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const authenticate = passport.authenticate(strategy, {
        session: false,
      }) as (req: ExpressRequest, res: Response, next: NextFunction) => void;

      res.once('finish', () => resolve());
      authenticate(req, res, (err?: unknown) => reject(toError(err)));
    });
  }

  /**
   * Run the OAuth callback step and resolve with the authenticated user.
   */
  private async runPassportCallback(
    strategy: string,
    req: ExpressRequest,
    res: Response,
  ): Promise<User> {
    return await new Promise<User>((resolve, reject) => {
      const authenticate = passport.authenticate(
        strategy,
        { session: false },
        (err: unknown, user?: User | false, info?: PassportInfo) => {
          if (err) {
            reject(toError(err));
            return;
          }

          if (!user) {
            const message = typeof info === 'string' ? info : info?.message;
            reject(
              new UnauthorizedException(message ?? 'Authentication failed'),
            );
            return;
          }

          resolve(user);
        },
      ) as (req: ExpressRequest, res: Response, next: NextFunction) => void;

      authenticate(req, res, (err?: unknown) => reject(toError(err)));
    });
  }

  // Sign up by email and password
  @Post('signup')
  async signup(
    @Body() signUpDto: SignUpDto,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.authService.signUp(signUpDto);

    if (user) {
      // TODO: send verification email to user's email address.
    }

    return {
      code: 201,
      message: 'User created successfully, please verify your email address.',
    };
  }

  // Login by email and password
  @Post('local/login')
  @UseGuards(AuthGuard('local'))
  async localLogin(
    @Req() req: ExpressRequest,
  ): Promise<{ code: number; message: string; data: ResponseJWT }> {
    const jwtTokens = await this.authService.login(req.user as User);

    return {
      code: 200,
      message: 'Authentication successful',
      data: jwtTokens,
    };
  }

  // Start OAuth login, redirects the browser to the provider (Google, Facebook, Line, etc.)
  @Get(':provider/login')
  async oauthLogin(
    @Param('provider') provider: string,
    @Req() req: ExpressRequest,
    @Res() res: Response,
  ): Promise<void> {
    this.assertOAuthProvider(provider);

    await this.runPassportRedirect(provider, req, res);
  }

  // OAuth redirect URI, the provider redirects the browser back here with ?code=&state=
  @Get(':provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ code: number; message: string; data: ResponseJWT }> {
    this.assertOAuthProvider(provider);

    const user = await this.runPassportCallback(provider, req, res);
    const jwtTokens = await this.authService.login(user);

    return {
      code: 200,
      message: 'Authentication successful',
      data: jwtTokens,
    };
  }

  @Post('logout')
  @UseGuards(JwtGuard)
  async logout(
    @Request() req: ExpressRequest,
  ): Promise<{ code: number; message: string }> {
    const { subId } = req.user as { subId?: string };

    if (!subId) {
      throw new UnauthorizedException('User not authorized');
    }

    await this.authService.logout(subId);

    return {
      code: 200,
      message: 'User logged out successfully',
    };
  }

  @Post('/token/refresh')
  @UseGuards(JwtGuard)
  async refreshTokens(
    @Request() req: ExpressRequest,
  ): Promise<{ code: number; message: string; data: ResponseJWT }> {
    const { subId: oldSubId, ...rest } = req.user as Record<string, unknown> & {
      subId?: string;
    };

    delete rest.iat;
    delete rest.exp;

    if (!oldSubId) {
      throw new UnauthorizedException('User not authorized');
    }

    const jwtTokens = await this.authService.generateTokens(rest);
    await this.authService.logout(oldSubId);

    return {
      code: 200,
      message: 'Tokens refreshed successfully',
      data: {
        accessToken: jwtTokens[0],
        refreshToken: jwtTokens[1],
      },
    };
  }
}
