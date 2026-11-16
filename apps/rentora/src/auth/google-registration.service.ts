
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import {
  randomBytes,
  createHash,
} from 'node:crypto';

import { RedisService } from
  '@app/common-rentora/redis/redis.service';

export interface PendingGoogleUser {
  googleId: string;
  email: string;
  name: string;
}

@Injectable()
export class GoogleRegistrationService {
  private readonly TTL = 300;

  constructor(
    private readonly redis: RedisService,
  ) {}

  private getKey(token: string): string {
    const hash = createHash('sha256')
      .update(token)
      .digest('hex');

    return `auth:google:pending:${hash}`;
  }

  async create(
    user: PendingGoogleUser,
  ): Promise<string> {
    const token = randomBytes(32)
      .toString('base64url');

    await this.redis.set(
      this.getKey(token),
      JSON.stringify(user),
      this.TTL,
    );

    return token;
  }

  async consume(
    token: string,
  ): Promise<PendingGoogleUser> {
    if (!token || token.length > 256) {
      throw new UnauthorizedException(
        'Invalid registration token',
      );
    }

    const data = await this.redis.getAndDelete(
      this.getKey(token),
    );

    if (!data) {
      throw new UnauthorizedException(
        'Registration token expired or used',
      );
    }

    return JSON.parse(data) as PendingGoogleUser;
  }
}
