import { Injectable, OnModuleDestroy } from '@nestjs/common';

import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT) || 6379,
    });

    this.subscriber = this.redis.duplicate({
      lazyConnect: true,
    });
  }

  async set(key: string, value: string, ttlSeconds?: number) {
    if (ttlSeconds) {
      return this.redis.set(key, value, 'EX', ttlSeconds);
    }

    return this.redis.set(key, value);
  }

  async get(key: string) {
    return this.redis.get(key);
  }

  async delete(key: string) {
    return this.redis.del(key);
  }

  /**
   * Checks whether Redis is connected and responds to PING.
   */
  async ping(): Promise<string> {
    if (this.redis.status !== 'ready') {
      throw new Error(
        `Redis is not ready. Current status: ${this.redis.status}`,
      );
    }

    const response = await this.redis.ping();
    if (response !== 'PONG') {
      throw new Error(`Unexpected Redis response: ${String(response)}`);
    }
    return response;
  }

  async rotateUserSessionVersion(
    userId: number,
    version: string,
  ): Promise<void> {
    await this.redis.set(
      `auth:session-version:${userId}`,
      version,
    );
  }


  async consumePasswordResetCode(
    challengeKey: string,
    attemptsKey: string,
    expectedHash: string,
  ): Promise<'valid' | 'invalid' | 'blocked'> {
    const result = await this.redis.eval(
      `
    local attempts = tonumber(redis.call('GET', KEYS[2]) or '0')

    if attempts >= 5 then
      return -2
    end

    local stored = redis.call('GET', KEYS[1])

    if not stored then
      return 0
    end

    if stored ~= ARGV[1] then
      local count = redis.call('INCR', KEYS[2])

      if count == 1 then
        redis.call('EXPIRE', KEYS[2], 3600)
      end

      return 0
    end

    redis.call('DEL', KEYS[1])
    return 1
    `,
      2,
      challengeKey,
      attemptsKey,
      expectedHash,
    );

    if (Number(result) === -2) {
      return 'blocked';
    }

    return Number(result) === 1 ? 'valid' : 'invalid';
  }



  async onModuleDestroy(): Promise<void> {
    if (this.subscriber.status !== 'end') {
      this.subscriber.disconnect();
    }

    if (this.redis.status !== 'end') {
      await this.redis.quit();
    }
  }


  async getAndDelete(key: string): Promise<string | null> {
    return this.redis.getdel(key);
  }

  /**
   * Atomically increments a counter and applies its TTL on the first hit.
   * The Lua script prevents parallel requests from creating a counter
   * without an expiry or resetting an existing expiry.
   */
  async incrementWithExpiry(
    key: string,
    ttlSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    const result = (await this.redis.eval(
      `
        local count = redis.call('INCR', KEYS[1])
        if count == 1 then
          redis.call('EXPIRE', KEYS[1], ARGV[1])
        end
        local ttl = redis.call('TTL', KEYS[1])
        return { count, ttl }
      `,
      1,
      key,
      Math.max(1, Math.floor(ttlSeconds)),
    )) as [number, number];

    return {
      count: Number(result[0]),
      ttlSeconds: Math.max(1, Number(result[1])),
    };
  }


  private readonly subscriber: Redis;

  async publishAuthEvent(
    event:
      | { type: 'logout'; jti: string }
      | { type: 'block'; userId: number }
      | { type: 'revoke-all'; userId: number },
  ): Promise<void> {
    await this.redis.publish(
      'rentora:auth:events',
      JSON.stringify(event),
    );
  }

  async subscribeAuthEvents(
    handler: (message: string) => void,
  ): Promise<() => Promise<void>> {
    const listener = (
      channel: string,
      message: string,
    ) => {
      if (channel === 'rentora:auth:events') {
        handler(message);
      }
    };

    this.subscriber.on('message', listener);

    try {
      await this.subscriber.subscribe(
        'rentora:auth:events',
      );
    } catch (error) {
      this.subscriber.off('message', listener);
      throw error;
    }

    return async () => {
      this.subscriber.off('message', listener);

      await this.subscriber.unsubscribe(
        'rentora:auth:events',
      );
    };
  }

}
