import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthenticatedSocket, WsJwtPayload } from '../interfaces';

@Injectable()
export class WsAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const client = context.switchToWs().getClient<AuthenticatedSocket>();

    const authToken: unknown = client.handshake.auth?.token;
    const headerAuth = client.handshake.headers?.authorization;
    const bearerToken =
      typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
        ? headerAuth.slice(7).trim()
        : undefined;

    const token =
      typeof authToken === 'string' && authToken ? authToken : bearerToken;

    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException('Token not provided');
    }

    let payload: WsJwtPayload;
    try {
      payload = this.jwtService.verify<WsJwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET1'),
      });
    } catch {
      try {
        payload = this.jwtService.verify<WsJwtPayload>(token, {
          secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        });
      } catch {
        throw new UnauthorizedException('Invalid token');
      }
    }

    client.user = {
      id: payload.sub,
      role: payload.role,
      gmail: payload.gmail,
    };

    return true;
  }
}
