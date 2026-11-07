import {
  ChatRoom,
  Favorites,
  Property,
  PropertyAnalytic,
  PropertyViews,
} from '@app/common-rentora';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { MoreThanOrEqual, Repository } from 'typeorm';

import { SubscriptionService } from '../subscription/subscription.service';

const WEEKDAY_NAMES = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

export interface DailyChartPoint {
  date: string;
  dayOfWeek: string;
  views: number;
  favorites: number;
  chats: number;
}

@Injectable()
export class AnalyticService {
  constructor(
    @InjectRepository(Property)
    private readonly propertyRepo: Repository<Property>,

    @InjectRepository(PropertyViews)
    private readonly propertyViewsRepo: Repository<PropertyViews>,

    @InjectRepository(PropertyAnalytic)
    private readonly propertyAnalyticRepo: Repository<PropertyAnalytic>,

    @InjectRepository(Favorites)
    private readonly favoritesRepo: Repository<Favorites>,

    @InjectRepository(ChatRoom)
    private readonly chatRoomRepo: Repository<ChatRoom>,

    private readonly subscriptionService: SubscriptionService,
  ) {}

  // =====================================================
  // ACCESS & PREMIUM GUARD
  // =====================================================

  private async checkAnalyticsAccess(
    userId: number,
    propertyId: number,
  ): Promise<Property> {
    const property = await this.propertyRepo.findOne({
      where: {
        id: propertyId,
        owner: {
          id: userId,
        },
      },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    const config = await this.subscriptionService.getUserConfig(userId);

    if (!config.advancedAnalytics) {
      throw new ForbiddenException(
        'Advanced analytics is available only for PLUS and PRO plans',
      );
    }

    return property;
  }

  // =====================================================
  // DATE HELPERS
  // =====================================================

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private normalizeDateKey(raw: unknown): string {
    if (raw instanceof Date) {
      return this.formatDate(raw);
    }

    const str = String(raw ?? '').trim();

    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.slice(0, 10);
    }

    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      return this.formatDate(parsed);
    }

    return str;
  }

  private getToday(): string {
    return this.formatDate(new Date());
  }

  private getWeekdayLabel(date: Date): string {
    return WEEKDAY_NAMES[date.getDay()] ?? 'Mon';
  }

  // =====================================================
  // DAILY ANALYTIC RECORDING
  // =====================================================

  private async createTodayAnalytic(propertyId: number) {
    const property = await this.propertyRepo.findOne({
      where: {
        id: propertyId,
      },
    });

    if (!property) {
      throw new BadRequestException('Property not found');
    }

    const today = this.getToday();

    let analytic = await this.propertyAnalyticRepo.findOne({
      where: {
        property: {
          id: propertyId,
        },
        date: today,
      },
    });

    if (!analytic) {
      analytic = this.propertyAnalyticRepo.create({
        property,
        date: today,
        favoritesAdded: 0,
        chatsStarted: 0,
      });

      await this.propertyAnalyticRepo.save(analytic);
    }

    return analytic;
  }

  async addFavorite(propertyId: number): Promise<void> {
    const analytic = await this.createTodayAnalytic(propertyId);

    await this.propertyAnalyticRepo.increment(
      {
        id: analytic.id,
      },
      'favoritesAdded',
      1,
    );
  }

  async addChat(propertyId: number): Promise<void> {
    const analytic = await this.createTodayAnalytic(propertyId);

    await this.propertyAnalyticRepo.increment(
      {
        id: analytic.id,
      },
      'chatsStarted',
      1,
    );
  }

  // =====================================================
  // VIEWS METRICS
  // =====================================================

  private async getViews(property: Property) {
    const propertyId = property.id;
    const now = new Date();

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const week = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const month = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 29,
    );

    const [todayViews, weekViews, monthViews, totalLoggedViews] =
      await Promise.all([
        this.propertyViewsRepo.count({
          where: {
            property: { id: propertyId },
            createdAt: MoreThanOrEqual(today),
          },
        }),
        this.propertyViewsRepo.count({
          where: {
            property: { id: propertyId },
            createdAt: MoreThanOrEqual(week),
          },
        }),
        this.propertyViewsRepo.count({
          where: {
            property: { id: propertyId },
            createdAt: MoreThanOrEqual(month),
          },
        }),
        this.propertyViewsRepo.count({
          where: {
            property: { id: propertyId },
          },
        }),
      ]);

    const total = Math.max(property.view ?? 0, totalLoggedViews, monthViews);

    return {
      today: todayViews,
      week: weekViews,
      month: monthViews,
      total,
    };
  }

  // =====================================================
  // DAILY CHART (7 DAYS & 30 DAYS)
  // =====================================================

  private async getDailyChart(
    propertyId: number,
    days: number = 7,
  ): Promise<DailyChartPoint[]> {
    if (days < 1 || days > 365) {
      throw new BadRequestException('Days must be between 1 and 365');
    }

    const fromDate = new Date();
    fromDate.setHours(0, 0, 0, 0);
    fromDate.setDate(fromDate.getDate() - (days - 1));

    const fromDateString = this.formatDate(fromDate);

    const [rawViews, rawAnalytics, rawFavorites, rawChats] = await Promise.all([
      this.propertyViewsRepo
        .createQueryBuilder('view')
        .innerJoin('view.property', 'property')
        .select("TO_CHAR(view.createdAt, 'YYYY-MM-DD')", 'date')
        .addSelect('COUNT(view.id)', 'views')
        .where('property.id = :propertyId', { propertyId })
        .andWhere('view.createdAt >= :fromDate', { fromDate })
        .groupBy("TO_CHAR(view.createdAt, 'YYYY-MM-DD')")
        .orderBy("TO_CHAR(view.createdAt, 'YYYY-MM-DD')", 'ASC')
        .getRawMany<{ date: string; views: string }>(),

      this.propertyAnalyticRepo
        .createQueryBuilder('analytic')
        .innerJoin('analytic.property', 'property')
        .select('analytic.date', 'date')
        .addSelect('COALESCE(SUM(analytic.favoritesAdded), 0)', 'favorites')
        .addSelect('COALESCE(SUM(analytic.chatsStarted), 0)', 'chats')
        .where('property.id = :propertyId', { propertyId })
        .andWhere('analytic.date >= :fromDateString', { fromDateString })
        .groupBy('analytic.date')
        .orderBy('analytic.date', 'ASC')
        .getRawMany<{
          date: string | Date;
          favorites: string;
          chats: string;
        }>(),

      this.favoritesRepo
        .createQueryBuilder('fav')
        .innerJoin('fav.property', 'property')
        .select("TO_CHAR(fav.createdAt, 'YYYY-MM-DD')", 'date')
        .addSelect('COUNT(fav.id)', 'favorites')
        .where('property.id = :propertyId', { propertyId })
        .andWhere('fav.createdAt >= :fromDate', { fromDate })
        .groupBy("TO_CHAR(fav.createdAt, 'YYYY-MM-DD')")
        .getRawMany<{ date: string; favorites: string }>(),

      this.chatRoomRepo
        .createQueryBuilder('room')
        .innerJoin('room.property', 'property')
        .select("TO_CHAR(room.createdAt, 'YYYY-MM-DD')", 'date')
        .addSelect('COUNT(room.id)', 'chats')
        .where('property.id = :propertyId', { propertyId })
        .andWhere('room.createdAt >= :fromDate', { fromDate })
        .groupBy("TO_CHAR(room.createdAt, 'YYYY-MM-DD')")
        .getRawMany<{ date: string; chats: string }>(),
    ]);

    const viewsMap = new Map<string, number>();
    for (const row of rawViews) {
      const key = this.normalizeDateKey(row.date);
      viewsMap.set(key, Number(row.views) || 0);
    }

    const favoritesMap = new Map<string, number>();
    const chatsMap = new Map<string, number>();

    for (const row of rawAnalytics) {
      const key = this.normalizeDateKey(row.date);
      favoritesMap.set(key, Number(row.favorites) || 0);
      chatsMap.set(key, Number(row.chats) || 0);
    }

    for (const row of rawFavorites) {
      const key = this.normalizeDateKey(row.date);
      const current = favoritesMap.get(key) ?? 0;
      favoritesMap.set(key, Math.max(current, Number(row.favorites) || 0));
    }

    for (const row of rawChats) {
      const key = this.normalizeDateKey(row.date);
      const current = chatsMap.get(key) ?? 0;
      chatsMap.set(key, Math.max(current, Number(row.chats) || 0));
    }

    const chart: DailyChartPoint[] = [];

    for (let i = 0; i < days; i++) {
      const date = new Date(fromDate);
      date.setDate(fromDate.getDate() + i);

      const formattedDate = this.formatDate(date);

      chart.push({
        date: formattedDate,
        dayOfWeek: this.getWeekdayLabel(date),
        views: viewsMap.get(formattedDate) ?? 0,
        favorites: favoritesMap.get(formattedDate) ?? 0,
        chats: chatsMap.get(formattedDate) ?? 0,
      });
    }

    return chart;
  }

  // =====================================================
  // ANALYTIC PERIODS (FAVORITES & CHATS)
  // =====================================================

  private async getAnalyticPeriod(
    propertyId: number,
    fromDateString?: string,
    fromDateObj?: Date,
  ) {
    const analyticQuery = this.propertyAnalyticRepo
      .createQueryBuilder('analytic')
      .innerJoin('analytic.property', 'property')
      .select('COALESCE(SUM(analytic.favoritesAdded), 0)', 'favorites')
      .addSelect('COALESCE(SUM(analytic.chatsStarted), 0)', 'chats')
      .where('property.id = :propertyId', { propertyId });

    if (fromDateString) {
      analyticQuery.andWhere('analytic.date >= :fromDateString', {
        fromDateString,
      });
    }

    const [analyticResult, directFavoritesCount, directChatsCount] =
      await Promise.all([
        analyticQuery.getRawOne<{
          favorites: string;
          chats: string;
        }>(),
        this.favoritesRepo.count({
          where: {
            property: { id: propertyId },
            ...(fromDateObj ? { createdAt: MoreThanOrEqual(fromDateObj) } : {}),
          },
        }),
        this.chatRoomRepo.count({
          where: {
            property: { id: propertyId },
            ...(fromDateObj ? { createdAt: MoreThanOrEqual(fromDateObj) } : {}),
          },
        }),
      ]);

    return {
      favorites: Math.max(
        Number(analyticResult?.favorites ?? 0),
        directFavoritesCount,
      ),
      chats: Math.max(Number(analyticResult?.chats ?? 0), directChatsCount),
    };
  }

  private async getActivities(propertyId: number) {
    const now = new Date();

    const todayObj = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekObj = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
    );
    const monthObj = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 29,
    );

    const todayStr = this.formatDate(todayObj);
    const weekStr = this.formatDate(weekObj);
    const monthStr = this.formatDate(monthObj);

    const [todayStats, weekStats, monthStats, totalStats] = await Promise.all([
      this.getAnalyticPeriod(propertyId, todayStr, todayObj),
      this.getAnalyticPeriod(propertyId, weekStr, weekObj),
      this.getAnalyticPeriod(propertyId, monthStr, monthObj),
      this.getAnalyticPeriod(propertyId),
    ]);

    return {
      today: todayStats,
      week: weekStats,
      month: monthStats,
      total: totalStats,
    };
  }

  // =====================================================
  // CONVERSION & MARKET INSIGHTS
  // =====================================================

  private calculateRate(value: number, views: number): number {
    if (!views || views <= 0) {
      return 0;
    }

    return Number(Math.min(100, (value / views) * 100).toFixed(2));
  }

  private async getMarketInsights(
    property: Property,
    chart30d: DailyChartPoint[],
    totalConversion: { favorite: number; chat: number },
  ) {
    // Aggregate weekday activity from the 30-day series
    const weekdayTotals = new Map<string, number>();
    for (const dayName of WEEKDAY_NAMES) {
      weekdayTotals.set(dayName, 0);
    }

    for (const point of chart30d) {
      const score = point.views + point.favorites * 2 + point.chats * 3;
      weekdayTotals.set(
        point.dayOfWeek,
        (weekdayTotals.get(point.dayOfWeek) ?? 0) + score,
      );
    }

    const sortedWeekdays = Array.from(weekdayTotals.entries())
      .map(([day, score]) => ({ day, score }))
      .sort((a, b) => b.score - a.score);

    const hasActivity = sortedWeekdays.some((item) => item.score > 0);
    const peakDays = hasActivity
      ? sortedWeekdays
          .filter((item) => item.score > 0)
          .slice(0, 2)
          .map((item) => item.day)
      : ['Sat', 'Sun'];

    // City & Armenia market benchmarks
    const cityStats = await this.propertyRepo
      .createQueryBuilder('p')
      .leftJoin('p.favorites', 'fav')
      .leftJoin('p.chatRooms', 'room')
      .select('COUNT(DISTINCT p.id)', 'listingsCount')
      .addSelect('COALESCE(AVG(p.view), 0)', 'avgViews')
      .addSelect('COUNT(DISTINCT fav.id)', 'totalFavs')
      .addSelect('COUNT(DISTINCT room.id)', 'totalChats')
      .addSelect('COALESCE(SUM(p.view), 0)', 'sumViews')
      .where('p.city = :city', { city: property.city })
      .getRawOne<{
        listingsCount: string;
        avgViews: string;
        totalFavs: string;
        totalChats: string;
        sumViews: string;
      }>();

    const sumViews = Number(cityStats?.sumViews ?? 0);
    const totalFavs = Number(cityStats?.totalFavs ?? 0);
    const totalChats = Number(cityStats?.totalChats ?? 0);

    const cityAvgFavoriteConversion =
      sumViews > 20 ? this.calculateRate(totalFavs, sumViews) : 8.4;
    const cityAvgChatConversion =
      sumViews > 20 ? this.calculateRate(totalChats, sumViews) : 3.2;

    return {
      city: property.city,
      peakDays,
      marketComparison: {
        cityAvgFavoriteConversion,
        cityAvgChatConversion,
        armeniaAvgFavoriteConversion: 9.1,
        armeniaAvgChatConversion: 3.6,
        listingFavoriteConversion: totalConversion.favorite,
        listingChatConversion: totalConversion.chat,
      },
    };
  }

  // =====================================================
  // MAIN ANALYTICS ENDPOINT
  // =====================================================

  async getPropertyAnalytics(propertyId: number, userId: number) {
    const property = await this.checkAnalyticsAccess(userId, propertyId);

    const [views, activities, chart30d] = await Promise.all([
      this.getViews(property),
      this.getActivities(propertyId),
      this.getDailyChart(propertyId, 30),
    ]);

    const chart = chart30d.slice(-7);

    const conversion = {
      today: {
        favorite: this.calculateRate(activities.today.favorites, views.today),
        chat: this.calculateRate(activities.today.chats, views.today),
      },
      week: {
        favorite: this.calculateRate(activities.week.favorites, views.week),
        chat: this.calculateRate(activities.week.chats, views.week),
      },
      month: {
        favorite: this.calculateRate(activities.month.favorites, views.month),
        chat: this.calculateRate(activities.month.chats, views.month),
      },
      total: {
        favorite: this.calculateRate(activities.total.favorites, views.total),
        chat: this.calculateRate(activities.total.chats, views.total),
      },
    };

    const insights = await this.getMarketInsights(
      property,
      chart30d,
      conversion.total,
    );

    return {
      views,

      favorites: {
        today: activities.today.favorites,
        week: activities.week.favorites,
        month: activities.month.favorites,
        total: activities.total.favorites,
      },

      chats: {
        today: activities.today.chats,
        week: activities.week.chats,
        month: activities.month.chats,
        total: activities.total.chats,
      },

      conversion,

      chart,
      chart30d,
      insights,
    };
  }
}
