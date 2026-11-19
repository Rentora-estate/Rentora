import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminAuthModule } from './auth/auth.module';

import { dbconfig, jwtconfig, smtpconfig } from '@app/common-rentora/configs';

import { IDbcongif } from '@app/common-rentora/models';
import { EmailModule } from '@app/common-rentora/smtp';
import { AdminsModule } from './admins-users/admins.module';
import { AdminsPropertiesModule } from './admins-properties/admins-properties.module';
import { SupportAdminModule } from './support-admin/support.module';
import { I18nModule, AcceptLanguageResolver } from 'nestjs-i18n';
import path from 'path';
import { RedisModule } from '@app/common-rentora/redis/redis.module';
import { AdminsAgencyModule } from './admins-agency/admins-agency.module';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ChatRoom, Message, PropertyAnalytic } from '@app/common-rentora/database/entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [dbconfig, jwtconfig, smtpconfig],
    }),

    I18nModule.forRoot({
      fallbackLanguage: 'en',

      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        watch: process.env.NODE_ENV !== 'production',
      },

      resolvers: [AcceptLanguageResolver],
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 60,
      },
    ]),

    TypeOrmModule.forFeature([
      ChatRoom,
      Message,
      PropertyAnalytic
    ]),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        const dbconfig = configService.get('DBCONFIG') as IDbcongif;

        return {
          type: 'postgres',
          host: dbconfig.POSTGRES_HOST,
          port: dbconfig.POSTGRES_PORT,
          username: dbconfig.POSTGRES_USER,
          password: dbconfig.POSTGRES_PASSWORD,
          database: dbconfig.POSTGRES_DB,

          autoLoadEntities: true,
          synchronize: true,
        };
      },
    }),

    AdminAuthModule,
    EmailModule,
    AdminsModule,
    AdminsPropertiesModule,
    SupportAdminModule,
    RedisModule,
    AdminsAgencyModule,
  ],

  controllers: [AdminController],
  providers: [
    AdminService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AdminModule { }
