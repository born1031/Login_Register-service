import { SignUpDto } from './dto/signup.dto';
import {
  Controller,
  Post,
  Body,
  Param,
  BadRequestException,
  Req,
  Request,
  Res,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import passport from 'passport';
import { AuthService } from './auth.service';
import type {
  CookieOptions,
  NextFunction,
  Request as ExpressRequest,
  Response,
} from 'express';
import { ResponseJWT } from '../common/interfaces';
import { User } from '../user/entities';
import { JwtGuard } from '../common/guards';

// TODO: for testing, so far only local is supported, but we will support other providers in the future.
// const SUPPORTED_PROVIDERS = ['local', 'google', 'facebook', 'github', 'line'];
const SUPPORTED_PROVIDERS = ['local'];
const LOCAL_PROVIDER = 'local';
const OAUTH_COOKIE_TTL_MS = 5 * 60 * 1000;
export const OAUTH_COOKIE_STATE_KEY = 'state';
export const OAUTH_COOKIE_CODE_VERIFIER_KEY = 'code_verifier';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private runPassportRedirect(
    strategy: string,
    req: ExpressRequest,
    res: Response,
    options: Record<string, unknown> = {},
  ): void {
    const authenticate = passport.authenticate(strategy, {
      session: false,
      ...options,
    }) as (req: ExpressRequest, res: Response, next: NextFunction) => void;

    authenticate(req, res, (err?: unknown) => {
      if (err) {
        throw err instanceof Error ? err : new Error(JSON.stringify(err));
      }
    });
  }

  private async runPassportCallback(
    strategy: string,
    req: ExpressRequest,
    res: Response,
    options: Record<string, unknown> = {},
  ): Promise<ResponseJWT> {
    return await new Promise<ResponseJWT>((resolve, reject) => {
      const authenticate = passport.authenticate(
        strategy,
        { session: false, ...options },
        async (err: unknown, user?: User) => {
          if (err) {
            reject(err instanceof Error ? err : new Error(JSON.stringify(err)));
            return;
          }

          if (!user) {
            reject(new BadRequestException('Authentication failed'));
            return;
          }

          const jwt = await this.authService.login(user);

          resolve(jwt);
        },
      ) as (req: ExpressRequest, res: Response, next: NextFunction) => void;

      authenticate(req, res, (err?: unknown) => {
        if (err) {
          reject(err instanceof Error ? err : new Error(JSON.stringify(err)));
        }
      });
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

  // Login endpoint for various providers (local, Google, Facebook, Line, etc.)
  @Post(':provider/login')
  async login(
    @Param('provider') provider: string, // e.g., 'local', 'google', 'facebook', 'line', etc.
    @Req() req: ExpressRequest,
    @Res() res: Response,
  ): Promise<void> {
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
      throw new BadRequestException(`Unsupported provider: ${provider}`);
    }

    if (provider === LOCAL_PROVIDER) {
      const jwtTokens = await this.runPassportCallback(provider, req, res);

      res.json({
        code: 200,
        message: 'Authentication successful',
        data: jwtTokens,
      });

      return;
    }

    const state = await this.authService.generateState();
    const { codeVerifier, codeChallenge } =
      this.authService.generatePKCEChallenge();
    const cookieOptions: CookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: OAUTH_COOKIE_TTL_MS,
    };

    res.cookie(OAUTH_COOKIE_STATE_KEY, state, cookieOptions);
    res.cookie(OAUTH_COOKIE_CODE_VERIFIER_KEY, codeVerifier, cookieOptions);

    this.runPassportRedirect(provider, req, res, {
      state,
      codeChallenge,
      codeChallengeMethod: 'S256',
    });
  }

  @Post(':provider/callback')
  async callback(
    @Param('provider') provider: string,
    @Query(OAUTH_COOKIE_STATE_KEY) state: string,
    @Req() req: ExpressRequest,
    @Res() res: Response,
  ): Promise<{ code: number; message: string; data: ResponseJWT }> {
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
      throw new BadRequestException(`Unsupported provider: ${provider}`);
    }

    if (provider === LOCAL_PROVIDER) {
      throw new BadRequestException(
        'Local provider does not support callback endpoint',
      );
    }

    const stateFromCookie = req.cookies[OAUTH_COOKIE_STATE_KEY] as string;
    const codeVerifierFromCookie = req.cookies[
      OAUTH_COOKIE_CODE_VERIFIER_KEY
    ] as string;

    // Validate the state
    if (!stateFromCookie || !state || stateFromCookie !== state) {
      throw new BadRequestException('Invalid OAuth state');
    }

    if (!(await this.authService.validateState(state))) {
      throw new BadRequestException('Invalid or expired OAuth state');
    }

    // validate the PKCE code verifier
    if (!codeVerifierFromCookie) {
      throw new BadRequestException('Missing PKCE code verifier');
    }

    const jwtTokens = await this.runPassportCallback(provider, req, res, {
      state,
      codeVerifier: codeVerifierFromCookie,
    });

    if (!jwtTokens) {
      throw new BadRequestException('Authentication failed');
    }

    this.authService.clearOAuthCookies(res);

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
