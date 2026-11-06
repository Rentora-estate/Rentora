import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiChatDto } from './dto/ai-chat-dto';
import { AuthGuard } from '@app/common-rentora/guard';
import { Throttle } from '@nestjs/throttler';

@Controller('ai')
@UseGuards(AuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('chat')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  chat(@Body() body: AiChatDto) {
    return this.aiService.chat(body);
  }
}
