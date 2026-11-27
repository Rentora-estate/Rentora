"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { useI18n } from "@/context/i18n-context";
import { apiMessage, isCanceledRequest, marketApi } from "@/lib/api";
import type {
  Currency,
  MarketPulseFilters,
  MarketPulseResponse,
  PropertyCategory,
} from "@/types/models";
import {
  cityOf,
  getCategoryLabel,
  getCurrencySymbol,
} from "./property-presentation";

import styles from "./market-pulse.module.css";

const currencyOptions: Currency[] = ["dollar", "dram", "euro", "rubli"];
const periodOptions = [30, 90, 180] as const;
const compositionColors = ["#5a3d2a", "#ad7b4b", "#d5ad7a", "#866b52", "#c7b39c"];

type MarketPulseProps = {
  expanded?: boolean;
  defer?: boolean;
};

export function MarketPulse({ expanded = false, defer = false }: MarketPulseProps) {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const [enabled, setEnabled] = useState(!defer);
  const [filters, setFilters] = useState<MarketPulseFilters>({
    operation: "sale",
    currency: "dollar",
    period: 90,
  });
  const [data, setData] = useState<MarketPulseResponse | null>(null);
  const [loading, setLoading] = useState(!defer);
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (enabled || !defer) return;
    const node = sectionRef.current;
    if (!node || !("IntersectionObserver" in window)) {
      setEnabled(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setEnabled(true);
          observer.disconnect();
        }
      },
      { rootMargin: "500px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [defer, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    marketApi
      .pulse(filters, controller.signal)
      .then(setData)
      .catch((cause) => {
        if (!isCanceledRequest(cause)) setError(apiMessage(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, filters, requestVersion]);

  const updateFilter = <Key extends keyof MarketPulseFilters>(
    key: Key,
    value: MarketPulseFilters[Key],
  ) => setFilters((current) => ({ ...current, [key]: value }));

  return (
    <section
      ref={sectionRef}
      className={`${styles.section} ${expanded ? styles.expanded : ""}`}
      aria-labelledby="market-pulse-title"
    >
      <div className={`shell ${styles.shell}`}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>
              <BarChart3 size={14} aria-hidden="true" />
              {t("market.eyebrow")}
            </p>
            <h1 id="market-pulse-title">{t("market.title")}</h1>
            <p className={styles.subtitle}>{t("market.subtitle")}</p>
          </div>
          {!expanded && (
            <Link className={styles.marketLink} href="/market">
              {t("market.openMarket")}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
        </header>

        <PulseControls
          data={data}
          filters={filters}
          onChange={updateFilter}
        />

        {!enabled || loading ? (
          <PulseSkeleton />
        ) : error ? (
          <div className={styles.state} role="alert">
            <strong>{t("market.errorTitle")}</strong>
            <p>{error}</p>
            <button type="button" onClick={() => setRequestVersion((value) => value + 1)}>
              <RefreshCw size={15} aria-hidden="true" />
              {t("common.tryAgain")}
            </button>
          </div>
        ) : !data || data.summary.activeListings === 0 ? (
          <div className={styles.state}>
            <Building2 size={22} aria-hidden="true" />
            <strong>{t("market.emptyTitle")}</strong>
            <p>{t("market.emptyCopy")}</p>
          </div>
        ) : (
          <PulseDashboard data={data} expanded={expanded} />
        )}
      </div>
    </section>
  );
}

function PulseControls({
  data,
  filters,
  onChange,
}: {
  data: MarketPulseResponse | null;
  filters: MarketPulseFilters;
  onChange: <Key extends keyof MarketPulseFilters>(
    key: Key,
    value: MarketPulseFilters[Key],
  ) => void;
}) {
  const { t } = useI18n();

  return (
    <div className={styles.controls} aria-label={t("market.filtersLabel")}>
      <div className={styles.segmented}>
        {(["sale", "rent"] as const).map((operation) => (
          <button
            key={operation}
            type="button"
            className={filters.operation === operation ? styles.active : ""}
            aria-pressed={filters.operation === operation}
            onClick={() => onChange("operation", operation)}
          >
            {t(`market.${operation}`)}
          </button>
        ))}
      </div>

      <label>
        <span>{t("market.city")}</span>
        <select
          value={filters.city ?? ""}
          onChange={(event) =>
            onChange("city", event.target.value ? (event.target.value as MarketPulseFilters["city"]) : undefined)
          }
        >
          <option value="">{t("market.allCities")}</option>
          {(data?.available.cities ?? []).map((city) => (
            <option key={city} value={city}>{cityOf(city)}</option>
          ))}
        </select>
      </label>

      <label>
        <span>{t("market.propertyType")}</span>
        <select
          value={filters.category ?? ""}
          onChange={(event) =>
            onChange(
              "category",
              event.target.value ? (event.target.value as PropertyCategory) : undefined,
            )
          }
        >
          <option value="">{t("market.allTypes")}</option>
          {(data?.available.categories ?? []).map((category) => (
            <option key={category} value={category}>{getCategoryLabel(category)}</option>
          ))}
        </select>
      </label>

      <label className={styles.currencyControl}>
        <span>{t("market.currency")}</span>
        <select
          value={filters.currency}
          onChange={(event) => onChange("currency", event.target.value as Currency)}
        >
          {currencyOptions.map((currency) => (
            <option key={currency} value={currency}>
              {getCurrencySymbol(currency)} · {t(`market.currency_${currency}`)}
            </option>
          ))}
        </select>
      </label>

      <div className={`${styles.segmented} ${styles.periods}`} aria-label={t("market.period")}>
        {periodOptions.map((period) => (
          <button
            key={period}
            type="button"
            className={filters.period === period ? styles.active : ""}
            aria-pressed={filters.period === period}
            onClick={() => onChange("period", period)}
          >
            {period === 180 ? t("market.sixMonths") : t("market.days", { count: period })}
          </button>
        ))}
      </div>
    </div>
  );
}

function PulseDashboard({ data, expanded }: { data: MarketPulseResponse; expanded: boolean }) {
  const { t, formatNumber } = useI18n();
  const symbol = getCurrencySymbol(data.filters.currency);
  const median = data.summary.medianPricePerSquareMeter;
  const change = data.summary.priceChangePercent;
  const largest = data.composition[0];
  const insight = change !== null
    ? t(change >= 0 ? "market.insightUp" : "market.insightDown", {
        value: Math.abs(change).toFixed(1),
      })
    : largest
      ? t("market.insightComposition", {
          category: getCategoryLabel(largest.category),
        })
      : t("market.notEnoughData");

  return (
    <div className={styles.dashboard}>
      <div className={styles.kpis}>
        <article>
          <span>{t("market.medianPrice")}</span>
          <strong>{median === null ? "—" : `${symbol}${formatNumber(Math.round(median))}`}</strong>
          <small>{t("market.perSquareMeter")}</small>
        </article>
        <article>
          <span>{t("market.activeListings")}</span>
          <strong>{formatNumber(data.summary.activeListings)}</strong>
          <small>{data.filters.city ? cityOf(data.filters.city) : t("market.allArmenia")}</small>
        </article>
        <article className={change === null ? styles.mutedKpi : change >= 0 ? styles.upKpi : styles.downKpi}>
          <span>{t("market.priceChange")}</span>
          <strong>
            {change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`}
            {change !== null && (change >= 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />)}
          </strong>
          <small>{change === null ? t("market.notEnoughHistory") : t("market.selectedPeriod")}</small>
        </article>
      </div>

      <div className={styles.visualGrid}>
        <article className={styles.trendCard}>
          <ChartHeading title={t("market.trendTitle")} copy={t("market.trendCopy")} />
          {data.historicalDataAvailable ? (
            <TrendChart data={data} />
          ) : (
            <ChartEmpty />
          )}
        </article>

        <article className={styles.compositionCard}>
          <ChartHeading title={t("market.compositionTitle")} copy={t("market.compositionCopy")} />
          <CompositionChart data={data} />
        </article>

        <article className={`${styles.cityCard} ${expanded ? styles.cityCardExpanded : ""}`}>
          <ChartHeading title={t("market.cityTitle")} copy={t("market.cityCopy")} />
          <CityRanking data={data} />
        </article>

        <aside className={styles.insight}>
          <span>{t("market.insightLabel")}</span>
          <p>{insight}</p>
          <small>{t("market.askingPriceNote")}</small>
        </aside>
      </div>
    </div>
  );
}

function ChartHeading({ title, copy }: { title: string; copy: string }) {
  return <header className={styles.chartHeading}><h2>{title}</h2><p>{copy}</p></header>;
}

function ChartEmpty() {
  const { t } = useI18n();
  return <div className={styles.chartEmpty}><BarChart3 size={22} /><strong>{t("market.notEnoughData")}</strong><span>{t("market.notEnoughHistory")}</span></div>;
}

function TrendChart({ data }: { data: MarketPulseResponse }) {
  const { formatNumber, formatDate } = useI18n();
  const [activeIndex, setActiveIndex] = useState(data.trend.length - 1);
  const gradientId = useId().replace(/:/g, "");
  const points = useMemo(() => {
    const values = data.trend.map((point) => point.medianPricePerSquareMeter);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    return data.trend.map((point, index) => ({
      ...point,
      x: data.trend.length === 1 ? 50 : (index / (data.trend.length - 1)) * 100,
      y: 88 - ((point.medianPricePerSquareMeter - min) / range) * 68,
    }));
  }, [data.trend]);
  const active = points[Math.min(activeIndex, points.length - 1)];
  const line = points.map((point) => `${point.x},${point.y}`).join(" ");
  const area = points.length ? `M ${points[0].x} 92 L ${line.replaceAll(" ", " L ")} L ${points.at(-1)!.x} 92 Z` : "";

  return (
    <div className={styles.trendWrap}>
      <div className={styles.tooltip} aria-live="polite">
        <span>{formatDate(active.date, { month: "short", day: "numeric" })}</span>
        <strong>{getCurrencySymbol(data.filters.currency)}{formatNumber(Math.round(active.medianPricePerSquareMeter))} / m²</strong>
      </div>
      <svg className={styles.trendChart} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Market asking-price trend">
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ad7b4b" stopOpacity=".35"/><stop offset="100%" stopColor="#ad7b4b" stopOpacity="0"/></linearGradient></defs>
        {[24, 46, 68, 90].map((y) => <line key={y} x1="0" y1={y} x2="100" y2={y} className={styles.gridLine} />)}
        <path d={area} fill={`url(#${gradientId})`} />
        <polyline points={line} className={styles.trendLine} />
        {points.map((point, index) => (
          <g key={point.date} tabIndex={0} role="button" aria-label={`${point.date}: ${point.medianPricePerSquareMeter}`} onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)} onClick={() => setActiveIndex(index)}>
            <circle cx={point.x} cy={point.y} r={index === activeIndex ? 2.2 : 1.35} className={styles.trendPoint} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      <div className={styles.axis}><span>{formatDate(points[0].date, { month: "short", day: "numeric" })}</span><span>{formatDate(points.at(-1)!.date, { month: "short", day: "numeric" })}</span></div>
    </div>
  );
}

function CompositionChart({ data }: { data: MarketPulseResponse }) {
  const { formatNumber } = useI18n();
  const total = data.composition.reduce((sum, item) => sum + item.count, 0);
  let cursor = 0;
  const stops = data.composition.slice(0, 5).map((item, index) => {
    const start = cursor;
    cursor += total ? (item.count / total) * 100 : 0;
    return `${compositionColors[index]} ${start}% ${cursor}%`;
  });

  return (
    <div className={styles.composition}>
      <div className={styles.donut} style={{ background: `conic-gradient(${stops.join(",")})` }}><span><strong>{formatNumber(total)}</strong><small>100%</small></span></div>
      <ul>
        {data.composition.slice(0, 5).map((item, index) => (
          <li key={item.category}><i style={{ background: compositionColors[index] }} /><span>{getCategoryLabel(item.category)}</span><strong>{total ? Math.round((item.count / total) * 100) : 0}%</strong></li>
        ))}
      </ul>
    </div>
  );
}

function CityRanking({ data }: { data: MarketPulseResponse }) {
  const { formatNumber } = useI18n();
  const maximum = Math.max(...data.cities.map((city) => city.medianPricePerSquareMeter ?? 0), 1);
  return (
    <ol className={styles.cityRanking}>
      {data.cities.slice(0, 6).map((city, index) => (
        <li key={city.city}>
          <span className={styles.rank}>{String(index + 1).padStart(2, "0")}</span>
          <div><span><strong>{cityOf(city.city)}</strong><small>{formatNumber(city.count)}</small></span><i><b style={{ width: `${((city.medianPricePerSquareMeter ?? 0) / maximum) * 100}%` }} /></i></div>
          <strong>{city.medianPricePerSquareMeter === null ? "—" : `${getCurrencySymbol(data.filters.currency)}${formatNumber(Math.round(city.medianPricePerSquareMeter))}`}</strong>
        </li>
      ))}
    </ol>
  );
}

function PulseSkeleton() {
  return <div className={styles.skeleton} aria-hidden="true"><div /><div /><div /><span /></div>;
}
