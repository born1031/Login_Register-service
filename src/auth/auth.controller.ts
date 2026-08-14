import { SignUpDto } from './dto/signup.dto';
import {
  Controller,
  Post,
  Body,
  Param,
  BadRequestException,
  Req,
  Res,
  Query,
} from '@nestjs/common';
import passport from 'passport';
import type { OAuthCallbackUserInfo } from '../interfaces';
import { User } from '../user/entities';
import { UserService } from '../user/user.service';
import { AuthService } from './auth.service';
import type { CookieOptions, NextFunction, Request, Response } from 'express';

// TODO: for testing, so far only local is supported, but we will support other providers in the future.
// const SUPPORTED_PROVIDERS = ['local', 'google', 'facebook', 'github', 'line'];
const SUPPORTED_PROVIDERS = ['local'];
const LOCAL_PROVIDER = 'local';
const OAUTH_COOKIE_TTL_MS = 5 * 60 * 1000;
export const OAUTH_COOKIE_STATE_KEY = 'state';
export const OAUTH_COOKIE_CODE_VERIFIER_KEY = 'code_verifier';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly userService: UserService,
    private readonly authService: AuthService,
  ) {}

  private runPassportRedirect(
    strategy: string,
    req: Request,
    res: Response,
    options: Record<string, unknown> = {},
  ): void {
    const authenticate = passport.authenticate(strategy, {
      session: false,
      ...options,
    }) as (req: Request, res: Response, next: NextFunction) => void;

    authenticate(req, res, (err?: unknown) => {
      if (err) {
        throw err instanceof Error ? err : new Error(JSON.stringify(err));
      }
    });
  }

  private async runPassportCallback(
    strategy: string,
    req: Request,
    res: Response,
    options: Record<string, unknown> = {},
  ): Promise<OAuthCallbackUserInfo> {
    return await new Promise((resolve, reject) => {
      const authenticate = passport.authenticate(
        strategy,
        { session: false, ...options },
        (err: unknown, user?: unknown) => {
          if (err) {
            reject(err instanceof Error ? err : new Error(JSON.stringify(err)));
            return;
          }

          if (!user) {
            reject(new BadRequestException('Authentication failed'));
            return;
          }

          resolve(user as OAuthCallbackUserInfo);
        },
      ) as (req: Request, res: Response, next: NextFunction) => void;

      authenticate(req, res, (err?: unknown) => {
        if (err) {
          reject(err instanceof Error ? err : new Error(JSON.stringify(err)));
        }
      });
    });
  }

  // Sign up by email and password
  @Post('signup')
  async create(
    @Body() signUpDto: SignUpDto,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.userService.create(signUpDto);

    return {
      code: 201,
      message: 'User created successfully',
      data: user,
    };
  }

  // Login endpoint for various providers (local, Google, Facebook, Line, etc.)
  @Post(':provider/login')
  async login(
    @Param('provider') provider: string, // e.g., 'local', 'google', 'facebook', 'line', etc.
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (!SUPPORTED_PROVIDERS.includes(provider)) {
      throw new BadRequestException(`Unsupported provider: ${provider}`);
    }

    if (provider === LOCAL_PROVIDER) {
      const userInfo = await this.runPassportCallback(provider, req, res);

      res.json({
        code: 200,
        message: 'Authentication successful',
        data: userInfo,
      });
      return;
    }

    const state = await this.authService.generateState();
    const { codeVerifier, codeChallenge } =
      this.authService.generatePkceChallenge();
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
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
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

    const userInfo = await this.runPassportCallback(provider, req, res, {
      state,
      codeVerifier: codeVerifierFromCookie,
    });

    this.authService.clearOAuthCookies(res);

    res.json({
      code: 200,
      message: 'Authentication successful',
      data: userInfo,
    });
  }
}
