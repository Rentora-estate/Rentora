import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { createObserveModule } from '@nestjs/observe';

import { AuthModule } from './auth/auth.module';
import { validationSchema } from '@app/common-rentora/validation';
import {
  cloudinaryConfig,
  dbconfig,
  jwtconfig,
  smtpconfig,
} from '@app/common-rentora/configs';
import { IDbcongif } from '@app/common-rentora/models';
import {
  Admin,
  AdminSecretcode,
  Agency,
  AgencyImage,
  ChatRoom,
  Favorites,
  Message,
  OAuthAccount,
  Property,
  PropertyAnalytic,
  PropertyImage,
  PropertyViews,
  Report,
  SecretCode,
  Support,
  User,
  UserImage,
  UserSecurity,
} from '@app/common-rentora/database/entity';
import { EmailModule } from '@app/common-rentora/smtp';
import { PropertiesModule } from './properties/properties.module';
import { SearchModule } from './search/search.module';
import { UserModule } from './user/user.module';
import { ChatModule } from './chat/chat.module';
import { SupportModule } from './support/support.module';
import { I18nModule, AcceptLanguageResolver } from 'nestjs-i18n';
import path from 'path';
import { PropertyPriceHistory } from '@app/common-rentora/database/entity/price-history';
import { RedisModule } from '@app/common-rentora/redis/redis.module';
import { AiModule } from './ai/ai.module';
import { AnalyticModule } from './analytic/analytic.module';
import { UserSubscription } from '@app/common-rentora/database/entity/subscription-plan';
import { SubscriptionConfig } from '@app/common-rentora/database/entity/subscription-config';
import { SubscriptionModule } from './subscription/subscription.module';
import { AgencyModule } from './agency/agency.module';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'crypto';
import { HealthModule } from './health/health.module';
import { APP_GUARD } from '@nestjs/core';
import { MarketModule } from './market/market.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();
@Module({
  imports: [

    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY,
      appSecret: process.env.OBSERVE_APP_SECRET,
      serviceId: 'rentora-api',
    }),
    
    AuthModule,
    EmailModule,
    PropertiesModule,
    SearchModule,
    UserModule,
    ChatModule,
    SupportModule,
    RedisModule,
    AiModule,
    AnalyticModule,
    SubscriptionModule,
    AgencyModule,
    HealthModule,
    MarketModule,

    ScheduleModule.forRoot(),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',

        transport:
          process.env.NODE_ENV !== 'production'
            ? {
              target: 'pino-pretty',
              options: {
                colorize: true,
                singleLine: true,
                translateTime: 'SYS:standard',
              },
            }
            : undefined,

        genReqId: (req, res) => {
          const requestId = randomUUID();

          res.setHeader('X-Request-ID', requestId);

          return requestId;
        },

        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'res.headers.set-cookie',
          ],
          remove: true,
        },
      },
    }),




    I18nModule.forRoot({
      fallbackLanguage: 'en',

      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        watch: process.env.NODE_ENV !== 'production',
      },

      resolvers: [AcceptLanguageResolver],
    }),

    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema,
      load: [jwtconfig, dbconfig, smtpconfig, cloudinaryConfig],
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbconfig: IDbcongif = configService.get('DBCONFIG') as IDbcongif;

        return {
          type: 'postgres',
          host: dbconfig.POSTGRES_HOST,
          port: dbconfig.POSTGRES_PORT,
          username: dbconfig.POSTGRES_USER,
          password: dbconfig.POSTGRES_PASSWORD,
          database: dbconfig.POSTGRES_DB,
          entities: [
            User,
            UserSecurity,
            SecretCode,
            Property,
            PropertyImage,
            UserImage,
            Favorites,
            Report,
            Admin,
            PropertyViews,
            AdminSecretcode,
            Support,
            PropertyPriceHistory,
            PropertyAnalytic,
            UserSubscription,
            SubscriptionConfig,
            Agency,
            AgencyImage,
            ChatRoom,
            Message,
            OAuthAccount
          ],
          synchronize: true,
          // dropSchema: true,
        };
      },
    }),
  ],

  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule { }
