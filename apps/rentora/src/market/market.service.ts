import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';

import {
  Property,
} from '@app/common-rentora/database/entity';
import { PropertyPriceHistory } from '@app/common-rentora/database/entity/price-history';
import {
  PropertyPublishing,
  PropertyStatus,
  PropertyCurrency,
  propertyListing,
} from '@app/common-rentora/enums';

import { MarketOperation, MarketPulseDto } from './dto/market-pulse.dto';

type SummaryRow = { count: string; median: string | null };
type GroupRow = { key: string; count: string; median?: string | null };
type TrendRow = { bucket: string; median: string | null; count: string };

@Injectable()
export class MarketService {
  constructor(
    @InjectRepository(Property)
    private readonly propertyRepository: Repository<Property>,
    @InjectRepository(PropertyPriceHistory)
    private readonly historyRepository: Repository<PropertyPriceHistory>,
  ) {}

  async getPulse(dto: MarketPulseDto) {
    dto.operation ??= MarketOperation.SALE;
    dto.currency ??= PropertyCurrency.DOLLAR;
    dto.period ??= 90;

    const summaryQuery = this.basePropertyQuery(dto)
      .select('COUNT(property.id)', 'count')
      .addSelect(
        'PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY property.price / NULLIF(property.area, 0))',
        'median',
      );

    const compositionQuery = this.basePropertyQuery(dto)
      .select('property.category', 'key')
      .addSelect('COUNT(property.id)', 'count')
      .groupBy('property.category')
      .orderBy('COUNT(property.id)', 'DESC');

    const cityQuery = this.basePropertyQuery({ ...dto, city: undefined })
      .select('property.city', 'key')
      .addSelect('COUNT(property.id)', 'count')
      .addSelect(
        'PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY property.price / NULLIF(property.area, 0))',
        'median',
      )
      .groupBy('property.city')
      .orderBy('COUNT(property.id)', 'DESC')
      .limit(8);

    const optionsQuery = this.basePropertyQuery({
      ...dto,
      city: undefined,
      category: undefined,
    })
      .select('property.city', 'city')
      .addSelect('property.category', 'category')
      .groupBy('property.city')
      .addGroupBy('property.category');

    const historyQuery = this.baseHistoryQuery(dto)
      .select(this.historyBucket(dto.period), 'bucket')
      .addSelect(
        'PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY history.price::numeric / NULLIF(property.area, 0))',
        'median',
      )
      .addSelect('COUNT(history.id)', 'count')
      .andWhere("history.created_at >= NOW() - (:period || ' days')::interval", {
        period: dto.period,
      })
      .groupBy('bucket')
      .orderBy('bucket', 'ASC');

    const [summary, composition, cities, options, trend] = await Promise.all([
      summaryQuery.getRawOne<SummaryRow>(),
      compositionQuery.getRawMany<GroupRow>(),
      cityQuery.getRawMany<GroupRow>(),
      optionsQuery.getRawMany<{ city: string; category: string }>(),
      historyQuery.getRawMany<TrendRow>(),
    ]);

    const trendPoints = trend
      .filter((row) => row.median !== null)
      .map((row) => ({
        date: row.bucket,
        medianPricePerSquareMeter: Number(row.median),
        sampleSize: Number(row.count),
      }));

    const priceChangePercent =
      trendPoints.length >= 2 && trendPoints[0].medianPricePerSquareMeter > 0
        ? ((trendPoints.at(-1)!.medianPricePerSquareMeter -
            trendPoints[0].medianPricePerSquareMeter) /
            trendPoints[0].medianPricePerSquareMeter) *
          100
        : null;

    return {
      filters: {
        operation: dto.operation,
        currency: dto.currency,
        city: dto.city ?? null,
        category: dto.category ?? null,
        period: dto.period,
      },
      summary: {
        activeListings: Number(summary?.count ?? 0),
        medianPricePerSquareMeter:
          summary?.median === null || summary?.median === undefined
            ? null
            : Number(summary.median),
        priceChangePercent,
      },
      trend: trendPoints,
      composition: composition.map((row) => ({
        category: row.key,
        count: Number(row.count),
      })),
      cities: cities.map((row) => ({
        city: row.key,
        count: Number(row.count),
        medianPricePerSquareMeter:
          row.median === null || row.median === undefined
            ? null
            : Number(row.median),
      })),
      available: {
        cities: [...new Set(options.map((row) => row.city))].sort(),
        categories: [...new Set(options.map((row) => row.category))].sort(),
      },
      historicalDataAvailable: trendPoints.length >= 2,
    };
  }

  private basePropertyQuery(dto: MarketPulseDto) {
    return this.applyPropertyFilters(
      this.propertyRepository.createQueryBuilder('property'),
      dto,
    );
  }

  private baseHistoryQuery(dto: MarketPulseDto) {
    const query = this.historyRepository
      .createQueryBuilder('history')
      .innerJoin('history.property', 'property');

    this.applyCommonFilters(query, dto);
    return query.andWhere('history.currency = :historyCurrency', {
      historyCurrency: dto.currency,
    });
  }

  private applyPropertyFilters(
    query: SelectQueryBuilder<Property>,
    dto: MarketPulseDto,
  ) {
    this.applyCommonFilters(query, dto);
    return query;
  }

  private applyCommonFilters<T extends Property | PropertyPriceHistory>(
    query: SelectQueryBuilder<T>,
    dto: MarketPulseDto,
  ) {
    query
      .where('property.status = :status', { status: PropertyStatus.ACTIVE })
      .andWhere('property.publishing = :publishing', {
        publishing: PropertyPublishing.ACTIVE,
      })
      .andWhere('property.currency = :currency', { currency: dto.currency })
      .andWhere('property.price > 0')
      .andWhere('property.area > 0');

    if (dto.operation === MarketOperation.SALE) {
      query.andWhere('property.listing = :listing', {
        listing: propertyListing.SALE,
      });
    } else {
      query.andWhere('property.listing IN (:...listings)', {
        listings: [
          propertyListing.RENT_LONG_TERM,
          propertyListing.RENT_SHORT_TERM,
        ],
      });
    }

    if (dto.city) query.andWhere('property.city = :city', { city: dto.city });
    if (dto.category) {
      query.andWhere('property.category = :category', {
        category: dto.category,
      });
    }

    return query;
  }

  private historyBucket(period: number) {
    return period <= 30
      ? "DATE_TRUNC('day', history.created_at)"
      : "DATE_TRUNC('week', history.created_at)";
  }
}
