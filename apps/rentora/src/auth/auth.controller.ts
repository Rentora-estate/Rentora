
import {
  Body,
  Controller,
  Post,
  UseGuards,
  Headers,
  Get,
  Req,
  Res,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import type { VerifiedGoogleProfile } from '@app/common-rentora/interfaces';
import { RedisService } from '@app/common-rentora/redis/redis.service';

import { AuthService } from './auth.service';
import { CreateAuthDto } from './dto/auth.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { forgetPasswordDto } from './dto/forget.dto';
import { ChangedPassword } from './dto/acceptchangePassword.dto';
import { sendVerifyCodeDto } from './dto/sendverifyCode.dto';
import { AuthGuard, googleAuthGuard } from '@app/common-rentora/guard';
import { AuthUser } from '@app/common-rentora';
import { Throttle } from '@nestjs/throttler';
import { CompleteGoogleRegistrationDto } from './dto/complete-google-registration.dto';

const EXCHANGE_COOKIE = 'rentora_google_exchange';
const EXCHANGE_COOKIE_PATH = '/api/auth/google/exchange';
const EXCHANGE_TTL_SECONDS = 120;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authservice: AuthService,
    private readonly redis: RedisService,
  ) { }

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async register(@Body() body: CreateAuthDto) {
    return this.authservice.register(body);
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(@Body() body: LoginDto) {
    return this.authservice.login(body);
  }

  @Post('sendCode')
  async sendCode(@Body() body: sendVerifyCodeDto) {
    return this.authservice.sendVerifyCode(body);
  }


  @Post('Verify')
  @UseGuards(AuthGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  async verifyEMail(
    @Body() body: VerifyEmailDto,
    @AuthUser('id') userId: number,
  ) {
    return this.authservice.VerifyEmail(body, userId);
  }



  @Post('forget')
  @Throttle({
    default: {
      limit: 3,
      ttl: 60000,
    },
  })
  async forget(@Body() body: forgetPasswordDto) {
    return this.authservice.forgetPassword(body);
  }

  @Post('NewPassword')
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  async newPassword(@Body() body: ChangedPassword) {
    return this.authservice.acceptChangePassword(body);
  }


  @Post('logout')
  @UseGuards(AuthGuard)
  logout(
    @Headers('authorization') authorization: string,
  ) {
    const token = authorization?.split(' ')[1];
    return this.authservice.logout(token);
  }

  @Get('google')
  @UseGuards(googleAuthGuard)
  googlelogin(): void { }

  @Get('google/callback')
  @UseGuards(googleAuthGuard)
  async googleCallback(
    @Req() req: Request & { user?: VerifiedGoogleProfile },
    @Res() res: Response,
  ) {
    if (!req.user) {
      throw new UnauthorizedException(
        'Google authentication failed',
      );
    }

    const result = await this.authservice.googleLogin(req.user);

    // One-time code for transferring the result to Next.js.
    const code = randomBytes(32).toString('hex');
    const hash = createHash('sha256')
      .update(code)
      .digest('hex');

    await this.redis.set(
      `oauth:google:exchange:${hash}`,
      JSON.stringify(result),
      EXCHANGE_TTL_SECONDS,
    );

    // The cookie is inaccessible to JavaScript.
    // It will be sent to Next.js /api through the browser.
    res.cookie(EXCHANGE_COOKIE, code, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: EXCHANGE_COOKIE_PATH,
      maxAge: EXCHANGE_TTL_SECONDS * 1000,
    });

    res.setHeader('Cache-Control', 'no-store');

    const frontendUrl = (
      process.env.FRONTEND_URL || 'http://localhost:3000'
    ).replace(/\/+$/, '');

    return res.redirect(
      303,
      `${frontendUrl}/login?google=1`,
    );
  }

  @Post('google/exchange')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async googleExchange(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const frontendUrl = (
      process.env.FRONTEND_URL || 'http://localhost:3000'
    ).replace(/\/+$/, '');

    if (req.headers.origin !== frontendUrl) {
      throw new ForbiddenException(
        'Invalid OAuth exchange origin',
      );
    }

    const code = req.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) =>
        part.startsWith(`${EXCHANGE_COOKIE}=`)
      )
      ?.slice(EXCHANGE_COOKIE.length + 1);

    res.clearCookie(EXCHANGE_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: EXCHANGE_COOKIE_PATH,
    });

    res.setHeader('Cache-Control', 'no-store');

    if (!code || !/^[a-f0-9]{64}$/.test(code)) {
      throw new UnauthorizedException(
        'Google session expired or missing',
      );
    }

    const hash = createHash('sha256')
      .update(code)
      .digest('hex');

    const stored = await this.redis.getAndDelete(
      `oauth:google:exchange:${hash}`,
    );

    if (!stored) {
      throw new UnauthorizedException(
        'Google session expired or used',
      );
    }

    return JSON.parse(stored) as unknown;
  }

  @Post('google/complete')
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  async completeGoogleRegistration(
    @Body() dto: CompleteGoogleRegistrationDto,
  ) {
    return this.authservice.completeGoogleRegistration(dto);
  }
}
