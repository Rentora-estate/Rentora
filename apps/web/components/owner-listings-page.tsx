"use client";

import Link from "next/link";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Archive,
  ArchiveRestore,
  BarChart3,
  BedDouble,
  CheckCircle2,
  Clock3,
  Eye,
  ExternalLink,
  LayoutGrid,
  Map,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";

import {
  apiMessage,
  propertiesApi,
} from "@/lib/api";

import type {
  Property,
} from "@/types/models";

import {
  categoryLabels,
  cityOf,
  formatMoney,
  getListingLabel,
  priceOf,
} from "./property-presentation";

import {
  useI18n,
} from "@/context/i18n-context";
import { useSubscription } from "@/context/subscription-context";
import styles from "./stage-seven-mobile.module.css";

type OwnerFilter =
  | "all"
  | "published"
  | "pending"
  | "rejected"
  | "archived"
  | "expired";

type OwnerSort =
  | "newest"
  | "oldest"
  | "price-desc"
  | "price-asc";

function listingState(
  property: Property,
  t: (key: string) => string,
) {
  if (property.status === "expired") {
    return {
      key: "expired",
      label: t("myListings.expired"),
      icon: Clock3,
    };
  }

  if (property.status === "archived") {
    return {
      key: "archived",
      label: t("myListings.archived"),
      icon: Archive,
    };
  }

  if (property.publishing === "PENDING") {
    return {
      key: "pending",
      label: t("myListings.pending"),
      icon: Clock3,
    };
  }

  if (property.publishing === "REJECTED") {
    return {
      key: "rejected",
      label: t("myListings.rejected"),
      icon: XCircle,
    };
  }

  if (property.status === "sold") {
    return {
      key: "published",
      label: t("status.SOLD"),
      icon: CheckCircle2,
    };
  }

  if (property.status === "rented") {
    return {
      key: "published",
      label: t("status.RENTED"),
      icon: CheckCircle2,
    };
  }

  return {
    key: "published",
    label: t("myListings.published"),
    icon: CheckCircle2,
  };
}

function matchesFilter(
  property: Property,
  filter: OwnerFilter,
) {
  if (filter === "all") {
    return true;
  }

  if (filter === "archived") {
    return property.status === "archived";
  }

  if (filter === "expired") {
    return property.status === "expired";
  }

  if (filter === "pending") {
    return property.publishing === "PENDING";
  }

  if (filter === "rejected") {
    return property.publishing === "REJECTED";
  }

  return (
    property.status !== "archived" &&
    property.status !== "expired" &&
    property.publishing !== "PENDING" &&
    property.publishing !== "REJECTED"
  );
}

function sortListings(
  items: Property[],
  sort: OwnerSort,
) {
  return [...items].sort((first, second) => {
    if (sort === "price-asc") {
      return Number(first.price) - Number(second.price);
    }

    if (sort === "price-desc") {
      return Number(second.price) - Number(first.price);
    }

    const firstTime = first.createdAt
      ? new Date(first.createdAt).getTime()
      : 0;

    const secondTime = second.createdAt
      ? new Date(second.createdAt).getTime()
      : 0;

    return sort === "oldest"
      ? firstTime - secondTime
      : secondTime - firstTime;
  });
}

function listingExpiry(createdAt?: string) {
  if (!createdAt) return null;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return null;
  // Keep in lockstep with ListingExpirationserivce: 31 elapsed days, not a
  // calendar-month approximation.
  const expiresAt = created + 31 * 24 * 60 * 60 * 1000;
  const remainingMs = expiresAt - Date.now();
  return { expiresAt, remainingMs, days: Math.ceil(remainingMs / (24 * 60 * 60 * 1000)) };
}

function OwnerPropertyCard({
  property,
  onArchive,
  onRestore,
  onBoost,
  actionBusy,
  boostBusy,
  boopsBalance,
}: {
  property: Property;
  onArchive: (property: Property) => void;
  onRestore: (property: Property) => void;
  onBoost: (property: Property) => void;
  actionBusy: boolean;
  boostBusy: boolean;
  boopsBalance: number | null;
}) {
  const { t, formatDate, locale } = useI18n();

  const image = property.images?.[0]?.url;

  const state = listingState(property, t);

  const StatusIcon = state.icon;

  const pricePerSquareMeter =
    property.area > 0
      ? Math.round(Number(property.price) / property.area)
      : undefined;
  const expiry = property.status === "active" && property.publishing === "ACTIVE"
    ? listingExpiry(property.createdAt)
    : null;
  const remainingDaysKey = expiry && locale === "ru"
    ? (expiry.days % 10 === 1 && expiry.days % 100 !== 11 ? "myListings.daysRemainingOne" : expiry.days % 10 >= 2 && expiry.days % 10 <= 4 && (expiry.days % 100 < 12 || expiry.days % 100 > 14) ? "myListings.daysRemainingFew" : "myListings.daysRemainingMany")
    : expiry && locale === "en" && expiry.days === 1
      ? "myListings.daysRemainingOne"
      : "myListings.daysRemaining";

  return (
    <article
      className={`owner-property-card ${
        state.key === "archived"
          ? "is-archived"
          : state.key === "expired"
            ? "is-expired"
            : ""
      }`}
    >
      <Link
        href={`/properties/${property.id}`}
        className="owner-property-image"
        aria-label={`${t("common.viewProperty")}: ${property.title}`}
      >
        {image ? (
          <img
            src={image}
            alt={property.title}
          />
        ) : (
          <div className="owner-property-placeholder" />
        )}

        <div className="owner-property-image-top">
          <span>
            {categoryLabels[property.category] ||
              property.category}
          </span>

          {property.listing && (
            <span>
              {getListingLabel(property.listing)}
            </span>
          )}

          {property.boops &&
            property.status === "active" &&
            property.publishing === "ACTIVE" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-900 shadow-sm">
                <Sparkles size={11} aria-hidden="true" />
                BOOST
              </span>
            )}
        </div>

        <span
          className={`owner-status-badge is-${state.key}`}
        >
          <StatusIcon size={13} />
          {state.label}
        </span>

        <div className="owner-property-price">
          <small>
            {t("common.price")}
          </small>

          <strong>
            {priceOf(property)}
          </strong>

          {pricePerSquareMeter && (
            <span>
              {t("property.pricePerSquareMeter", {
                price: formatMoney(
                  pricePerSquareMeter,
                  property.currency,
                ),
              })}
            </span>
          )}
        </div>
      </Link>

      <div className="owner-property-content">
        <Link
          href={`/properties/${property.id}`}
          className="owner-property-title"
        >
          <h2>
            {property.title}
          </h2>

          <p>
            <MapPin size={14} />
            {cityOf(property.city)}
          </p>
        </Link>

        <div className="owner-property-facts">
          <span>
            <BedDouble size={15} />
            {property.rooms} {t("common.rooms")}
          </span>

          <span>
            <Maximize2 size={15} />
            {property.area} m²
          </span>

          <span>
            <Eye size={15} />
            {property.views} {t("common.views")}
          </span>
        </div>
        {expiry && (
          <p className={`${styles.listingExpiry}${expiry.days <= 3 ? ` ${styles.isWarning}` : ""}${expiry.remainingMs <= 0 ? ` ${styles.isExpired}` : ""}`}>
            <Clock3 size={14} aria-hidden="true" />
            <span>{t("myListings.expiresOn", { date: formatDate(new Date(expiry.expiresAt), { year: "numeric", month: "short", day: "numeric" }) })}</span>
            <strong>{expiry.remainingMs <= 0 ? t("myListings.termExpired") : expiry.remainingMs < 24 * 60 * 60 * 1000 ? t("myListings.lessThanDay") : t(remainingDaysKey, { count: expiry.days })}</strong>
          </p>
        )}
      </div>

      <footer className="owner-property-actions">
        <Link
          href={`/properties/${property.id}`}
          className="btn-primary"
        >
          <ExternalLink size={15} />
          {t("myListings.view")}
        </Link>

        <Link
          href={`/my-properties/${property.id}/analytics`}
          className="btn-secondary"
          aria-label={`${t("myListings.analytics")}: ${property.title}`}
        >
          <BarChart3 size={15} />
          {t("myListings.analytics")}
        </Link>

        <Link
          href={`/properties/${property.id}/edit`}
          className="btn-secondary"
        >
          <Pencil size={15} />
          {t("myListings.edit")}
        </Link>

        {property.boops &&
        property.status === "active" &&
        property.publishing === "ACTIVE" ? (
          <span className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
            <Sparkles size={15} aria-hidden="true" />
            {t("myListings.boostActive")}
          </span>
        ) : property.status === "active" &&
          property.publishing === "ACTIVE" ? (
          boopsBalance === 0 ? (
            <Link
              href="/subscription"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#dbc4a9] bg-[#fbf5ed] px-3 py-2 text-sm font-semibold text-[#65482f] transition hover:bg-[#f3e7d8]"
              aria-label={t("myListings.getBoosts")}
            >
              <Sparkles size={15} aria-hidden="true" />
              {t("myListings.getBoosts")}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => onBoost(property)}
              disabled={
                actionBusy ||
                boostBusy ||
                boopsBalance === null
              }
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#765638] bg-[#4b3628] px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#634832] disabled:cursor-not-allowed disabled:opacity-60"
              aria-label={`${t("myListings.boostListing")}: ${property.title}`}
            >
              {boostBusy ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Sparkles size={15} aria-hidden="true" />
              )}

              {boostBusy
                ? t("myListings.activatingBoost")
                : boopsBalance === null
                  ? t("myListings.loadingBalance")
                  : t("myListings.boostListing")}
            </button>
          )
        ) : null}

        {property.status === "archived" ? (
          <button
            type="button"
            onClick={() => onRestore(property)}
            disabled={actionBusy}
            className="owner-restore-action"
          >
            <ArchiveRestore size={15} />

            {actionBusy
              ? t("common.loading")
              : t("myListings.restore")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onArchive(property)}
            disabled={actionBusy}
            className="owner-archive-action"
          >
            <Archive size={15} />

            {actionBusy
              ? t("common.loading")
              : t("myListings.archive")}
          </button>
        )}
      </footer>
    </article>
  );
}

export function OwnerListingsPage() {
  const { t } = useI18n();
  const {
    subscription,
    loading: subscriptionLoading,
    refresh: refreshSubscription,
  } = useSubscription();

  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [limitError, setLimitError] = useState(false);
  const [notice, setNotice] = useState("");
  const [boostBalanceOverride, setBoostBalanceOverride] = useState<number | null>(null);

  const [filter, setFilter] =
    useState<OwnerFilter>("all");

  const [sort, setSort] =
    useState<OwnerSort>("newest");

  const [archiveTarget, setArchiveTarget] =
    useState<Property | null>(null);

  const [actionId, setActionId] =
    useState<number | null>(null);

  const subscriptionBoopsBalance = subscriptionLoading
    ? null
    : subscription
      ? Math.max(0, Number(subscription.boopsCount ?? 0))
      : null;
  const boopsBalance = boostBalanceOverride ?? subscriptionBoopsBalance;

  const [boostTarget, setBoostTarget] =
    useState<Property | null>(null);

  const [boostBusyId, setBoostBusyId] =
    useState<number | null>(null);

  const load = () => {
    setLoading(true);
    setError("");
    setLimitError(false);

    propertiesApi
      .mine()
      .then(setItems)
      .catch((reason) => setError(apiMessage(reason)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const counts = useMemo(
    () => ({
      all: items.length,

      published: items.filter(
        (item) => matchesFilter(item, "published"),
      ).length,

      pending: items.filter(
        (item) => matchesFilter(item, "pending"),
      ).length,

      rejected: items.filter(
        (item) => matchesFilter(item, "rejected"),
      ).length,

      archived: items.filter(
        (item) => matchesFilter(item, "archived"),
      ).length,

      expired: items.filter(
        (item) => matchesFilter(item, "expired"),
      ).length,
    }),
    [items],
  );

  const visibleItems = useMemo(
    () =>
      sortListings(
        items.filter((item) =>
          matchesFilter(item, filter),
        ),
        sort,
      ),
    [filter, items, sort],
  );

  const filters: Array<{
    key: OwnerFilter;
    label: string;
  }> = [
    {
      key: "all",
      label: t("myListings.all"),
    },
    {
      key: "published",
      label: t("myListings.published"),
    },
    {
      key: "pending",
      label: t("myListings.pending"),
    },
    {
      key: "rejected",
      label: t("myListings.rejected"),
    },
    {
      key: "archived",
      label: t("myListings.archived"),
    },
    {
      key: "expired",
      label: t("myListings.expired"),
    },
  ];

  const archive = async () => {
    if (!archiveTarget) {
      return;
    }

    setActionId(archiveTarget.id);
    setNotice("");

    try {
      await propertiesApi.archive(archiveTarget.id);

      setNotice(t("myListings.archived"));
      setArchiveTarget(null);

      load();
    } catch (reason) {
      setError(apiMessage(reason));
      setArchiveTarget(null);
    } finally {
      setActionId(null);
    }
  };

  const restore = async (property: Property) => {
    setActionId(property.id);
    setNotice("");
    setError("");
    setLimitError(false);

    try {
      await propertiesApi.restore(property.id);

      setNotice(t("myListings.restore"));
      load();
    } catch (reason) {
      const message = apiMessage(reason);

      const status = (
        reason as {
          response?: {
            status?: number;
          };
        }
      ).response?.status;

      const reachedLimit =
        status === 403 &&
        /limit|subscription|active propert/i.test(message);

      setLimitError(reachedLimit);

      setError(
        reachedLimit
          ? t("subscription.listingLimitCopy")
          : message,
      );
    } finally {
      setActionId(null);
    }
  };

  const activateBoost = async () => {
    if (!boostTarget) {
      return;
    }

    const target = boostTarget;

    setBoostBusyId(target.id);
    setError("");
    setNotice("");

    try {
      const result =
        await propertiesApi.activateBoops(target.id);

      setItems((current) =>
        current.map((item) =>
          item.id === target.id
            ? { ...item, boops: true }
            : item,
        ),
      );

      setBoostBalanceOverride(
        Math.max(0, Number(result.boopsRemaining)),
      );
      void refreshSubscription().finally(() => setBoostBalanceOverride(null));

      setNotice(
        t("myListings.boostActivated", { title: target.title }),
      );

      setBoostTarget(null);
    } catch (reason) {
      setError(apiMessage(reason));
      setBoostTarget(null);
      void refreshSubscription();
    } finally {
      setBoostBusyId(null);
    }
  };

  const emptyCopy: Record<
    Exclude<OwnerFilter, "all">,
    [string, string]
  > = {
    published: [
      t("myListings.noListings"),
      t("myListings.copy"),
    ],

    pending: [
      t("myListings.noListings"),
      t("myListings.copy"),
    ],

    rejected: [
      t("myListings.noListings"),
      t("myListings.copy"),
    ],

    archived: [
      t("myListings.noListings"),
      t("myListings.copy"),
    ],

    expired: [
      t("myListings.noExpiredListings"),
      t("myListings.expiredCopy"),
    ],
  };

  return (
    <main className={`${styles.ownerPage} owner-listings-page`}>
      <div className="shell owner-listings-shell">
        <section className="owner-workspace-hero">
          <header className="owner-listings-intro">
            <div>
              <p className="eyebrow">
                {t("myListings.eyebrow")}
              </p>

              <h1>
                {t("myListings.title")}
              </h1>

              <p>
                {t("myListings.copy")}
              </p>
            </div>

            <div className="owner-intro-actions">
              <Link
                href="/my-properties/map"
                className="btn-secondary"
              >
                <Map size={16} />
                {t("myListings.mapView")}
              </Link>

              <Link
                href="/properties/create"
                className="btn-primary"
              >
                <Plus size={16} />
                {t("myListings.createListing")}
              </Link>
            </div>
          </header>

          <div className="owner-summary-row">
            <span>
              <b>{t("myListings.all")}</b>
              <strong>
                {loading ? "—" : counts.all}
              </strong>
            </span>

            <span>
              <b>{t("myListings.published")}</b>
              <strong>
                {loading ? "—" : counts.published}
              </strong>
            </span>

            <span>
              <b>{t("myListings.pending")}</b>
              <strong>
                {loading ? "—" : counts.pending}
              </strong>
            </span>

            <span>
              <b>{t("myListings.rejected")}</b>
              <strong>
                {loading ? "—" : counts.rejected}
              </strong>
            </span>

            <span>
              <b>{t("myListings.archived")}</b>
              <strong>
                {loading ? "—" : counts.archived}
              </strong>
            </span>

            <span>
              <b>{t("myListings.expired")}</b>
              <strong>
                {loading ? "—" : counts.expired}
              </strong>
            </span>
          </div>
        </section>

        <section className={`${styles.boostPanel} mb-6 flex flex-col gap-3 rounded-2xl border border-[#e8d7c3] bg-gradient-to-r from-[#fffaf3] via-white to-[#f8efe3] p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5`}>
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#4b3628] text-[#f8d9a8] shadow-sm">
              <Sparkles size={20} aria-hidden="true" />
            </span>

            <div>
              <h2 className="font-bold text-[#3f2e22]">
                {t("myListings.listingBoosts")}
              </h2>

              <p className="mt-1 text-sm text-[#806c5a]">
                {t("myListings.boostsCopy")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:justify-end">
            <div className="min-w-24 rounded-xl border border-[#ead9c5] bg-white px-4 py-2 text-center">
              <strong className="block text-2xl font-extrabold tabular-nums text-[#4b3628]">
                {boopsBalance === null ? "—" : boopsBalance}
              </strong>

              <span className="text-xs font-medium text-[#806c5a]">
                {t("myListings.available")}
              </span>
            </div>

            <Link
              href="/subscription"
              className="btn-secondary"
            >
              {t("myListings.getMore")}
            </Link>
          </div>
        </section>

        <section className="owner-listings-section">
          <div className="owner-listings-section-head">
            <div>
              <h2>
                {t("myListings.title")}
              </h2>

              <p>
                {loading
                  ? t("common.loading")
                  : t("search.listingsFound", {
                      count: visibleItems.length,
                    })}
              </p>
            </div>

            <p>
              {t("myListings.copy")}
            </p>
          </div>

          <div className="owner-listing-toolbar">
            <div
              className="owner-filter-tabs"
              role="tablist"
              aria-label={t("property.status")}
            >
              {filters.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.key}
                  className={
                    filter === item.key
                      ? "is-active"
                      : ""
                  }
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}

                  <span>
                    {counts[item.key]}
                  </span>
                </button>
              ))}
            </div>

            <label className="owner-sort">
              <span>
                {t("search.sortListings")}
              </span>

              <select
                value={sort}
                onChange={(event) =>
                  setSort(
                    event.target.value as OwnerSort,
                  )
                }
              >
                <option value="newest">
                  {t("search.newest")}
                </option>

                <option value="oldest">
                  {t("search.oldest")}
                </option>

                <option value="price-desc">
                  {t("search.highToLow")}
                </option>

                <option value="price-asc">
                  {t("search.lowToHigh")}
                </option>
              </select>
            </label>
          </div>

          {notice && (
            <p
              className="owner-listings-notice"
              role="status"
            >
              {notice}
            </p>
          )}

          {error && (
            <div
              className="owner-listings-error"
              role="alert"
            >
              <p>{error}</p>

              <button
                type="button"
                onClick={load}
              >
                Try again
              </button>

              {limitError && (
                <Link
                  href="/subscription"
                  className="btn-secondary"
                >
                  {t("subscription.viewPlans")}
                </Link>
              )}
            </div>
          )}

          {!error && (
            <div className="owner-property-grid">
              {loading
                ? [1, 2, 3].map((item) => (
                    <div
                      className="owner-property-skeleton"
                      key={item}
                    />
                  ))
                : visibleItems.map((property) => (
                    <OwnerPropertyCard
                      key={property.id}
                      property={property}
                      onArchive={setArchiveTarget}
                      onRestore={restore}
                      onBoost={setBoostTarget}
                      boostBusy={boostBusyId === property.id}
                      boopsBalance={boopsBalance}
                      actionBusy={actionId === property.id}
                    />
                  ))}
            </div>
          )}

          {!loading &&
            !error &&
            !items.length && (
              <div className="owner-listings-empty">
                <LayoutGrid size={28} />

                <h2>
                  {t("myListings.noListings")}
                </h2>

                <p>
                  {t("myListings.copy")}
                </p>

                <Link
                  href="/properties/create"
                  className="btn-primary"
                >
                  <Plus size={16} />
                  {t("myListings.createListing")}
                </Link>
              </div>
            )}

          {!loading &&
            !error &&
            items.length > 0 &&
            !visibleItems.length && (
              <div className="owner-listings-empty compact">
                <h2>
                  {filter === "all"
                    ? t("myListings.noListings")
                    : emptyCopy[filter][0]}
                </h2>

                <p>
                  {filter === "all"
                    ? t("myListings.copy")
                    : emptyCopy[filter][1]}
                </p>
              </div>
            )}
        </section>

        {boostTarget && (
          <div
            className="owner-confirm-backdrop"
            role="presentation"
          >
            <section
              className="owner-confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="boost-confirm-title"
            >
              <p className="eyebrow">
                {t("myListings.promotion")}
              </p>

              <h2 id="boost-confirm-title">
                {t("myListings.boostConfirmTitle")}
              </h2>

              <p>
                {t("myListings.boostConfirmCopy", { title: boostTarget.title })}
              </p>

              <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#ead9c5] bg-[#fffaf3] p-3">
                <Sparkles
                  size={20}
                  className="text-[#8e6037]"
                  aria-hidden="true"
                />

                <div>
                  <strong className="block text-[#4b3628]">
                    {t("myListings.boostsAvailable", { count: boopsBalance ?? "—" })}
                  </strong>

                  <span className="text-sm text-[#806c5a]">
                    {t("myListings.balanceAfter", {
                      count: boopsBalance === null ? "—" : Math.max(0, boopsBalance - 1),
                    })}
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={boostBusyId !== null}
                  onClick={() => setBoostTarget(null)}
                >
                  {t("common.cancel")}
                </button>

                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    boostBusyId !== null ||
                    boopsBalance === null ||
                    boopsBalance < 1
                  }
                  onClick={() => void activateBoost()}
                >
                  {boostBusyId === boostTarget.id
                    ? t("myListings.activatingBoost")
                    : (
                        <>
                          <Sparkles size={15} />
                          {t("myListings.confirmBoost")}
                        </>
                      )}
                </button>
              </div>
            </section>
          </div>
        )}

        {archiveTarget && (
          <div
            className="owner-confirm-backdrop"
            role="presentation"
          >
            <section
              className="owner-confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="archive-title"
            >
              <p className="eyebrow">
                {t("myListings.archive")}
              </p>

              <h2 id="archive-title">
                {t("myListings.archive")}
              </h2>

              <p>
                {t("myListings.copy")}
              </p>

              <div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={actionId !== null}
                  onClick={() => setArchiveTarget(null)}
                >
                  {t("common.cancel")}
                </button>

                <button
                  type="button"
                  className="owner-archive-action"
                  disabled={actionId !== null}
                  onClick={archive}
                >
                  {actionId
                    ? t("common.loading")
                    : t("myListings.archive")}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
