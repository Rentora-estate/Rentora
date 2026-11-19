import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';

import { Admin } from '../database/entity';
import type { AdminAuthUser, AdminJwtPayload } from '../interfaces';
import { RedisService } from '../redis/redis.service';

type AdminRequest = Request & {
  user?: AdminAuthUser;
};

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,

    @InjectRepository(Admin)
    private readonly adminRepo: Repository<Admin>,

    private readonly redisService: RedisService,

  ) { }

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request =
      context.switchToHttp().getRequest<AdminRequest>();

    const authHeader = request.headers.authorization;

    if (!authHeader) {
      throw new UnauthorizedException(
        'Admin token not provided',
      );
    }

    const [type, token, extra] = authHeader.split(' ');

    if (type !== 'Bearer' || !token || extra) {
      throw new UnauthorizedException(
        'Invalid bearer admin token',
      );
    }

    let payload: AdminJwtPayload;

    try {
      payload =
        await this.jwtService.verifyAsync<AdminJwtPayload>(
          token,
        );
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired admin token',
      );
    }

    if (
      payload.type !== 'ADMIN' ||
      !Number.isInteger(payload.sub) ||
      payload.sub <= 0
    ) {
      throw new UnauthorizedException(
        'Admin token required',
      );
    }

    const sessionVersion = await this.redisService.get(
      `admin:session-version:${payload.sub}`,
    );

    if (
      sessionVersion !== null &&
      payload.sv !== sessionVersion
    ) {
      throw new UnauthorizedException(
        'Admin session expired. Please sign in again.',
      );
    }

    // Verify the administrator still exists.
    const admin = await this.adminRepo.findOne({
      where: { id: payload.sub },
    });

    if (!admin) {
      throw new UnauthorizedException(
        'Administrator account is no longer active',
      );
    }

    // Use current database privileges, not JWT role.
    request.user = {
      id: admin.id,
      gmail: admin.gmail,
      role: admin.adminRole,
      type: 'ADMIN',
    };

    return true;
  }
}
