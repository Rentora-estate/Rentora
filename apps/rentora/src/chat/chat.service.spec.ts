/// <reference types="jest" />

import { ForbiddenException } from '@nestjs/common';

jest.mock('../analytic/analytic.service', () => ({
  AnalyticService: class AnalyticService {},
}));

import { ChatService } from './chat.service';

describe('ChatService access isolation', () => {
  const messageRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
  };
  const chatRoomRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
  const propertyRepository = { findOne: jest.fn() };
  const i18n = { t: jest.fn((key: string) => key) };
  const analyticService = { addChat: jest.fn() };

  const service = new ChatService(
    messageRepository as never,
    chatRoomRepository as never,
    propertyRepository as never,
    i18n as never,
    analyticService as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads only rooms where the current user is owner or client', async () => {
    chatRoomRepository.find.mockResolvedValue([]);

    await service.getUserRooms(17);

    expect(chatRoomRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: [{ owner: { id: 17 } }, { client: { id: 17 } }],
      }),
    );
  });

  it('allows a room participant to read message history', async () => {
    chatRoomRepository.findOne.mockResolvedValue({
      owner: { id: 17 },
      client: { id: 23 },
    });

    await expect(service.checkRoomAccess(5, 23)).resolves.toBe(true);
  });

  it('denies message history to a user outside the room', async () => {
    chatRoomRepository.findOne.mockResolvedValue({
      owner: { id: 17 },
      client: { id: 23 },
    });

    await expect(service.checkRoomAccess(5, 99)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
