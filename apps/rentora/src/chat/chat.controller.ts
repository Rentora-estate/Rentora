import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';

import { ChatService } from './chat.service';
import { AuthGuard } from '@app/common-rentora/guard';
import { AuthUser } from '@app/common-rentora/decorators';
import { CreateChatRoomDto } from './dto/create-chat-room.dto';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('room')
  @UseGuards(AuthGuard)
  async createRoom(
    @Body() data: CreateChatRoomDto,
    @AuthUser('id') clientId: number,
  ) {
    return await this.chatService.createRoom({
      propertyId: data.propertyId,
      clientId,
    });
  }

  @Get('rooms')
  @UseGuards(AuthGuard)
  async getRooms(@AuthUser('id') userId: number) {
    return await this.chatService.getUserRooms(userId);
  }

  @Get(':roomId/messages')
  @UseGuards(AuthGuard)
  async getMessages(
    @Param('roomId', ParseIntPipe) roomId: number,
    @AuthUser('id') userId: number,
  ) {
    await this.chatService.checkRoomAccess(roomId, userId);

    return await this.chatService.getMessages(roomId);
  }
}
