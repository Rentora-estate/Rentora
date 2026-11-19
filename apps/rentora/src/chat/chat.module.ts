
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';

import {
  Message,
  ChatRoom,
  Property,
} from '@app/common-rentora/database/entity';

import { WsAuthGuard } from '@app/common-rentora/guard';
import { RedisService } from '@app/common-rentora/redis/redis.service';

import { ChatGateway } from './chat.gateway';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { AnalyticModule } from '../analytic/analytic.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Message,
      ChatRoom,
      Property,
    ]),

    AnalyticModule,

    JwtModule.register({}),

    ConfigModule,
  ],

  providers: [
    ChatGateway,
    ChatService,
    WsAuthGuard,
    RedisService,
  ],

  controllers: [ChatController],

  exports: [ChatService],
})
export class ChatModule { }
