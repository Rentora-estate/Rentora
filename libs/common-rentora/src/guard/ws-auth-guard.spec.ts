/// <reference types="jest" />

import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';

import type { RedisService } from '../redis/redis.service';
import { WsAuthGuard } from './ws-auth-guard';

function websocketContext(token: string) {
  const client = {
    handshake: { auth: { token }, headers: {} },
    user: undefined,
  };

  return {
    client,
    context: {
      switchToWs: () => ({ getClient: () => client }),
    },
  };
}

describe('WsAuthGuard', () => {
  const payload = {
    sub: 7,
    role: 'USER',
    gmail: 'user@example.com',
    jti: 'session-id',
  };

  function createGuard(redisValues: Record<string, string | null> = {}) {
    const jwtService = {
      verify: jest.fn().mockReturnValue(payload),
    };
    const redisService = {
      get: jest.fn((key: string) => Promise.resolve(redisValues[key] ?? null)),
    };
    const configService = {
      getOrThrow: jest.fn((key: string) => key),
    };

    return new WsAuthGuard(
      jwtService as unknown as JwtService,
      redisService as unknown as RedisService,
      configService as unknown as ConfigService,
    );
  }

  it('authenticates a current, non-blocked session', async () => {
    const guard = createGuard();
    const { client, context } = websocketContext('valid-token');

    await expect(guard.canActivate(context as never)).resolves.toBe(true);
    expect(client.user).toEqual({
      id: payload.sub,
      role: payload.role,
      gmail: payload.gmail,
    });
  });

  it('rejects a revoked websocket session', async () => {
    const guard = createGuard({ 'blacklist:token:session-id': '1' });
    const { context } = websocketContext('revoked-token');

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a blocked user on websocket events', async () => {
    const guard = createGuard({ 'blocked:user:7': '1' });
    const { context } = websocketContext('blocked-token');

    await expect(guard.canActivate(context as never)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
