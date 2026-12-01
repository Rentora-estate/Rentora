export type PropertyCategory =
  | 'apartament'
  | 'house'
  | 'villa'
  | 'land'
  | 'office'
  | 'commercial'
  | 'garage'
  | 'warehouse';

export type Currency = 'dollar' | 'rubli' | 'euro' | 'dram';

export type PropertyListing = 'SALE' | 'RENT_LONG_TERM' | 'RENT_SHORT_TERM';

export type MarketOperation = 'sale' | 'rent';

export interface MarketPulseFilters {
  operation: MarketOperation;
  currency: Currency;
  city?: ArmeniaCity;
  category?: PropertyCategory;
  period: 30 | 90 | 180;
}

export interface MarketPulseResponse {
  filters: {
    operation: MarketOperation;
    currency: Currency;
    city: ArmeniaCity | null;
    category: PropertyCategory | null;
    period: 30 | 90 | 180;
  };
  summary: {
    activeListings: number;
    medianPricePerSquareMeter: number | null;
    priceChangePercent: number | null;
  };
  trend: Array<{
    date: string;
    medianPricePerSquareMeter: number;
    sampleSize: number;
  }>;
  composition: Array<{ category: PropertyCategory; count: number }>;
  cities: Array<{
    city: ArmeniaCity;
    count: number;
    medianPricePerSquareMeter: number | null;
  }>;
  available: {
    cities: ArmeniaCity[];
    categories: PropertyCategory[];
  };
  historicalDataAvailable: boolean;
}

export type PropertyStatus =
  'active' | 'sold' | 'rented' | 'archived' | 'expired';

export type PropertyPublishing = 'ACTIVE' | 'REJECTED' | 'PENDING';

export type ArmeniaCity =
  | 'YEREVAN'
  | 'GYUMRI'
  | 'ARTIK'
  | 'MARALIK'
  | 'VANADZOR'
  | 'SPITAK'
  | 'ALAVERDI'
  | 'STEPANAVAN'
  | 'TASHIR'
  | 'HRAZDAN'
  | 'ABOVYAN'
  | 'CHARRENTSAVAN'
  | 'TSAGHKADZOR'
  | 'BYUREGHAVAN'
  | 'ARTASHAT'
  | 'MASIS'
  | 'VEDI'
  | 'ARMAVIR'
  | 'VAGHARSHAPAT'
  | 'METSAMOR'
  | 'GAVAR'
  | 'SEVAN'
  | 'MARTUNI'
  | 'VARDENIS'
  | 'CHAMBRAK'
  | 'IJEVAN'
  | 'DILIJAN'
  | 'NOYEMBERYAN'
  | 'BERD'
  | 'KAPAN'
  | 'GORIS'
  | 'SISIAN'
  | 'MEGHRI'
  | 'AGARAK'
  | 'YEGHEGNADZOR'
  | 'JERMUK'
  | 'VAYK'
  | 'ASHTARAK'
  | 'APARAN'
  | 'TALIN';

export type AccountStatus = 'ACTIVE' | 'TEMPORARY_BLOCK' | 'PERMANETLY_BLOCK';

export type EmailStatus = 'VERIFIED' | 'NOT_VERIFIED';

export type UserRole = 'user' | 'admin';

export type AdminRole = 'SUPERADMIN' | 'AMDIN';

export type PropertySort =
  'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST' | 'OLDEST' | 'MOST_VIEWED';

export type SubscriptionPlanName = 'FREE' | 'PLUS' | 'PRO';

export type SubscriptionStatus = 'ACTIVE' | 'EXPIRED' | 'CANCELED' | string;

export interface SubscriptionPlan {
  id: number;
  plan: SubscriptionPlanName;
  maxProperties: number;
  advancedAnalytics: boolean;
  monthlyBumps: number;
  prioritySearch: boolean;
  price: number;
}

export interface CurrentSubscription {
  id?: number;
  plan: SubscriptionPlanName;
  status: SubscriptionStatus;
  autoRenew: boolean;
  startedAt: string | null;
  expiresAt: string | null;

  // Current user's remaining boost credits.
  boopsCount?: number;

  config: SubscriptionPlan;
}

export type ReportReason =
  | 'FRAUD'
  | 'INCCORECT_PRICE'
  | 'PROPERTY_ALREADY_SOLD'
  | 'INCORRECT_INFORMATION'
  | 'DUBLICATE'
  | 'OTHER';

export type SupportStatus =
  'OPEN' | 'IN_PROGRESS' | 'WAITING_ADMIN' | 'RESOLVED' | 'CLOSED' | 'CANCELED';

export type SupportTicketType =
  | 'ACCOUNT'
  | 'PROPERTY'
  | 'PAYMENT'
  | 'CHAT'
  | 'TECHNICAL_PROBLEM'
  | 'MODERATION'
  | 'SECURITY'
  | 'FEATURE_REQUEST'
  | 'OTHER';

export type PropertyCondition =
  | 'NEW'
  | 'EXCELLENT'
  | 'GOOD'
  | 'AVERAGE'
  | 'NEEDS_RENOVATION'
  | 'UNDER_CONSTRUCTION';

export type BuildingType =
  'STONE' | 'PANEL' | 'BRICK' | 'MONOLITH' | 'CONCRETE' | 'OTHER';

export type PropertyFeature =
  | 'PARKING'
  | 'UNDERGROUND_PARKING'
  | 'COVERED_PARKING'
  | 'GARAGE'
  | 'EV_CHARGING'
  | 'ELEVATOR'
  | 'FREIGHT_ELEVATOR'
  | 'SECURITY'
  | 'CCTV'
  | 'INTERCOM'
  | 'VIDEO_INTERCOM'
  | 'CONCIERGE'
  | 'GATED_ENTRANCE'
  | 'GATED_YARD'
  | 'ALARM_SYSTEM'
  | 'FIRE_ALARM'
  | 'SMOKE_DETECTOR'
  | 'WHEELCHAIR_ACCESS'
  | 'RAMP'
  | 'BALCONY'
  | 'OPEN_BALCONY'
  | 'CLOSED_BALCONY'
  | 'LOGGIA'
  | 'TERRACE'
  | 'PRIVATE_YARD'
  | 'GARDEN'
  | 'ROOFTOP_ACCESS'
  | 'FURNISHED'
  | 'PARTIALLY_FURNISHED'
  | 'BUILT_IN_FURNITURE'
  | 'BUILT_IN_WARDROBE'
  | 'WALK_IN_CLOSET'
  | 'BUILT_IN_KITCHEN'
  | 'AIR_CONDITIONER'
  | 'FLOOR_HEATING'
  | 'FIREPLACE'
  | 'REFRIGERATOR'
  | 'FREEZER'
  | 'GAS_STOVE'
  | 'ELECTRIC_STOVE'
  | 'INDUCTION_STOVE'
  | 'OVEN'
  | 'MICROWAVE'
  | 'DISHWASHER'
  | 'KITCHEN_HOOD'
  | 'WASHING_MACHINE'
  | 'DRYER'
  | 'HOT_WATER'
  | 'GAS'
  | 'WATER_24_7'
  | 'WATER_TANK'
  | 'WATER_FILTER'
  | 'BACKUP_GENERATOR'
  | 'SOLAR_PANELS'
  | 'INTERNET'
  | 'WIFI'
  | 'FIBER_INTERNET'
  | 'CABLE_TV'
  | 'TV'
  | 'SMART_TV'
  | 'BATHTUB'
  | 'SHOWER'
  | 'SHOWER_CABIN'
  | 'BIDET'
  | 'STORAGE_ROOM'
  | 'BASEMENT'
  | 'PANTRY'
  | 'DOUBLE_GLAZED_WINDOWS'
  | 'PANORAMIC_WINDOWS'
  | 'SOUND_INSULATION'
  | 'THERMAL_INSULATION'
  | 'CITY_VIEW'
  | 'MOUNTAIN_VIEW'
  | 'COURTYARD_VIEW'
  | 'STREET_VIEW'
  | 'PETS_ALLOWED'
  | 'CHILDREN_ALLOWED';

export interface UserImage {
  id: number;
  url: string;
}

export interface Admin {
  id: number;
  name: string;
  gmail: string;
  adminRole: AdminRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserSecurity {
  id: number;
  temporaryBlock: number;
  permanetlyBlock: boolean;
  totalAttemps: number;
  temporaryBlockUntil: string | null;
}

export interface User {
  id: number;
  name: string;
  phone: string;
  age: number;
  gmail: string;
  gmailStatus: EmailStatus;
  userRole: UserRole;
  accauntStatus: AccountStatus;

  // Number of unused boost credits available to this user.
  boopsCount?: number;

  createdAt?: string;
  updatedAt?: string;
  image?: UserImage;
  security?: UserSecurity;
  properties?: Property[];
}

export interface PropertyImage {
  id: number;
  url: string;
  size: number;
  publicId?: string;
}

export interface AgencyImage {
  id: number;
  url: string;
  size?: number;
  publicId?: string;
}

export interface Agency {
  id: number;
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  website?: string | null;
  verified: boolean;
  image?: AgencyImage | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * A persisted asking-price snapshot returned by
 * GET /properties/:id/price-history.
 */
export interface PropertyPriceHistoryEntry {
  id: number;
  price: number | string;
  currency: Currency;
  createdAt: string;
  updatedAt?: string;
}

export interface Property {
  id: number;
  title: string;
  description: string;
  status: PropertyStatus;
  publishing: PropertyPublishing;
  category: PropertyCategory;

  // True when this property has an active boost.
  boops: boolean;
  boopsExpiredAt?: string | null;

  listing?: PropertyListing | null;
  price: number | string;
  currency: Currency;
  views: number;
  city: ArmeniaCity;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rooms: number;
  area: number;
  bedrooms?: number | null;
  bathrooms?: number | null;
  floor?: number | null;
  totalFloors?: number | null;
  ceilingHeight?: number | string | null;
  constructionYear?: number | null;
  condition?: PropertyCondition | null;
  buildingType?: BuildingType | null;
  features?: PropertyFeature[];
  createdAt?: string;
  updatedAt?: string;
  owner?: User;
  agency?: Agency | null;
  images?: PropertyImage[];
}

export interface PropertyMapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface ComparedProperty extends Property {
  pricePerSquareMeter: number;
}

export interface CompareResponse {
  firstProperty: ComparedProperty;
  secondProperty: ComparedProperty;
}

export interface AuthResponse {
  accessToken: string;
  message: string;
}

export interface SupportTicket {
  id: number;
  status: SupportStatus;
  ticket: SupportTicketType;
  subject: string;
  message: string;

  /**
   * The backend entity currently exposes
   * this historical field spelling.
   */
  adminRespone?: string | null;

  createdAt?: string;
  updatedAt?: string;

  user?: Pick<User, 'id' | 'name' | 'gmail' | 'phone'>;

  admin?: Pick<Admin, 'id' | 'name' | 'gmail'> | null;
}

export interface ChatRoom {
  id: number;
  propertyId: number;
  ownerId: number;
  clientId: number;
  property?: Property;
  owner?: User;
  client?: User;
  lastMessage?: ChatMessage;
  createdAt?: string;
}

export interface ChatMessage {
  id: number;
  roomId: number;
  senderId: number;
  text: string;
  createdAt: string;
}

/*
 * ============================================================
 * Rentora AI
 * ============================================================
 */

export interface AiPropertyResult {
  id: number;
  title: string;
  description: string | null;
  city: ArmeniaCity;
  category: PropertyCategory;
  price: number | string;
  currency: Currency;
  rooms: number;
  area: number;
  image: string | null;
}

export interface AiChatRequest {
  message: string;
  previousResponseId?: string;
}

export interface AiQuota {
  limit: number;
  remaining: number;
  resetAt: string;
}

export interface AiChatResponse {
  message: string;
  properties: AiPropertyResult[];
  total?: number;
  responseId?: string;
  quota?: AiQuota;
}

export type AiConversationRole = 'user' | 'assistant';

export type AiConversationMessageStatus = 'sending' | 'sent' | 'error';

export interface AiConversationMessage {
  id: string;
  role: AiConversationRole;
  text: string;
  properties?: AiPropertyResult[];
  status?: AiConversationMessageStatus;
}

export interface SearchParams {
  city?: ArmeniaCity;
  category?: PropertyCategory;
  listing?: PropertyListing;
  currency?: Currency;
  minPrice?: number;
  maxPrice?: number;
  rooms?: number;
  area?: number;
  minArea?: number;
  maxArea?: number;
  sort?: PropertySort;
  bedrooms?: number;
  floor?: number;
  constructionYear?: number;
  features?: PropertyFeature[];
}

/*
 * ============================================================
 * Property Analytics
 * ============================================================
 */

export interface PropertyAnalyticsPeriod {
  today: number;
  week: number;
  month: number;
  total: number;
}

export interface PropertyAnalyticsConversion {
  favorite: number;
  chat: number;
}

export interface PropertyAnalyticsChartPoint {
  date: string;
  dayOfWeek?: string;
  views: number;
  favorites?: number;
  chats?: number;
}

export interface PropertyAnalyticsMarketInsights {
  city: ArmeniaCity;
  peakDays: string[];
  marketComparison: {
    cityAvgFavoriteConversion: number;
    cityAvgChatConversion: number;
    armeniaAvgFavoriteConversion: number;
    armeniaAvgChatConversion: number;
    listingFavoriteConversion: number;
    listingChatConversion: number;
  };
}

export interface PropertyAnalytics {
  views: PropertyAnalyticsPeriod;
  favorites: PropertyAnalyticsPeriod;
  chats: PropertyAnalyticsPeriod;

  conversion: {
    today: PropertyAnalyticsConversion;
    week: PropertyAnalyticsConversion;
    month: PropertyAnalyticsConversion;
    total: PropertyAnalyticsConversion;
  };

  chart: PropertyAnalyticsChartPoint[];
  chart30d?: PropertyAnalyticsChartPoint[];
  insights?: PropertyAnalyticsMarketInsights;
}
