"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Download,
  Eye,
  Filter,
  Flame,
  Heart,
  LineChart,
  LockKeyhole,
  MessageCircle,
  Percent,
  Printer,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { apiMessage, propertiesApi } from "@/lib/api";
import { analyticsApi } from "@/lib/analytics-api";

import type {
  Property,
  PropertyAnalytics,
  PropertyAnalyticsChartPoint,
} from "@/types/models";

import { categoryLabels, cityOf, priceOf } from "./property-presentation";

import { useI18n } from "@/context/i18n-context";
import { useSubscription } from "@/context/subscription-context";
import styles from "./stage-seven-mobile.module.css";

type AnalyticsPeriodKey = "today" | "week" | "month" | "total";
type FilterPeriodKey = "week" | "month" | "total";
type ChartVisualMode = "area" | "bars";

type ChartItem = {
  date: string;
  shortDate: string;
  dayOfWeek: string;
  views: number;
  favorites: number;
  chats: number;
};

const WEEKDAY_FULL_LABELS: Record<string, string> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

function formatDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildChartSeries(
  rawPoints: PropertyAnalyticsChartPoint[],
  daysCount: number,
  locale: string,
): ChartItem[] {
  const map = new Map<string, PropertyAnalyticsChartPoint>();

  for (const point of rawPoints) {
    const key = String(point.date).slice(0, 10);
    map.set(key, point);
  }

  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
  });

  const shortDateFormatter = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
  });

  return Array.from({ length: daysCount }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (daysCount - 1 - index));

    const key = formatDate(date);
    const point = map.get(key);

    return {
      date: key,
      shortDate: shortDateFormatter.format(date),
      dayOfWeek: weekdayFormatter.format(date),
      views: Number(point?.views ?? 0),
      favorites: Number(point?.favorites ?? 0),
      chats: Number(point?.chats ?? 0),
    };
  });
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(undefined).format(value);
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function AnalyticsSkeleton() {
  return (
    <main className="min-h-screen bg-[#f4efe8] pb-24 pt-8 sm:pt-10">
      <div className="shell">
        <div className="skeleton h-6 w-44 rounded-full" />
        <div className="skeleton mt-6 h-56 rounded-[32px]" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="skeleton h-40 rounded-[24px]" />
          ))}
        </div>
        <div className="skeleton mt-6 h-[420px] rounded-[28px]" />
      </div>
    </main>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  badge,
  accent = false,
}: {
  icon: typeof Eye;
  label: string;
  value: string;
  hint: string;
  badge?: string;
  accent?: boolean;
}) {
  return (
    <article
      className={`group relative overflow-hidden rounded-[24px] border p-5 transition-all duration-300 hover:-translate-y-0.5 sm:p-6 ${
        accent
          ? "border-[#d97706]/35 bg-gradient-to-br from-[#2c1a11] to-[#1f1610] text-white shadow-[0_18px_38px_rgba(31,22,16,.22)]"
          : "border-[#e3d8cc] bg-[#fffdf9] text-[#30231b] shadow-[0_14px_32px_rgba(62,43,29,.07)]"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p
            className={`text-[11px] font-black uppercase tracking-[.16em] ${
              accent ? "text-[#f3c78e]" : "text-[#8b7665]"
            }`}
          >
            {label}
          </p>

          <strong
            className={`mt-3 block text-3xl font-black tracking-[-.05em] sm:text-4xl ${
              accent ? "text-white" : "text-[#2c1a11]"
            }`}
          >
            {value}
          </strong>
        </div>

        <span
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
            accent
              ? "bg-[#d97706]/20 text-[#f59e0b]"
              : "bg-[#f3e6d6] text-[#b45309]"
          }`}
        >
          <Icon size={20} />
        </span>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <p
          className={`text-xs font-semibold ${
            accent ? "text-stone-300" : "text-[#88786c]"
          }`}
        >
          {hint}
        </p>

        {badge && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
              accent
                ? "bg-[#d97706]/25 text-[#fcd34d]"
                : "bg-[#fef3c7] text-[#b45309]"
            }`}
          >
            {badge}
          </span>
        )}
      </div>
    </article>
  );
}

function DynamicsChart({
  items,
  periodLabel,
  mode,
  onModeChange,
}: {
  items: ChartItem[];
  periodLabel: string;
  mode: ChartVisualMode;
  onModeChange: (mode: ChartVisualMode) => void;
}) {
  const { t } = useI18n();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxViews = Math.max(...items.map((item) => item.views), 1);
  const totalViews = items.reduce((sum, item) => sum + item.views, 0);
  const totalFavs = items.reduce((sum, item) => sum + item.favorites, 0);
  const totalChats = items.reduce((sum, item) => sum + item.chats, 0);

  // Build SVG coordinates for AreaChart
  const svgWidth = 760;
  const svgHeight = 230;
  const padX = 28;
  const padTop = 22;
  const padBottom = 32;
  const plotW = svgWidth - padX * 2;
  const plotH = svgHeight - padTop - padBottom;

  const coords = items.map((item, idx) => {
    const x =
      items.length <= 1
        ? padX + plotW / 2
        : padX + (idx / (items.length - 1)) * plotW;
    const ratio = item.views / maxViews;
    const y = padTop + plotH - ratio * plotH;
    return { x, y, item };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
          padTop + plotH
        ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(
          1,
        )} Z`
      : "";

  const activePoint =
    hoveredIndex !== null && coords[hoveredIndex]
      ? coords[hoveredIndex].item
      : items[items.length - 1];

  return (
    <section className={`${styles.analyticsChart} rounded-[28px] border border-[#e3d8cc] bg-[#fffdf9] p-5 shadow-[0_18px_42px_rgba(62,43,29,.07)] sm:p-7`}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-[#b45309]">
            <TrendingUp size={14} />
            {t("analytics.dynamics")}
          </div>

          <h2 className="mt-1.5 text-2xl font-black tracking-[-.05em] text-[#2c1a11]">
            {periodLabel}
          </h2>

          <p className="mt-1 text-sm text-[#8c7b6e]">
            {t("analytics.dynamicsCopy")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Chart mode toggle */}
          <div className="inline-flex rounded-xl border border-[#e3d8cc] bg-[#f7f1e8] p-1">
            <button
              type="button"
              onClick={() => onModeChange("area")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                mode === "area"
                  ? "bg-[#2c1a11] text-white shadow-sm"
                  : "text-[#6e5a49] hover:text-[#2c1a11]"
              }`}
            >
              <LineChart size={13} />
              {t("analytics.area")}
            </button>
            <button
              type="button"
              onClick={() => onModeChange("bars")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                mode === "bars"
                  ? "bg-[#2c1a11] text-white shadow-sm"
                  : "text-[#6e5a49] hover:text-[#2c1a11]"
              }`}
            >
              <BarChart3 size={13} />
              {t("analytics.bars")}
            </button>
          </div>

          <div className="rounded-2xl border border-[#eadbc9] bg-[#f9f2e8] px-4 py-2.5 text-right">
            <span className="block text-[10px] font-black uppercase tracking-[.15em] text-[#927c6b]">
              {t("analytics.periodViews")}
            </span>
            <strong className="mt-0.5 block text-xl font-black tracking-[-.05em] text-[#2c1a11]">
              {formatNumber(totalViews)}
            </strong>
          </div>
        </div>
      </header>

      {/* Active Day Snapshot Pill */}
      {activePoint && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ecdfcf] bg-[#faf4ec] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#2c1a11]">
            <Calendar size={14} className="text-[#d97706]" />
            <span>
              {activePoint.dayOfWeek}, {activePoint.shortDate} ({activePoint.date})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#2c1a11]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" />
              {t("analytics.views")}: {activePoint.views}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#6e5a49]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b45309]" />
              {t("analytics.saved")}: {activePoint.favorites}
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#6e5a49]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2c1a11]" />
              {t("analytics.chats")}: {activePoint.chats}
            </span>
          </div>
        </div>
      )}

      {/* Chart Canvas */}
      {mode === "area" ? (
        <div className="mt-6">
          <div className="relative w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-[240px] w-full overflow-visible"
              role="img"
              aria-label={t("analytics.viewsAreaChart")}
            >
              <defs>
                <linearGradient id="rentoraCognacFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d97706" stopOpacity="0.42" />
                  <stop offset="65%" stopColor="#b45309" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#b45309" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                const y = padTop + plotH * step;
                const val = Math.round(maxViews * (1 - step));
                return (
                  <g key={step}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={svgWidth - padX}
                      y2={y}
                      stroke="#ece2d6"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <text
                      x={4}
                      y={y + 4}
                      fontSize="10"
                      fontWeight="700"
                      fill="#9b897a"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Area & Stroke */}
              {areaPath && (
                <path d={areaPath} fill="url(#rentoraCognacFill)" />
              )}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Interactive Points */}
              {coords.map((pt, idx) => {
                const isHovered = hoveredIndex === idx;
                const showLabel =
                  items.length <= 10 ||
                  idx === 0 ||
                  idx === items.length - 1 ||
                  idx % 4 === 0;

                return (
                  <g
                    key={pt.item.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    <rect
                      x={pt.x - plotW / Math.max(items.length, 2) / 2}
                      y={padTop}
                      width={plotW / Math.max(items.length, 2)}
                      height={plotH}
                      fill="transparent"
                    />
                    {isHovered && (
                      <line
                        x1={pt.x}
                        y1={padTop}
                        x2={pt.x}
                        y2={padTop + plotH}
                        stroke="#b45309"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6 : 4}
                      fill={isHovered ? "#2c1a11" : "#d97706"}
                      stroke="#fffdf9"
                      strokeWidth="2"
                    />
                    {(isHovered || (items.length <= 7 && pt.item.views > 0)) && (
                      <text
                        x={pt.x}
                        y={pt.y - 10}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="800"
                        fill="#2c1a11"
                      >
                        {pt.item.views}
                      </text>
                    )}
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="#8c7b6e"
                      >
                        {items.length <= 7
                          ? pt.item.dayOfWeek
                          : pt.item.shortDate}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      ) : (
        <div className="mt-8 h-[240px] overflow-x-auto">
          <div
            className="grid h-full items-end gap-2 sm:gap-3"
            style={{
              gridTemplateColumns: `repeat(${items.length}, minmax(${
                items.length > 10 ? "22px" : "36px"
              }, 1fr))`,
            }}
          >
            {items.map((item, idx) => {
              const percentage =
                item.views === 0
                  ? 4
                  : Math.max(10, (item.views / maxViews) * 100);

              return (
                <div
                  key={item.date}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className="group flex h-full min-w-0 flex-col justify-end"
                >
                  <div className="mb-1.5 text-center text-[11px] font-black text-[#2c1a11]">
                    {item.views > 0 || items.length <= 7 ? item.views : ""}
                  </div>

                  <div className="flex h-[175px] items-end">
                    <div
                      title={`${item.dayOfWeek} (${item.date}): ${item.views} views`}
                      className="w-full rounded-t-[12px] transition-all duration-300"
                      style={{
                        height: `${percentage}%`,
                        background:
                          item.views > 0
                            ? "linear-gradient(180deg, #d97706 0%, #b45309 55%, #2c1a11 100%)"
                            : "#e9dfd3",
                        opacity: item.views === 0 ? 0.55 : 1,
                      }}
                    />
                  </div>

                  <div className="mt-2.5 truncate text-center text-[10px] font-extrabold uppercase tracking-[.06em] text-[#8c7b6e]">
                    {items.length <= 7
                      ? item.dayOfWeek
                      : idx % 3 === 0
                        ? item.shortDate
                        : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer Summary Strip */}
      <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[#ece2d6] pt-4 text-center sm:text-left">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#927c6b]">
            {t("analytics.viewsInPeriod")}
          </span>
          <p className="mt-0.5 text-lg font-black text-[#2c1a11]">
            {formatNumber(totalViews)}
          </p>
        </div>
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#927c6b]">
            {t("analytics.favoritesAdded")}
          </span>
          <p className="mt-0.5 text-lg font-black text-[#b45309]">
            {formatNumber(totalFavs)}
          </p>
        </div>
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#927c6b]">
            {t("analytics.chatsStarted")}
          </span>
          <p className="mt-0.5 text-lg font-black text-[#2c1a11]">
            {formatNumber(totalChats)}
          </p>
        </div>
      </div>
    </section>
  );
}

function ConversionFunnel({
  views,
  favorites,
  chats,
  favoriteRate,
  chatRate,
}: {
  views: number;
  favorites: number;
  chats: number;
  favoriteRate: number;
  chatRate: number;
}) {
  const { t } = useI18n();
  const favDropoff = views > 0 ? Math.max(0, 100 - favoriteRate) : 0;
  const chatFromFavRate =
    favorites > 0
      ? Number(Math.min(100, (chats / favorites) * 100).toFixed(1))
      : chatRate;
  const chatDropoff = views > 0 ? Math.max(0, 100 - chatRate) : 0;

  return (
    <section className="flex flex-col justify-between rounded-[28px] bg-gradient-to-br from-[#2c1a11] via-[#24160e] to-[#1f1610] p-6 text-white shadow-[0_20px_48px_rgba(44,26,17,.24)] sm:p-7">
      <div>
        <div className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-[#f59e0b]">
          <Filter size={13} />
          {t("analytics.funnel")}
        </div>

        <h2 className="mt-2 text-2xl font-black tracking-[-.05em] text-white">
          {t("analytics.funnelTitle")}
        </h2>

        <p className="mt-2 text-sm leading-6 text-stone-300">
          {t("analytics.funnelCopy")}
        </p>

        <div className="mt-7 space-y-4">
          {/* Step 1: Views */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#f3c78e]">
                <Eye size={15} className="text-[#f59e0b]" />
                1. {t("analytics.propertyViews")}
              </span>
              <strong className="text-xl font-black text-white">
                {formatNumber(views)}
              </strong>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f59e0b] to-[#d97706]"
                style={{ width: "100%" }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-stone-400">
              <span>{t("analytics.fullReach")}</span>
              <span>{t("analytics.baseAudience")}</span>
            </div>
          </div>

          {/* Step 2: Favorites */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#f3c78e]">
                <Heart size={15} className="text-[#f59e0b]" />
                2. {t("analytics.savedFavorites")}
              </span>
              <div className="text-right">
                <strong className="text-xl font-black text-[#fcd34d]">
                  {formatNumber(favorites)}
                </strong>
                <span className="ml-2 rounded-md bg-[#d97706]/25 px-2 py-0.5 text-xs font-bold text-[#fcd34d]">
                  {formatPercent(favoriteRate)}
                </span>
              </div>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#d97706] to-[#b45309]"
                style={{
                  width: `${views > 0 ? Math.max(6, Math.min(100, favoriteRate)) : 4}%`,
                }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-stone-400">
              <span>{t("analytics.conversionFromViews")}: {formatPercent(favoriteRate)}</span>
              <span>{t("analytics.dropoff")}: {formatPercent(favDropoff)}</span>
            </div>
          </div>

          {/* Step 3: Chats Started */}
          <div className="rounded-2xl border border-[#d97706]/35 bg-[#d97706]/10 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#fcd34d]">
                <MessageCircle size={15} className="text-[#f59e0b]" />
                3. {t("analytics.directChats")}
              </span>
              <div className="text-right">
                <strong className="text-xl font-black text-white">
                  {formatNumber(chats)}
                </strong>
                <span className="ml-2 rounded-md bg-[#f59e0b] px-2 py-0.5 text-xs font-black text-[#1f1610]">
                  {formatPercent(chatRate)}
                </span>
              </div>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#fbbf24] to-[#d97706]"
                style={{
                  width: `${views > 0 ? Math.max(6, Math.min(100, chatRate * 2)) : 4}%`,
                }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-stone-300">
              <span>{t("analytics.saveToChat")}: {formatPercent(chatFromFavRate)}</span>
              <span>{t("analytics.overallDropoff")}: {formatPercent(chatDropoff)}</span>
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}

function AudienceInsightsSection({
  property,
  analytics,
}: {
  property: Property;
  analytics: PropertyAnalytics;
}) {
  const { t } = useI18n();
  const insights = analytics.insights;

  if (!insights) return null;

  const cityLabel = cityOf(property.city);
  const peakDays = insights.peakDays;

  const peakDaysFull = peakDays
    .map((d) => t(`analytics.days.${d}`) || WEEKDAY_FULL_LABELS[d] || d)
    .join(" & ");

  const cityFavBench =
    insights.marketComparison.cityAvgFavoriteConversion;
  const cityChatBench =
    insights.marketComparison.cityAvgChatConversion;
  const armeniaFavBench =
    insights.marketComparison.armeniaAvgFavoriteConversion;
  const armeniaChatBench =
    insights.marketComparison.armeniaAvgChatConversion;

  const myFavRate = analytics.conversion.total.favorite;
  const myChatRate = analytics.conversion.total.chat;

  const isAboveMarket =
    myChatRate >= cityChatBench || myFavRate >= cityFavBench;

  return (
    <section className="mt-6 grid gap-6 lg:grid-cols-2">
      {/* Market Comparison Card */}
      <article className="rounded-[28px] border border-[#e3d8cc] bg-[#fffdf9] p-6 shadow-[0_18px_42px_rgba(62,43,29,.07)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-[#b45309]">
              <Sparkles size={14} />
              {t("analytics.marketBenchmark")}
            </div>
            <h2 className="mt-1.5 text-2xl font-black tracking-[-.05em] text-[#2c1a11]">
              {t("analytics.cityComparison", { city: cityLabel })}
            </h2>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-extrabold ${
              isAboveMarket
                ? "bg-[#fef3c7] text-[#b45309]"
                : "bg-[#f3ece2] text-[#5a4332]"
            }`}
          >
            {isAboveMarket ? t("analytics.outperforming") : t("analytics.benchmark")}
          </span>
        </div>

        <p className="mt-2 text-sm text-[#8c7b6e]">
          {t("analytics.marketCopy", { city: cityLabel })}
        </p>

        <div className="mt-6 space-y-5">
          {/* Favorite Conversion Comparison */}
          <div className="rounded-2xl border border-[#ece2d6] bg-[#faf5ee] p-4">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#2c1a11]">
              <span>{t("analytics.favoriteConversion")}</span>
              <span className="text-[#b45309]">{formatPercent(myFavRate)}</span>
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div>
                <div className="flex justify-between text-[11px] font-bold text-[#5a4332]">
                  <span>{t("analytics.thisListing")}</span>
                  <span>{formatPercent(myFavRate)}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e6dacb]">
                  <div
                    className="h-full rounded-full bg-[#d97706]"
                    style={{
                      width: `${Math.max(8, Math.min(100, myFavRate * 4))}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-[#8c7b6e]">
                  <span>{t("analytics.cityAverage", { city: cityLabel })}</span>
                  <span>{formatPercent(cityFavBench)}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e6dacb]">
                  <div
                    className="h-full rounded-full bg-[#5a4332]"
                    style={{
                      width: `${Math.max(8, Math.min(100, cityFavBench * 4))}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-[#8c7b6e]">
                  <span>{t("analytics.armeniaAverage")}</span>
                  <span>{formatPercent(armeniaFavBench)}</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e6dacb]">
                  <div
                    className="h-full rounded-full bg-[#9a8470]"
                    style={{
                      width: `${Math.max(8, Math.min(100, armeniaFavBench * 4))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Chat Inquiry Conversion Comparison */}
          <div className="rounded-2xl border border-[#ece2d6] bg-[#faf5ee] p-4">
            <div className="flex items-center justify-between text-xs font-extrabold text-[#2c1a11]">
              <span>{t("analytics.chatConversion")}</span>
              <span className="text-[#b45309]">{formatPercent(myChatRate)}</span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#fffdf9] p-3 border border-[#e7ddd3]">
                <span className="block text-[10px] font-bold uppercase text-[#8c7b6e]">
                  {t("analytics.yourListing")}
                </span>
                <strong className="mt-1 block text-lg font-black text-[#d97706]">
                  {formatPercent(myChatRate)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#fffdf9] p-3 border border-[#e7ddd3]">
                <span className="block text-[10px] font-bold uppercase text-[#8c7b6e]">
                  {t("analytics.cityAverageShort", { city: cityLabel })}
                </span>
                <strong className="mt-1 block text-lg font-black text-[#2c1a11]">
                  {formatPercent(cityChatBench)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#fffdf9] p-3 border border-[#e7ddd3]">
                <span className="block text-[10px] font-bold uppercase text-[#8c7b6e]">
                  {t("analytics.armeniaAverageShort")}
                </span>
                <strong className="mt-1 block text-lg font-black text-[#5a4332]">
                  {formatPercent(armeniaChatBench)}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Peak Activity & Audience Timing Card */}
      <article className="flex flex-col justify-between rounded-[28px] border border-[#e3d8cc] bg-[#fffdf9] p-6 shadow-[0_18px_42px_rgba(62,43,29,.07)] sm:p-7">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-[#b45309]">
            <Flame size={14} />
            {t("analytics.timingInsights")}
          </div>

          <h2 className="mt-1.5 text-2xl font-black tracking-[-.05em] text-[#2c1a11]">
            {t("analytics.peakDays")}
          </h2>

          <p className="mt-2 text-sm text-[#8c7b6e]">
            {t("analytics.peakDaysCopy")}
          </p>

          <div className="mt-6 rounded-2xl bg-gradient-to-r from-[#2c1a11] to-[#3d261a] p-5 text-white shadow-md">
            <span className="text-[10px] font-black uppercase tracking-[.18em] text-[#f59e0b]">
              {t("analytics.engagementWindow")}
            </span>
            <p className="mt-2 text-2xl font-black tracking-tight text-white">
              {t("analytics.peakActivity", { days: peakDaysFull })}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-stone-300">
              {t("analytics.peakActivityCopy", { city: cityLabel, days: peakDaysFull })}
            </p>
          </div>

          {/* 7-day heatmap pills */}
          <div className="mt-6">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#8c7b6e]">
              {t("analytics.weeklyRhythm")}
            </span>
            <div className="mt-3 grid grid-cols-7 gap-2">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
                const isPeak = peakDays.includes(day);
                return (
                  <div
                    key={day}
                    className={`rounded-xl border py-3 text-center transition ${
                      isPeak
                        ? "border-[#d97706] bg-[#fef3c7] text-[#2c1a11] shadow-sm"
                        : "border-[#ece2d6] bg-[#faf5ee] text-[#7a6858]"
                    }`}
                  >
                    <span className="block text-xs font-black">{day}</span>
                    <span
                      className={`mt-1 inline-block h-2 w-2 rounded-full ${
                        isPeak ? "bg-[#d97706]" : "bg-[#cbbba8]"
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-2xl border border-[#ece2d6] bg-[#faf5ee] px-4 py-3 text-xs font-semibold text-[#5a4332]">
          <span>{t("analytics.listingStatus")}: {property.boops ? t("analytics.boosted") : t("analytics.standard")}</span>
          <Link
            href="/my-properties"
            className="font-extrabold text-[#b45309] hover:underline"
          >
            {t("analytics.manageBoost")} →
          </Link>
        </div>
      </article>
    </section>
  );
}

function PerformanceTable({
  analytics,
  activePeriod,
}: {
  analytics: PropertyAnalytics;
  activePeriod: FilterPeriodKey;
}) {
  const { t } = useI18n();
  const periods: Array<{
    key: AnalyticsPeriodKey;
    label: string;
  }> = [
    { key: "today", label: t("analytics.today") },
    { key: "week", label: t("analytics.sevenDays") },
    { key: "month", label: t("analytics.thirtyDays") },
    { key: "total", label: t("analytics.allTime") },
  ];

  return (
    <section className={`${styles.analyticsTable} rounded-[28px] border border-[#e3d8cc] bg-[#fffdf9] p-5 shadow-[0_18px_42px_rgba(62,43,29,.07)] sm:p-7`}>
      <header>
        <p className="text-[11px] font-black uppercase tracking-[.17em] text-[#b45309]">
          {t("analytics.matrix")}
        </p>

        <h2 className="mt-2 text-2xl font-black tracking-[-.05em] text-[#2c1a11]">
          {t("analytics.matrixTitle")}
        </h2>

        <p className="mt-2 text-sm leading-6 text-[#8c7b6e]">
          {t("analytics.matrixCopy")}
        </p>
      </header>

      <div className="mt-7 overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-[1.35fr_repeat(4,1fr)] border-b border-[#e7ddd3] pb-4 text-xs font-black uppercase tracking-[.12em] text-[#927f70]">
            <span>{t("analytics.metric")}</span>

            {periods.map((period) => (
              <span
                key={period.key}
                className={`text-right ${
                  period.key === activePeriod ? "text-[#b45309]" : ""
                }`}
              >
                {period.label}
              </span>
            ))}
          </div>

          <AnalyticsRow
            label={t("analytics.views")}
            activeIndex={periods.findIndex((p) => p.key === activePeriod)}
            values={periods.map((period) =>
              formatNumber(analytics.views[period.key]),
            )}
          />

          <AnalyticsRow
            label={t("analytics.favoritesAdded")}
            activeIndex={periods.findIndex((p) => p.key === activePeriod)}
            values={periods.map((period) =>
              formatNumber(analytics.favorites[period.key]),
            )}
          />

          <AnalyticsRow
            label={t("analytics.chatsStarted")}
            activeIndex={periods.findIndex((p) => p.key === activePeriod)}
            values={periods.map((period) =>
              formatNumber(analytics.chats[period.key]),
            )}
          />

          <AnalyticsRow
            label={t("analytics.favoriteConversion")}
            activeIndex={periods.findIndex((p) => p.key === activePeriod)}
            values={periods.map((period) =>
              formatPercent(analytics.conversion[period.key].favorite),
            )}
          />

          <AnalyticsRow
            label={t("analytics.chatConversion")}
            activeIndex={periods.findIndex((p) => p.key === activePeriod)}
            values={periods.map((period) =>
              formatPercent(analytics.conversion[period.key].chat),
            )}
          />
        </div>
      </div>

      <div className={styles.analyticsMobilePeriods}>
        {periods.map((period) => (
          <article key={period.key} data-active={period.key === activePeriod}>
            <h3>{period.label}</h3>
            <dl>
              <div><dt>{t("analytics.views")}</dt><dd>{formatNumber(analytics.views[period.key])}</dd></div>
              <div><dt>{t("analytics.saved")}</dt><dd>{formatNumber(analytics.favorites[period.key])}</dd></div>
              <div><dt>{t("analytics.chats")}</dt><dd>{formatNumber(analytics.chats[period.key])}</dd></div>
              <div><dt>{t("analytics.favoriteConversion")}</dt><dd>{formatPercent(analytics.conversion[period.key].favorite)}</dd></div>
              <div><dt>{t("analytics.chatConversion")}</dt><dd>{formatPercent(analytics.conversion[period.key].chat)}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

function AnalyticsRow({
  label,
  values,
  activeIndex,
}: {
  label: string;
  values: string[];
  activeIndex: number;
}) {
  return (
    <div className="grid grid-cols-[1.35fr_repeat(4,1fr)] items-center border-b border-[#eee6de] py-4 last:border-b-0">
      <strong className="text-sm font-extrabold text-[#2c1a11]">{label}</strong>

      {values.map((value, index) => (
        <span
          key={`${label}-${index}`}
          className={`text-right text-sm font-bold ${
            index === activeIndex
              ? "font-black text-[#b45309]"
              : "text-[#655247]"
          }`}
        >
          {value}
        </span>
      ))}
    </div>
  );
}

export function PropertyAnalyticsView({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { subscription } = useSubscription();

  const [property, setProperty] = useState<Property | null>(null);
  const [analytics, setAnalytics] = useState<PropertyAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);

  const [selectedPeriod, setSelectedPeriod] = useState<FilterPeriodKey>("week");
  const [chartMode, setChartMode] = useState<ChartVisualMode>("area");

  const load = async () => {
    setLoading(true);
    setError("");
    setLocked(false);

    try {
      const properties = await propertiesApi.mine();

      const current = properties.find(
        (item) => String(item.id) === String(id),
      );

      if (!current) {
        setProperty(null);
        setAnalytics(null);
        setError("This property was not found in your listings.");
        return;
      }

      setProperty(current);

      if (subscription && !subscription.config.advancedAnalytics) {
        setLocked(true);
        return;
      }

      try {
        setAnalytics(await analyticsApi.property(id));
      } catch (reason) {
        const status = (reason as { response?: { status?: number } }).response
          ?.status;

        if (status === 403) {
          setLocked(true);
          return;
        }

        throw reason;
      }
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [id, subscription]);

  const chart7d = useMemo(
    () => buildChartSeries(analytics?.chart ?? [], 7, locale === "am" ? "hy-AM" : locale === "ru" ? "ru-RU" : "en-US"),
    [analytics, locale],
  );

  const chart30d = useMemo(
    () =>
      buildChartSeries(
        analytics?.chart30d?.length ? analytics.chart30d : analytics?.chart ?? [],
        30,
        locale === "am" ? "hy-AM" : locale === "ru" ? "ru-RU" : "en-US",
      ),
    [analytics, locale],
  );

  const activeChartItems =
    selectedPeriod === "week" ? chart7d : chart30d;

  const periodSubtitle =
    selectedPeriod === "week"
      ? t("analytics.last7")
      : selectedPeriod === "month"
        ? t("analytics.last30")
        : t("analytics.allTimeOverview");

  const exportCsvReport = () => {
    if (!property || !analytics) return;

    const rows: string[][] = [
      ["Rentora Property Analytics Report"],
      ["Property ID", String(property.id)],
      ["Title", `"${property.title.replace(/"/g, '""')}"`],
      ["City", cityOf(property.city)],
      ["Price", priceOf(property)],
      [],
      ["Metric", "Today", "Last 7 Days", "Last 30 Days", "All Time"],
      [
        "Views",
        String(analytics.views.today),
        String(analytics.views.week),
        String(analytics.views.month),
        String(analytics.views.total),
      ],
      [
        "Favorites Added",
        String(analytics.favorites.today),
        String(analytics.favorites.week),
        String(analytics.favorites.month),
        String(analytics.favorites.total),
      ],
      [
        "Chats Started",
        String(analytics.chats.today),
        String(analytics.chats.week),
        String(analytics.chats.month),
        String(analytics.chats.total),
      ],
      [
        "Favorite Conversion (%)",
        String(analytics.conversion.today.favorite),
        String(analytics.conversion.week.favorite),
        String(analytics.conversion.month.favorite),
        String(analytics.conversion.total.favorite),
      ],
      [
        "Chat Conversion (%)",
        String(analytics.conversion.today.chat),
        String(analytics.conversion.week.chat),
        String(analytics.conversion.month.chat),
        String(analytics.conversion.total.chat),
      ],
      [],
      ["Daily Breakdown (Last 30 Days)"],
      ["Date", "Day", "Views", "Favorites", "Chats"],
      ...chart30d.map((pt) => [
        pt.date,
        pt.dayOfWeek,
        String(pt.views),
        String(pt.favorites),
        String(pt.chats),
      ]),
    ];

    const csvContent = "\uFEFF" + rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `rentora-analytics-property-${property.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <AnalyticsSkeleton />;
  }

  if (locked && property) {
    return (
      <main className={`${styles.analyticsPage} min-h-screen bg-[#f4efe8] py-12`}>
        <div className="shell">
          <Link
            href="/my-properties"
            className="inline-flex items-center gap-2 text-sm font-extrabold text-[#5a4332]"
          >
            <ArrowLeft size={16} />
            {t("myListings.backToListings")}
          </Link>

          <section className="analytics-locked-state">
            <span>
              <LockKeyhole size={23} aria-hidden="true" />
            </span>
            <p className="eyebrow">{t("subscription.currentPlan")}</p>
            <h1>{t("subscription.analyticsLockedTitle")}</h1>
            <p>{t("subscription.analyticsLockedCopy")}</p>
            <Link href="/subscription" className="btn-primary">
              {t("subscription.analyticsLockedAction")}
            </Link>
          </section>
        </div>
      </main>
    );
  }

  if (error || !property || !analytics) {
    return (
      <main className={`${styles.analyticsPage} min-h-screen bg-[#f4efe8] py-12`}>
        <div className="shell">
          <Link
            href="/my-properties"
            className="inline-flex items-center gap-2 text-sm font-extrabold text-[#5a4332]"
          >
            <ArrowLeft size={16} />
            {t("myListings.backToListings")}
          </Link>

          <section className="mx-auto mt-16 max-w-xl rounded-[28px] border border-[#e3d8cc] bg-[#fffdf9] p-8 text-center shadow-[0_18px_42px_rgba(62,43,29,.08)]">
            <BarChart3 size={34} className="mx-auto text-[#8c7767]" />

            <h1 className="mt-5 text-2xl font-black tracking-[-.04em] text-[#30231b]">
              {t("analytics.unavailable")}
            </h1>

            <p className="mt-3 text-sm leading-6 text-[#8b796d]">
              {error || t("analytics.loadError")}
            </p>

            <button
              type="button"
              onClick={() => void load()}
              className="mt-7 rounded-2xl bg-[#513d2e] px-5 py-3 text-sm font-black text-white transition hover:bg-[#34261d]"
            >
              {t("common.tryAgain")}
            </button>
          </section>
        </div>
      </main>
    );
  }

  const image = property.images?.[0]?.url;

  return (
    <main className={`${styles.analyticsPage} min-h-screen bg-[#f4efe8] pb-24 pt-7 sm:pt-10`}>
      <div className="shell">
        {/* Top Navigation & Export Actions */}
        <div className={`${styles.analyticsTopbar} flex flex-wrap items-center justify-between gap-4`}>
          <Link
            href="/my-properties"
            className="inline-flex items-center gap-2 text-sm font-extrabold text-[#5a4332] transition hover:text-[#2c1a11]"
          >
            <ArrowLeft size={16} />
            {t("myListings.backToListings")}
          </Link>

          <div className={`${styles.analyticsActions} flex flex-wrap items-center gap-2.5`}>
            <button
              type="button"
              onClick={exportCsvReport}
              className="inline-flex items-center gap-2 rounded-xl border border-[#d5c6b8] bg-[#fffdf9] px-3.5 py-2.5 text-xs font-extrabold text-[#2c1a11] transition hover:border-[#b45309] hover:bg-[#faf3e9]"
            >
              <Download size={14} className="text-[#d97706]" />
              {t("analytics.exportCsv")}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#d5c6b8] bg-[#fffdf9] px-3.5 py-2.5 text-xs font-extrabold text-[#2c1a11] transition hover:border-[#b45309] hover:bg-[#faf3e9]"
            >
              <Printer size={14} className="text-[#b45309]" />
              {t("analytics.printPdf")}
            </button>

            <Link
              href={`/properties/${property.id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2c1a11] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#3f271b]"
            >
              {t("analytics.viewListing")}
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        {/* Hero Property Banner */}
        <section className={`${styles.analyticsHero} relative mt-6 overflow-hidden rounded-[32px] bg-gradient-to-br from-[#2c1a11] via-[#382318] to-[#1f1610] text-white shadow-[0_24px_58px_rgba(44,26,17,.22)]`}>
          <div className="grid md:grid-cols-[1fr_300px]">
            <div className="relative z-10 px-6 py-8 sm:px-9 sm:py-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d97706]/40 bg-[#d97706]/15 px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[.18em] text-[#fcd34d]">
                <BarChart3 size={13} />
                {t("analytics.premium")}
              </div>

              <h1 className="mt-4 max-w-3xl text-3xl font-black tracking-[-.05em] sm:text-5xl">
                {property.title}
              </h1>

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold text-stone-300">
                <span>{cityOf(property.city)}</span>
                <span className="h-1 w-1 rounded-full bg-stone-500" />
                <span>
                  {categoryLabels[property.category] || property.category}
                </span>
                <span className="h-1 w-1 rounded-full bg-stone-500" />
                <strong className="text-[#fcd34d]">{priceOf(property)}</strong>
              </div>

              {/* Interactive Period Switcher */}
              <div className="mt-7 inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/15 bg-black/25 p-1.5 backdrop-blur-md">
                {(
                  [
                    { key: "week", label: t("analytics.sevenDays") },
                    { key: "month", label: t("analytics.thirtyDays") },
                    { key: "total", label: t("analytics.allTime") },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedPeriod(tab.key)}
                    className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      selectedPeriod === tab.key
                        ? "bg-gradient-to-r from-[#d97706] to-[#b45309] text-white shadow-md"
                        : "text-stone-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative hidden overflow-hidden md:block">
              {image ? (
                <>
                  <img
                    src={image}
                    alt={property.title}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#2c1a11] via-[#2c1a11]/40 to-transparent" />
                </>
              ) : (
                <div className="absolute inset-0 bg-[#3d261a]" />
              )}
            </div>
          </div>
        </section>

        {/* 4 Key Metric Cards (Reactive to Selected Period) */}
        <section className={`${styles.analyticsMetrics} mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4`}>
          <StatCard
            icon={Eye}
            label={
              selectedPeriod === "week"
                ? t("analytics.views7")
                : selectedPeriod === "month"
                  ? t("analytics.views30")
                  : t("analytics.totalViews")
            }
            value={formatNumber(analytics.views[selectedPeriod])}
            hint={t("analytics.viewsToday", { count: formatNumber(analytics.views.today) })}
            badge={t("analytics.allTimeValue", { value: formatNumber(analytics.views.total) })}
          />

          <StatCard
            icon={Heart}
            label={
              selectedPeriod === "week"
                ? t("analytics.favorites7")
                : selectedPeriod === "month"
                  ? t("analytics.favorites30")
                  : t("analytics.totalFavorites")
            }
            value={formatNumber(analytics.favorites[selectedPeriod])}
            hint={t("analytics.savedToday", { count: formatNumber(analytics.favorites.today) })}
            badge={t("analytics.rateValue", { value: formatPercent(analytics.conversion[selectedPeriod].favorite) })}
          />

          <StatCard
            icon={MessageCircle}
            label={
              selectedPeriod === "week"
                ? t("analytics.chats7")
                : selectedPeriod === "month"
                  ? t("analytics.chats30")
                  : t("analytics.chatsStarted")
            }
            value={formatNumber(analytics.chats[selectedPeriod])}
            hint={t("analytics.startedToday", { count: formatNumber(analytics.chats.today) })}
            badge={t("analytics.totalValue", { value: formatNumber(analytics.chats.total) })}
          />

          <StatCard
            icon={Percent}
            label={t("analytics.chatConversion")}
            value={formatPercent(analytics.conversion[selectedPeriod].chat)}
            hint={t("analytics.favoriteConversionValue", { value: formatPercent(analytics.conversion[selectedPeriod].favorite) })}
            badge={t("analytics.leadEfficiency")}
            accent
          />
        </section>

        {/* Main Dynamics Chart + Conversion Funnel */}
        <div className={`${styles.analyticsMainGrid} mt-6 grid gap-6 xl:grid-cols-[1.2fr_.8fr]`}>
          <DynamicsChart
            items={activeChartItems}
            periodLabel={periodSubtitle}
            mode={chartMode}
            onModeChange={setChartMode}
          />

          <ConversionFunnel
            views={analytics.views[selectedPeriod]}
            favorites={analytics.favorites[selectedPeriod]}
            chats={analytics.chats[selectedPeriod]}
            favoriteRate={analytics.conversion[selectedPeriod].favorite}
            chatRate={analytics.conversion[selectedPeriod].chat}
          />
        </div>

        {/* Audience & Market Insights */}
        <AudienceInsightsSection property={property} analytics={analytics} />

        {/* Full Performance Matrix Table */}
        <div className="mt-6">
          <PerformanceTable
            analytics={analytics}
            activePeriod={selectedPeriod}
          />
        </div>
      </div>
    </main>
  );
}
