import { HttpException } from '@nestjs/common';

import { RedisService } from '@app/common-rentora/redis/redis.service';

import { AiService } from './ai.service';

describe('AiService', () => {
  const values: Record<string, string | number> = {
    OPENAI_API_KEY: 'test-key',
    OPENAI_MODEL: 'test-model',
    AI_DAILY_LIMIT: 20,
    AI_RATE_LIMIT: 6,
    AI_RATE_WINDOW_SECONDS: 60,
    AI_MAX_HISTORY_TURNS: 8,
  };
  const config = {
    getOrThrow: jest.fn((key: string) => values[key]),
    get: jest.fn((key: string) => values[key]),
  };
  const search = {
    searchProperties: jest.fn().mockResolvedValue([]),
  };
  const redis = {
    incrementWithExpiry: jest
      .fn()
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 60 })
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 3600 }),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
  };
  const i18n = {
    t: jest.fn((key: string) => key),
  };

  const createService = () =>
    new AiService(
      config as never,
      search as never,
      redis as never,
      i18n as never,
    );

  const openAiCreate = (service: AiService) => {
    const openai = Reflect.get(service, 'openai') as {
      responses: { create: jest.Mock };
    };
    openai.responses.create = jest.fn();
    return openai.responses.create;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    redis.incrementWithExpiry
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 60 })
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 3600 });
    redis.get.mockResolvedValue(null);
  });

  it('politely refuses an unrelated request without running property search', async () => {
    const service = createService();
    const create = openAiCreate(service);
    create.mockResolvedValue({
      id: 'scope-1',
      output: [],
      output_text: 'OUT_OF_SCOPE',
    });

    const result = await service.chat(7, {
      message: 'Explain the sine formula',
    });

    expect(result).toEqual(
      expect.objectContaining({
        message: 'ai.OFF_TOPIC',
        properties: [],
        total: 0,
        quota: expect.objectContaining({ limit: 20, remaining: 19 }),
      }),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(search.searchProperties).not.toHaveBeenCalled();
  });

  it('keeps real-estate calculations in scope', async () => {
    const service = createService();
    const create = openAiCreate(service);
    create
      .mockResolvedValueOnce({
        id: 'scope-2',
        output: [],
        output_text: 'IN_SCOPE',
      })
      .mockResolvedValueOnce({
        id: 'answer-2',
        output: [],
        output_text: 'The price is $1,500 per m².',
      });

    const result = await service.chat(7, {
      message: 'What is the price per m² for a $120,000 80 m² apartment?',
    });

    expect(result.message).toBe('The price is $1,500 per m².');
    expect(redis.set).toHaveBeenCalledWith(
      'ai:response:answer-2',
      '7:1',
      86_400,
    );
  });

  it('returns a structured 429 after the atomic daily limit is exhausted', async () => {
    redis.incrementWithExpiry
      .mockReset()
      .mockResolvedValueOnce({ count: 1, ttlSeconds: 60 })
      .mockResolvedValueOnce({ count: 21, ttlSeconds: 900 });
    const service = createService();

    await expect(
      service.chat(7, { message: 'Find a home in Yerevan' }),
    ).rejects.toMatchObject({
      status: 429,
      response: expect.objectContaining({
        code: 'AI_DAILY_LIMIT',
        remaining: 0,
        retryAfterSeconds: 900,
      }),
    } satisfies Partial<HttpException>);
  });

  it('returns a short-window 429 before spending daily quota', async () => {
    redis.incrementWithExpiry
      .mockReset()
      .mockResolvedValueOnce({ count: 7, ttlSeconds: 18 });
    const service = createService();

    await expect(
      service.chat(7, { message: 'Find a home in Gyumri' }),
    ).rejects.toMatchObject({
      status: 429,
      response: expect.objectContaining({
        code: 'AI_RATE_LIMIT',
        retryAfterSeconds: 18,
      }),
    } satisfies Partial<HttpException>);
    expect(redis.incrementWithExpiry).toHaveBeenCalledTimes(1);
  });

  it('does not accept another user’s previous response id', async () => {
    redis.get.mockResolvedValue('99:1');
    const service = createService();
    const create = openAiCreate(service);
    create
      .mockResolvedValueOnce({
        id: 'scope-3',
        output: [],
        output_text: 'IN_SCOPE',
      })
      .mockResolvedValueOnce({
        id: 'answer-3',
        output: [],
        output_text: 'Here is the answer.',
      });

    await service.chat(7, {
      message: 'Only apartments',
      previousResponseId: 'foreign-response',
    });

    expect(create.mock.calls[1][0]).not.toHaveProperty(
      'previous_response_id',
    );
  });
});

describe('RedisService atomic counters', () => {
  it('increments and assigns the first expiry in one Lua operation', async () => {
    const evalMock = jest.fn().mockResolvedValue([3, 42]);
    const service = Object.create(RedisService.prototype) as RedisService;
    Object.defineProperty(service, 'redis', {
      value: { eval: evalMock },
    });

    await expect(service.incrementWithExpiry('ai:test', 60)).resolves.toEqual({
      count: 3,
      ttlSeconds: 42,
    });
    expect(evalMock).toHaveBeenCalledWith(
      expect.stringContaining("redis.call('INCR', KEYS[1])"),
      1,
      'ai:test',
      60,
    );
    expect(evalMock.mock.calls[0][0]).toContain(
      "redis.call('EXPIRE', KEYS[1], ARGV[1])",
    );
  });
});
