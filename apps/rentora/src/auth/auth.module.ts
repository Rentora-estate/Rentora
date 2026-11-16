
import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';

import {
  OAuthAccount,
  SecretCode,
  User,
  UserSecurity,
} from '@app/common-rentora/database/entity';

import { EmailModule } from '@app/common-rentora/smtp';
import { googleAuthGuard, googleConfig, GoogleStrategy } from '@app/common-rentora';
import { GoogleRegistrationService } from './google-registration.service';



@Module({
  imports: [
    ConfigModule,
    ConfigModule.forFeature(googleConfig),

    EmailModule,

    TypeOrmModule.forFeature([
      User,
      UserSecurity,
      SecretCode,
      OAuthAccount
    ]),

    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET1,
      signOptions: {
        expiresIn: '1d',
      },
    }),

    PassportModule.register({
      session: false,
    }),
  ],

  controllers: [
    AuthController,
  ],

  providers: [
    AuthService,
    GoogleStrategy,
    GoogleRegistrationService,
    googleAuthGuard
  ],
})
export class AuthModule {}
