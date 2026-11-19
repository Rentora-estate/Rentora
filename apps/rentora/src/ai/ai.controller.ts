import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { AuthUser } from '@app/common-rentora/decorators';
import { AuthGuard } from '@app/common-rentora/guard';

import { AiService } from './ai.service';
import { AiChatDto } from './dto/ai-chat-dto';

@Controller('ai')
@UseGuards(AuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('chat')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  chat(@Body() body: AiChatDto, @AuthUser('id') userId: number) {
    return this.aiService.chat(userId, body);
  }
}
