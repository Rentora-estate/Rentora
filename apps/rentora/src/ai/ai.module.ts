import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { SearchModule } from '../search/search.module';
import { RedisModule } from '@app/common-rentora/redis/redis.module';

@Module({
  providers: [AiService],
  controllers: [AiController],
  imports: [SearchModule, RedisModule],
})
export class AiModule {}
