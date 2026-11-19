import {
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nContext, I18nService } from 'nestjs-i18n';
import OpenAI from 'openai';

import { Property } from '@app/common-rentora/database/entity';
import { SearchPropertiesArgs } from '@app/common-rentora/interfaces/ai-search-property-interface';
import { RedisService } from '@app/common-rentora/redis/redis.service';

import {
  RENTORA_AI_INSTRUCTIONS,
  RENTORA_AI_SCOPE_INSTRUCTIONS,
} from './instruction/instructions';
import { AiChatDto } from './dto/ai-chat-dto';
import { SEARCH_PROPERTIES_TOOL } from './tools/property-search.tool';

import { SearchService } from '../search/search.service';
import { SearchDto } from '../search/dto/search.dto';

type AiQuota = {
  limit: number;
  remaining: number;
  resetAt: string;
};

type StoredConversation = {
  userId: number;
  turns: number;
};

@Injectable()
export class AiService {
  private readonly openai: OpenAI;
  private readonly model: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly searchService: SearchService,
    private readonly redisService: RedisService,
    private readonly i18n: I18nService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.getOrThrow<string>('OPENAI_API_KEY'),
      timeout: this.numberConfig('AI_TIMEOUT_MS', 15_000),
      maxRetries: 1,
    });
    this.model = this.configService.getOrThrow<string>('OPENAI_MODEL');
  }

  async chat(userId: number, dto: AiChatDto) {
    const quota = await this.consumeQuota(userId);
    const conversation = await this.resolveConversation(
      userId,
      dto.previousResponseId,
    );
    const scopeResponse = await this.openai.responses.create({
      model: this.model,
      instructions: RENTORA_AI_SCOPE_INSTRUCTIONS,
      input: conversation
        ? `ACTIVE_RENTORA_CONVERSATION\n${dto.message}`
        : dto.message,
      max_output_tokens: 16,
    });

    if (scopeResponse.output_text.trim().toUpperCase() !== 'IN_SCOPE') {
      return {
        message: this.t('ai.OFF_TOPIC'),
        properties: [],
        total: 0,
        quota,
      };
    }

    const response = await this.openai.responses.create({
      model: this.model,
      instructions: RENTORA_AI_INSTRUCTIONS,
      input: dto.message,
      ...(conversation && dto.previousResponseId
        ? { previous_response_id: dto.previousResponseId }
        : {}),
      tools: [SEARCH_PROPERTIES_TOOL],
      parallel_tool_calls: false,
      max_output_tokens: this.numberConfig('AI_MAX_OUTPUT_TOKENS', 450),
    });
    const functionCall = response.output.find(
      (item) => item.type === 'function_call',
    );

    if (!functionCall) {
      await this.rememberConversation(
        userId,
        response.id,
        (conversation?.turns ?? 0) + 1,
      );
      return {
        message: this.limitResponse(response.output_text),
        properties: [],
        total: 0,
        responseId: response.id,
        quota,
      };
    }

    if (functionCall.name !== 'search_properties') {
      return {
        message: this.t('ai.UNSUPPORTED_TOOL'),
        properties: [],
        total: 0,
        quota,
      };
    }

    const args = JSON.parse(functionCall.arguments) as SearchPropertiesArgs;
    const searchDto = this.mapAiArgsToSearchDto(args);
    const properties = await this.searchService.searchProperties(searchDto);
    const aiProperties = properties
      .slice(0, 10)
      .map((property) => this.serializePropertyForAi(property));
    const finalResponse = await this.openai.responses.create({
      model: this.model,
      instructions: RENTORA_AI_INSTRUCTIONS,
      previous_response_id: response.id,
      tools: [SEARCH_PROPERTIES_TOOL],
      parallel_tool_calls: false,
      max_output_tokens: this.numberConfig('AI_MAX_OUTPUT_TOKENS', 450),
      input: [
        {
          type: 'function_call_output',
          call_id: functionCall.call_id,
          output: JSON.stringify({
            total: properties.length,
            returned: aiProperties.length,
            filters: args,
            properties: aiProperties,
          }),
        },
      ],
    });
    await this.rememberConversation(
      userId,
      finalResponse.id,
      (conversation?.turns ?? 0) + 1,
    );

    return {
      message: this.limitResponse(finalResponse.output_text),
      properties: aiProperties,
      total: properties.length,
      responseId: finalResponse.id,
      quota,
    };
  }

  private async consumeQuota(userId: number): Promise<AiQuota> {
    try {
      const rateLimit = this.numberConfig('AI_RATE_LIMIT', 6);
      const rateWindow = this.numberConfig('AI_RATE_WINDOW_SECONDS', 60);
      const rate = await this.redisService.incrementWithExpiry(
        `ai:rate:${userId}`,
        rateWindow,
      );
      if (rate.count > rateLimit) {
        this.throwLimit('AI_RATE_LIMIT', rateLimit, rate.ttlSeconds);
      }

      const dailyLimit = this.numberConfig('AI_DAILY_LIMIT', 20);
      const day = this.armeniaDay();
      const daily = await this.redisService.incrementWithExpiry(
        `ai:daily:${day.key}:${userId}`,
        day.ttlSeconds,
      );
      if (daily.count > dailyLimit) {
        this.throwLimit('AI_DAILY_LIMIT', dailyLimit, daily.ttlSeconds);
      }

      return {
        limit: dailyLimit,
        remaining: Math.max(0, dailyLimit - daily.count),
        resetAt: new Date(Date.now() + daily.ttlSeconds * 1000).toISOString(),
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException(
        this.t('ai.TEMPORARILY_UNAVAILABLE'),
      );
    }
  }

  private throwLimit(code: string, limit: number, ttlSeconds: number): never {
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code,
        message: this.t(`ai.${code}`),
        limit,
        remaining: 0,
        resetAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        retryAfterSeconds: ttlSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private armeniaDay(): { key: string; ttlSeconds: number } {
    const offsetMs = 4 * 60 * 60 * 1000;
    const now = Date.now();
    const local = new Date(now + offsetMs);
    const key = local.toISOString().slice(0, 10);
    const nextLocalMidnightUtc = Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() + 1,
    );
    return {
      key,
      ttlSeconds: Math.max(
        1,
        Math.ceil((nextLocalMidnightUtc - offsetMs - now) / 1000),
      ),
    };
  }

  private async resolveConversation(
    userId: number,
    responseId?: string,
  ): Promise<StoredConversation | null> {
    if (!responseId) return null;
    const stored = await this.redisService.get(this.responseKey(responseId));
    if (!stored) return null;
    const [storedUserId, turns] = stored.split(':').map(Number);
    const maxTurns = this.numberConfig('AI_MAX_HISTORY_TURNS', 8);
    if (
      storedUserId !== userId ||
      !Number.isFinite(turns) ||
      turns >= maxTurns
    ) {
      return null;
    }
    return { userId: storedUserId, turns };
  }

  private async rememberConversation(
    userId: number,
    responseId: string,
    turns: number,
  ): Promise<void> {
    await this.redisService.set(
      this.responseKey(responseId),
      `${userId}:${turns}`,
      this.numberConfig('AI_HISTORY_TTL_SECONDS', 86_400),
    );
  }

  private responseKey(responseId: string): string {
    return `ai:response:${encodeURIComponent(responseId)}`;
  }

  private limitResponse(value: string): string {
    const maxCharacters = this.numberConfig(
      'AI_MAX_RESPONSE_CHARACTERS',
      4_000,
    );
    return value.length > maxCharacters
      ? `${value.slice(0, maxCharacters).trimEnd()}…`
      : value;
  }

  private numberConfig(key: string, fallback: number): number {
    const configured = Number(this.configService.get(key));
    return Number.isFinite(configured) && configured > 0
      ? Math.floor(configured)
      : fallback;
  }

  private t(key: string): string {
    return this.i18n.t(key, {
      lang: I18nContext.current()?.lang || 'en',
    });
  }

  private mapAiArgsToSearchDto(args: SearchPropertiesArgs): SearchDto {
    const dto = new SearchDto();
    const filters = Object.fromEntries(
      Object.entries(args).filter(([, value]) => value !== null),
    );
    Object.assign(dto, filters);
    return dto;
  }

  private serializePropertyForAi(property: Property) {
    return {
      id: property.id,
      title: property.title,
      description: property.description,
      city: property.city,
      address: property.address,
      category: property.category,
      listing: property.listing,
      price: property.price,
      currency: property.currency,
      rooms: property.rooms,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      area: property.area,
      floor: property.floor,
      totalFloors: property.totalFloors,
      constructionYear: property.constructionYear,
      condition: property.condition,
      buildingType: property.buildingType,
      features: property.features,
      image: property.images?.[0]?.url ?? null,
    };
  }
}
