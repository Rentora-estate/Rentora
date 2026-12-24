import {
  OnModuleInit,
  OnModuleDestroy,
  UseGuards,
} from '@nestjs/common';

import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WsException,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { Server, Socket } from 'socket.io';

import { WsAuthGuard } from '@app/common-rentora/guard';
import type { AuthenticatedSocket } from '@app/common-rentora/interfaces';
import { RedisService } from '@app/common-rentora/redis/redis.service';

import { ChatService } from './chat.service';
interface SendMessagePayload {
  roomId: number;
  text: string;
}



const PRIVATE_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function validatedRoomId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new WsException('Invalid room id');
  }

  return value;
}

function validatedMessageText(value: unknown): string {
  if (typeof value !== 'string') {
    throw new WsException('Message text is required');
  }

  const text = value.trim();
  if (!text || text.length > 2000) {
    throw new WsException('Message must contain between 1 and 2000 characters');
  }

  return text;
}


function isAllowedSocketOrigin(
  origin: string | undefined,
): boolean {
  const production =
    process.env.NODE_ENV === 'production';

  const configuredOrigins = (
    process.env.CORS_ORIGINS || ''
  )
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && configuredOrigins.includes(origin)) {
    return true;
  }

  // Local development only.
  if (!production) {
    if (!origin) {
      return true;
    }

    return PRIVATE_LAN_ORIGIN_REGEX.test(origin);
  }

  // Production: only explicitly configured origins.
  return false;
}



@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      callback: (
        err: Error | null,
        allow?: boolean,
      ) => void,
    ) => {
      if (isAllowedSocketOrigin(origin)) {
        callback(null, true);
        return;
      }

      callback(
        new Error('WebSocket origin not allowed'),
        false,
      );
    },
    credentials: true,
  },

  allowRequest: (req, callback) => {
    const origin = req.headers.origin;

    callback(
      null,
      isAllowedSocketOrigin(origin),
    );
  },

  maxHttpBufferSize: 16 * 1024,

  transports: ['websocket', 'polling'],
})

export class ChatGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly chatService: ChatService,
    private readonly wsAuthGuard: WsAuthGuard,
    private readonly redisService: RedisService,

  ) { }


  private unsubscribeAuthEvents?: () => Promise<void>;

  async onModuleInit(): Promise<void> {
    this.unsubscribeAuthEvents =
      await this.redisService.subscribeAuthEvents(
        (message) => {
          this.handleAuthRevocation(message);
        },
      );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.unsubscribeAuthEvents) {
      await this.unsubscribeAuthEvents();
    }
  }

  private handleAuthRevocation(
    message: string,
  ): void {
    let event: unknown;

    try {
      event = JSON.parse(message);
    } catch {
      return;
    }

    if (
      !event ||
      typeof event !== 'object' ||
      !('type' in event)
    ) {
      return;
    }

    const payload = event as Record<string, unknown>;

    for (const socket of this.server.sockets.sockets.values()) {
      const userId: unknown =
        socket.data.authUserId;

      const jti: unknown =
        socket.data.authJti;

      const revokeToken =
        payload.type === 'logout' &&
        typeof payload.jti === 'string' &&
        jti === payload.jti;

      const revokeUser =
        (payload.type === 'block' ||
          payload.type === 'revoke-all') &&
        typeof payload.userId === 'number' &&
        userId === payload.userId;

      if (revokeToken || revokeUser) {
        socket.emit('sessionRevoked', {
          reason: 'Session revoked',
        });

        socket.disconnect(true);
      }
    }
  }



  async handleConnection(
    socket: AuthenticatedSocket,
  ): Promise<void> {
    try {
      // Reject unauthorized connections before
      // allowing the socket to use the messenger.
      await this.wsAuthGuard.authenticate(socket);
      await socket.join(`user:${socket.user.id}`);
    } catch {
      socket.emit('authError', {
        message: 'Authentication required',
      });

      socket.disconnect(true);
    }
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
    await this.wsAuthGuard.checkEventRateLimit(
      userId,
      'joinRoom',
      30,
      10,
    );
    const validatedId = validatedRoomId(roomId);

    await this.chatService.checkRoomAccess(validatedId, userId);

    await socket.join(validatedId.toString());

    console.log(`User ${userId} joined room ${validatedId}`);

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
    await this.wsAuthGuard.checkEventRateLimit(
      userId,
      'sendMessage',
      20,
      10,
    );

    const roomId = validatedRoomId(data?.roomId);
    const text = validatedMessageText(data?.text);

    await this.chatService.checkRoomAccess(roomId, userId);

    const message = await this.chatService.createMessage({
      roomId,
      senderId: userId,
      text,
    });

    this.server.to(roomId.toString()).emit('newMessage', message);
    const participants = await this.chatService.getRoomParticipantIds(roomId);
    participants.forEach((participantId) => {
      this.server.to(`user:${participantId}`).emit('newMessage', message);
    });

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
    await this.wsAuthGuard.checkEventRateLimit(
      userId,
      'getMessages',
      10,
      10,
    );
    const validatedId = validatedRoomId(roomId);

    await this.chatService.checkRoomAccess(validatedId, userId);

    return this.chatService.getMessages(validatedId);
  }
}
