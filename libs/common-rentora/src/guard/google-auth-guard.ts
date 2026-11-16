
import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';

import { RedisService } from
  '@app/common-rentora/redis/redis.service';

type GoogleRequest = Request & {
  oauthState?: string;
};

@Injectable()
export class googleAuthGuard extends AuthGuard('google') {
  private readonly stateTTL = 300;
  private readonly cookieName = 'rentora_google_state';

  constructor(
    private readonly redis: RedisService,
  ) {
    super();
  }

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const req = context.switchToHttp()
      .getRequest<GoogleRequest>();

    const res = context.switchToHttp()
      .getResponse<Response>();

    const isCallback =
      req.path.endsWith('/google/callback');

    if (!isCallback) {
      // 1. Создаём случайный state.
      const state = randomBytes(32)
        .toString('hex');

      // 2. Сохраняем в Redis на 5 минут.
      await this.redis.set(
        `oauth:google:state:${state}`,
        '1',
        this.stateTTL,
      );

      // 3. Привязываем state к браузеру.
      res.cookie(this.cookieName, state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: this.stateTTL * 1000,
        path: '/',
      });

      req.oauthState = state;
    } else {
      // 4. Google вернул пользователя.
      const state = req.query.state;

      const cookieValue = req.headers.cookie
        ?.split(';')
        .map((part) => part.trim())
        .find((part) =>
          part.startsWith(`${this.cookieName}=`)
        )
        ?.slice(this.cookieName.length + 1);

      // Удаляем cookie из браузера.
      res.clearCookie(this.cookieName, {
        path: '/',
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
      });

      if (
        typeof state !== 'string' ||
        !/^[a-f0-9]{64}$/.test(state) ||
        !cookieValue ||
        !/^[a-f0-9]{64}$/.test(cookieValue)
      ) {
        throw new UnauthorizedException(
          'Invalid Google OAuth state',
        );
      }

      // 5. Сравниваем значения.
      const valid = timingSafeEqual(
        Buffer.from(state, 'hex'),
        Buffer.from(cookieValue, 'hex'),
      );

      if (!valid) {
        throw new UnauthorizedException(
          'Google OAuth state mismatch',
        );
      }

      // 6. Одноразовая проверка через Redis.
      const stored = await this.redis.getAndDelete(
        `oauth:google:state:${state}`,
      );

      if (stored !== '1') {
        throw new UnauthorizedException(
          'Google OAuth state expired or used',
        );
      }
    }

    return (await super.canActivate(context)) as boolean;
  }

  getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp()
      .getRequest<GoogleRequest>();

    return req.oauthState
      ? { state: req.oauthState }
      : {};
  }
}
