import { UseGuards } from '@nestjs/common';

import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { Server, Socket } from 'socket.io';

import { WsAuthGuard } from '@app/common-rentora/guard';
import { AuthUserPayload } from '@app/common-rentora/interfaces';

import { ChatService } from './chat.service';

interface SendMessagePayload {
  roomId: number;
  text: string;
}

type AuthenticatedSocket = Socket & {
  user: AuthUserPayload;
};

const PRIVATE_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || PRIVATE_LAN_ORIGIN_REGEX.test(origin)) {
        callback(null, true);
        return;
      }
      const configuredOrigins = (process.env.CORS_ORIGINS || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      if (configuredOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by WebSocket CORS`), false);
    },
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class ChatGateway {
  @WebSocketServer()
  server: Server;

  constructor(private readonly chatService: ChatService) {}

  handleConnection(socket: Socket): void {
    console.log(`User connected: ${socket.id}`);
  }

  handleDisconnect(socket: Socket): void {
    console.log(`User disconnected: ${socket.id}`);
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('joinRoom')
  async joinRoom(
    @MessageBody() roomId: number,

    @ConnectedSocket()
    socket: AuthenticatedSocket,
  ) {
    const userId = socket.user.id;

    await this.chatService.checkRoomAccess(roomId, userId);

    await socket.join(roomId.toString());

    console.log(`User ${userId} joined room ${roomId}`);

    return {
      success: true,
    };
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('sendMessage')
  async sendMessage(
    @MessageBody()
    data: SendMessagePayload,

    @ConnectedSocket()
    socket: AuthenticatedSocket,
  ) {
    const userId = socket.user.id;

    await this.chatService.checkRoomAccess(data.roomId, userId);

    const message = await this.chatService.createMessage({
      roomId: data.roomId,
      senderId: userId,
      text: data.text,
    });

    this.server.to(data.roomId.toString()).emit('newMessage', message);

    return message;
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('getMessages')
  async getMessages(
    @MessageBody() roomId: number,

    @ConnectedSocket()
    socket: AuthenticatedSocket,
  ) {
    const userId = socket.user.id;

    await this.chatService.checkRoomAccess(roomId, userId);

    return this.chatService.getMessages(roomId);
  }
}
