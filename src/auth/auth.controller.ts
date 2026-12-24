import { SignUpDto } from './dto/signup.dto';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  BadRequestException,
  Logger,
  HttpCode,
  Req,
  Request,
  Res,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import passport from 'passport';
import pRetry from 'p-retry';
import { AuthService } from './auth.service';
import type {
  NextFunction,
  Request as ExpressRequest,
  Response,
} from 'express';
import { ResponseJWT } from '../common/interfaces';
import { User } from '../user/entities';
import { JwtGuard } from '../common/guards';
import { MailService } from '../mail/mail/mail.service';
import { LoginDto, ResendVerificationDto } from './dto';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { BEARER_AUTH } from '../common/swagger';
import { MessageResponseDto, TokenResponseDto } from '../common/dto';

const OAUTH_PROVIDERS = ['google', 'facebook', 'line'];

const ApiOAuthProvider = () =>
  ApiParam({ name: 'provider', enum: OAUTH_PROVIDERS });

type PassportInfo = { message?: string } | string | undefined;

const toError = (err: unknown): Error =>
  err instanceof Error ? err : new Error(JSON.stringify(err));

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly mailService: MailService,
  ) {}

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
  @ApiOperation({ summary: 'Sign up with email and password' })
  @ApiCreatedResponse({ type: MessageResponseDto })
  @ApiBadRequestResponse({ description: 'Validation failed' })
  @Post('signup')
  async signup(
    @Body() signUpDto: SignUpDto,
  ): Promise<{ code: number; message: string; data?: User }> {
    const user = await this.authService.signUp(signUpDto);

    if (user) {
      // The user is already created; a mail failure must not fail the signup.
      await pRetry(
        () => this.mailService.sendVerificationEmail(user.email, user.userId),
        {
          retries: 3,
          onFailedAttempt: ({ error, attemptNumber, retriesLeft }) => {
            this.logger.warn(
              `Verification email to user ${user.userId} failed (attempt ${attemptNumber}, ${retriesLeft} retries left): ${error.message}`,
            );
          },
        },
      ).catch((err) =>
        this.logger.error(
          `Failed to send verification email to user ${user.userId}`,
          toError(err).stack,
        ),
      );
    }

    return {
      code: 201,
      message: 'User created successfully, please verify your email address.',
    };
  }

  // Login by email and password
  @ApiOperation({ summary: 'Login with email and password' })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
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
  @ApiOperation({
    summary: 'Start OAuth login',
    description:
      'Redirects the browser to the provider. Open it in a browser tab; "Try it out" cannot follow the redirect.',
  })
  @ApiOAuthProvider()
  @ApiFoundResponse({ description: 'Redirect to the OAuth provider' })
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
  @ApiOperation({
    summary: 'OAuth callback',
    description: 'The provider redirects here with ?code=&state=.',
  })
  @ApiOAuthProvider()
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication failed' })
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

  @ApiOperation({ summary: 'Logout and revoke the tokens' })
  @ApiBearerAuth(BEARER_AUTH)
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiUnauthorizedResponse()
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

  @ApiOperation({
    summary: 'Refresh tokens',
    description:
      'Send the refresh token (not the access token) as the Bearer token.',
  })
  @ApiBearerAuth(BEARER_AUTH)
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse()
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

  @ApiOperation({ summary: 'Verify email address' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid or expired token' })
  @Get('verify-email/:token')
  async verifyEmail(
    @Param('token') token: string,
  ): Promise<{ code: number; message: string }> {
    const result = await this.authService.verifyEmail(token);

    if (!result) {
      throw new BadRequestException('verify email failed.');
    }

    return {
      code: 200,
      message: 'Email verified successfully',
    };
  }

  // Always responds the same way so the endpoint cannot be used to probe
  // which emails are registered or verified.
  @ApiOperation({ summary: 'Resend the verification email' })
  @ApiOkResponse({ type: MessageResponseDto })
  @Post('verify-email/resend')
  @HttpCode(200)
  async resendVerificationEmail(
    @Body() { email }: ResendVerificationDto,
  ): Promise<{ code: number; message: string }> {
    const user = await this.authService.validateUser({ email });

    if (user && !user.isEmailVerified) {
      await pRetry(
        () => this.mailService.sendVerificationEmail(user.email, user.userId),
        {
          retries: 3,
          onFailedAttempt: ({ error, attemptNumber, retriesLeft }) => {
            this.logger.warn(
              `Verification email to user ${user.userId} failed (attempt ${attemptNumber}, ${retriesLeft} retries left): ${error.message}`,
            );
          },
        },
      ).catch((err) =>
        this.logger.error(
          `Failed to send verification email to user ${user.userId}`,
          toError(err).stack,
        ),
      );
    }

    return {
      code: 200,
      message:
        'If the email is registered and not yet verified, a verification email has been sent.',
    };
  }
}
