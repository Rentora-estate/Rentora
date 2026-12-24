
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

import {
  AuthenticatedSocket,
  WsJwtPayload,
} from '../interfaces';

import { RedisService } from '../redis/redis.service';

type SessionJwtPayload = WsJwtPayload & {
  sv?: string;
};

@Injectable()
export class WsAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) { }

  // Used for both connection authentication
  // and authentication of individual WS events.
  async authenticate(
    client: AuthenticatedSocket,
  ): Promise<void> {
    const authToken: unknown = client.handshake.auth?.token;
    const headerAuth =
      client.handshake.headers?.authorization;

    const bearerToken =
      typeof headerAuth === 'string' &&
        headerAuth.startsWith('Bearer ')
        ? headerAuth.slice(7).trim()
        : undefined;

    const token =
      typeof authToken === 'string' && authToken
        ? authToken
        : bearerToken;

    if (!token) {
      throw new UnauthorizedException(
        'Token not provided',
      );
    }

    let payload: SessionJwtPayload;

    try {
      payload = this.jwtService.verify<SessionJwtPayload>(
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
        payload =
          this.jwtService.verify<SessionJwtPayload>(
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
          'Invalid token',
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

    const [
      blacklisted,
      blockedUser,
      sessionVersion,
    ] = await Promise.all([
      this.redisService.get(
        `blacklist:token:${payload.jti}`,
      ),
      this.redisService.get(
        `blocked:user:${payload.sub}`,
      ),
      this.redisService.get(
        `auth:session-version:${payload.sub}`,
      ),
    ]);

    if (blacklisted) {
      throw new UnauthorizedException(
        'Token has been revoked',
      );
    }

    if (blockedUser) {
      throw new UnauthorizedException(
        'Your account has been blocked',
      );
    }

    // Match the same session-version rule as HTTP.
    if (
      sessionVersion !== null &&
      payload.sv !== sessionVersion
    ) {
      throw new UnauthorizedException(
        'Session expired. Please sign in again.',
      );
    }

    client.user = {
      id: payload.sub,
      role: payload.role,
      gmail: payload.gmail,
    };

    client.data.authUserId = payload.sub;
    client.data.authJti = payload.jti;
  }

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const client =
      context.switchToWs()
        .getClient<AuthenticatedSocket>();

    try {
      await this.authenticate(client);
      return true;
    } catch (error) {
      // Prevent a rejected socket from remaining
      // subscribed to rooms after an invalid event.
      client.disconnect(true);
      throw error;
    }
  }

  async checkEventRateLimit(
    userId: number,
    event: string,
    limit: number,
    windowSeconds: number,
  ): Promise<void> {
    const result =
      await this.redisService.incrementWithExpiry(
        `ws:limit:${event}:${userId}`,
        windowSeconds,
      );

    if (result.count > limit) {
      throw new UnauthorizedException(
        'Too many WebSocket requests',
      );
    }
  }
}
