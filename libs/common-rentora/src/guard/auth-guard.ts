
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

import { RedisService } from '../redis/redis.service';

interface UserJwtPayload {
  sub: number;
  role: string;
  phone?: string;
  temp?: boolean;
  jti: string;
  sv?: string;
  iat?: number;
  exp?: number;
}

interface AuthenticatedUser {
  id: number;
  role: string;
  phone?: string;
  temp: boolean;
  jti: string;
}

type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser;
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request =
      context.switchToHttp().getRequest<AuthenticatedRequest>();

    const authHeader = request.headers.authorization;

    if (!authHeader) {
      throw new UnauthorizedException(
        'You are not authorized, please login',
      );
    }

    const [bearer, token] = authHeader.split(' ');

    if (bearer !== 'Bearer' || !token) {
      throw new UnauthorizedException(
        'Invalid authorization header format',
      );
    }

    let payload: UserJwtPayload;

    try {
      payload = this.jwtService.verify<UserJwtPayload>(
        token,
        {
          secret:
            this.configService.getOrThrow<string>(
              'JWT_PRIMARY',
            ),
        },
      );
    } catch {
      try {
        payload = this.jwtService.verify<UserJwtPayload>(
          token,
          {
            secret:
              this.configService.getOrThrow<string>(
                'JWT_PRIMARY',
              ),
          },
        );
      } catch {
        throw new UnauthorizedException(
          'User is not authorized',
        );
      }
    }

    if (
      !payload.jti ||
      !Number.isInteger(payload.sub) ||
      payload.sub <= 0
    ) {
      throw new UnauthorizedException(
        'Invalid token',
      );
    }

    // 1. Check individual token revocation.
    const blacklisted = await this.redisService.get(
      `blacklist:token:${payload.jti}`,
    );

    if (blacklisted) {
      throw new UnauthorizedException(
        'Token has been revoked',
      );
    }

    // 2. Check account blocking.
    const blockedUser = await this.redisService.get(
      `blocked:user:${payload.sub}`,
    );

    if (blockedUser) {
      throw new UnauthorizedException(
        'Your account has been blocked',
      );
    }

    // 3. Check whether all previous sessions
    // have been revoked after a password reset.
    const currentSessionVersion =
      await this.redisService.get(
        `auth:session-version:${payload.sub}`,
      );

    if (
      currentSessionVersion !== null &&
      payload.sv !== currentSessionVersion
    ) {
      throw new UnauthorizedException(
        'Session expired. Please sign in again.',
      );
    }

    request.user = {
      id: payload.sub,
      role: payload.role,
      phone: payload.phone,
      temp: payload.temp ?? false,
      jti: payload.jti,
    };

    return true;
  }
}
