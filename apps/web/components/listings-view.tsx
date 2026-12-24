"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ArrowRight,
  Heart,
  Map,
  RotateCcw,
  Search,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import {
  apiMessage,
  isCanceledRequest,
  propertiesApi,
  userApi,
} from "@/lib/api";
import type {
  Property,
  PropertyFeature,
  SearchParams,
} from "@/types/models";
import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/context/i18n-context";

import {
  categoryLabels,
  cityOf,
  getFeatureLabel,
  getListingLabel,
  getSortOptions,
  isPublicProperty,
} from "./property-presentation";

import {
  PropertyCard,
  PropertySkeleton,
} from "./property-card";

import { SearchForm } from "./search-form";
import { CustomSelect } from "./custom-select";
import { OwnerListingsPage } from "./owner-listings-page";
import styles from "./properties-catalog.module.css";
import favoritesStyles from "./favorites-page.module.css";

type ListingsViewProps = {
  kind: string;
};

type CatalogKind = "properties" | "favorites";

export function ListingsView({ kind }: ListingsViewProps) {
  if (kind === "my-properties") {
    return (
      <RequireLogin>
        <OwnerListingsPage />
      </RequireLogin>
    );
  }

  if (kind === "favorites") {
    return (
      <RequireLogin>
        <PropertiesCatalog kind="favorites" />
      </RequireLogin>
    );
  }

  return <PropertiesCatalog kind="properties" />;
}

function RequireLogin({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { t } = useI18n();

  if (loading) {
    return (
      <main className={styles.catalogPage}>
        <div className={`shell ${styles.catalogShell}`}>
          <div
            className={`${styles.skeletonPulse} ${styles.loginSkeleton}`}
          />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className={styles.catalogPage}>
        <div className={`shell ${styles.loginRequired}`}>
          <span className={styles.loginIcon}>
            <UserRound size={28} />
          </span>

          <h1>{t("auth.welcomeBack")}</h1>
          <p>{t("auth.signInCopy")}</p>

          <Link href="/login" className={styles.loginButton}>
            {t("navigation.logIn")}
            <ArrowRight size={16} />
          </Link>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}

function PropertiesCatalog({
  kind,
}: {
  kind: CatalogKind;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const { t } = useI18n();

  const query = params.toString();

  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const isFavorites = kind === "favorites";


  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    setCurrentPage(1);
    setHasNextPage(false);

    try {
      if (isFavorites) {
        const favorites = await userApi.favorites(signal);

        setItems(
          favorites
            .map((favorite) => favorite.property)
            .filter(isPublicProperty),
        );

        return;
      }

      if (query) {
        const data: SearchParams = {};
        const parsed = new URLSearchParams(query);

        const numericKeys = new Set([
          "minPrice",
          "maxPrice",
          "rooms",
          "area",
          "minArea",
          "maxArea",
          "bedrooms",
          "bathrooms",
          "floor",
          "minFloor",
          "maxFloor",
          "constructionYear",
          "minConstructionYear",
          "maxConstructionYear",
        ]);

        parsed.forEach((value, key) => {
          if (numericKeys.has(key)) {
            (data as Record<string, number>)[key] =
              Number(value);
          } else {
            (data as Record<string, string>)[key] =
              value;
          }
        });

        const result = await propertiesApi.search(data, signal);

        setItems(result.filter(isPublicProperty));
        return;
      }

      // Public catalog: first page.
      const result = await propertiesApi.getPaginated(
        1,
        30,
        signal,
      );

      setItems(result.data.filter(isPublicProperty));
      setCurrentPage(result.page);
      setHasNextPage(result.hasNextPage);
    } catch (reason) {
      if (isCanceledRequest(reason)) return;
      setError(apiMessage(reason));
      setItems([]);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [isFavorites, query]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load]);


  const loadMore = useCallback(async () => {
    if (
      isFavorites ||
      query ||
      loading ||
      loadingMore ||
      !hasNextPage
    ) {
      return;
    }

    setLoadingMore(true);
    setError("");

    try {
      const nextPage = currentPage + 1;

      const result = await propertiesApi.getPaginated(
        nextPage,
        30,
      );

      setItems((previous) => {
        const existingIds = new Set(
          previous.map((property) => property.id),
        );

        const newProperties = result.data
          .filter(isPublicProperty)
          .filter((property) => !existingIds.has(property.id));

        return [...previous, ...newProperties];
      });

      setCurrentPage(result.page);
      setHasNextPage(result.hasNextPage);
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setLoadingMore(false);
    }
  }, [
    isFavorites,
    query,
    loading,
    loadingMore,
    hasNextPage,
    currentPage,
  ]);

  const sortedItems = useMemo(() => {
    if (isFavorites) {
      return items;
    }

    return items
      .map((property, index) => ({
        property,
        index,
      }))
      .sort((first, second) => {
        const boostDifference =
          Number(Boolean(second.property.boops)) -
          Number(Boolean(first.property.boops));

        return boostDifference || first.index - second.index;
      })
      .map(({ property }) => property);
  }, [items, isFavorites]);

  const canShowFeatured = !isFavorites;

  const allBoostedItems = useMemo(
    () =>
      sortedItems.filter((property) =>
        Boolean(property.boops),
      ),
    [sortedItems],
  );

  const featuredItems = useMemo(
    () =>
      canShowFeatured
        ? allBoostedItems
        : [],
    [allBoostedItems, canShowFeatured],
  );

  const showFeatured =
    !loading &&
    !error &&
    featuredItems.length > 0;

  const featuredIds = useMemo(
    () =>
      new Set(
        featuredItems.map((property) => property.id),
      ),
    [featuredItems],
  );

  const catalogItems = useMemo(() => {
    if (canShowFeatured) {
      return sortedItems.filter(
        (property) => !featuredIds.has(property.id),
      );
    }

    return sortedItems;
  }, [canShowFeatured, featuredIds, sortedItems]);

  const chips = useMemo(() => {
    if (isFavorites) {
      return [];
    }

    const visibleFilterKeys = [
      "city",
      "category",
      "listing",
      "rooms",
      "minPrice",
      "maxPrice",
      "currency",
      "bedrooms",
      "bathrooms",
      "floor",
      "minFloor",
      "maxFloor",
      "constructionYear",
      "minConstructionYear",
      "maxConstructionYear",
      "area",
      "minArea",
      "maxArea",
      "features",
    ];

    return Array.from(
      new URLSearchParams(query).entries(),
    )
      .filter(
        ([key, value]) =>
          Boolean(value) &&
          visibleFilterKeys.includes(key),
      )
      .map(([key, value]) => ({
        key,
        value,
        label: getFilterLabel(key, value, t),
      }));
  }, [isFavorites, query, t]);

  const removeFilter = (key: string) => {
    const next = new URLSearchParams(query);
    next.delete(key);

    router.replace(
      `/properties${next.size ? `?${next.toString()}` : ""}`,
    );
  };

  const clearFilters = () => {
    router.replace("/properties");
  };

  const updateSort = (value: string) => {
    const next = new URLSearchParams(query);

    if (value) {
      next.set("sort", value);
    } else {
      next.delete("sort");
    }

    router.replace(
      `/properties${next.size ? `?${next.toString()}` : ""}`,
      { scroll: false },
    );
  };

  const sortValue = params.get("sort") ?? "";
  const mapHref = `/map${query ? `?${query}` : ""}`;
  const displayedCount = showFeatured
    ? catalogItems.length
    : sortedItems.length;

  if (isFavorites) {
    return (
      <FavoritesCollection
        items={sortedItems}
        loading={loading}
        error={error}
        retry={load}
        onRemoved={(propertyId) => {
          setItems((current) =>
            current.filter(
              (property) => property.id !== propertyId,
            ),
          );
        }}
      />
    );
  }

  return (
    <main className={styles.catalogPage}>
      <div className={`shell ${styles.catalogShell}`}>
        <section className={styles.catalogHero}>
          <div
            className={styles.catalogHeroGlow}
            aria-hidden="true"
          />

          <div className={styles.catalogHeroCopy}>
            <p className={styles.catalogEyebrow}>
              {isFavorites
                ? t("favorites.title")
                : t("search.properties")}
            </p>

            <h1>
              {isFavorites
                ? t("favorites.title")
                : t("search.title")}
            </h1>

            <p className={styles.catalogHeroSubtitle}>
              {isFavorites
                ? t("favorites.copy")
                : t("search.subtitle")}
            </p>

            {!loading && !error && (
              <p className={styles.catalogHeroResult}>
                {t("search.listingsFound", {
                  count: sortedItems.length,
                })}
              </p>
            )}
          </div>

          {!isFavorites && (
            <div
              className={styles.catalogHeroMark}
              aria-hidden="true"
            >
              <span>AM</span>
              <div>
                <strong>Armenia</strong>
                <small>Rentora</small>
              </div>
            </div>
          )}
        </section>

        {!isFavorites && (
          <section className={styles.catalogSearchWrapper}>
            <div className={styles.catalogSearchIntro}>
              <h2>{t("search.searchHomes")}</h2>

              <Link
                href={mapHref}
                className={styles.catalogInlineMapLink}
              >
                <Map size={16} />
                {t("navigation.map")}
              </Link>
            </div>

            <SearchForm
              compact
              submitPath="/properties"
            />

            <nav
              className={styles.catalogQuickLinks}
              aria-label={t("search.popularCities")}
            >
              <Link href="/properties?city=YEREVAN">
                {cityOf("YEREVAN")}
              </Link>

              <Link href="/properties?city=GYUMRI">
                {cityOf("GYUMRI")}
              </Link>

              <Link href="/properties?city=DILIJAN">
                {cityOf("DILIJAN")}
              </Link>

              <Link href="/properties?city=SEVAN">
                {cityOf("SEVAN")}
              </Link>
              <Link href="/properties?city=IJEVAN">
                {cityOf("IJEVAN")}
              </Link>
            </nav>
          </section>
        )}

        {showFeatured && (
          <section
            className={styles.featuredSection}
            aria-labelledby="featured-homes-title"
          >
            <div className={styles.featuredHeader}>
              <div className={styles.featuredHeadingCopy}>
                <p className={styles.featuredEyebrow}>
                  <Sparkles size={14} />
                  {t("search.promoted")}
                </p>

                <h2
                  id="featured-homes-title"
                  className={styles.featuredTitle}
                >
                  {t("search.featuredHomes")}
                </h2>
              </div>

              <span className={styles.featuredCount}>
                <Sparkles size={14} />
                {featuredItems.length}
              </span>
            </div>

            <div
              className={`${styles.propertyGrid} ${styles.featuredGrid}`}
            >
              {featuredItems.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                />
              ))}
            </div>
          </section>
        )}

        <section className={styles.resultsSection}>
          <header className={styles.resultsHeader}>
            <div className={styles.resultsTitleRow}>
              <h2>
                {isFavorites
                  ? t("favorites.title")
                  : showFeatured
                    ? t("search.moreHomes")
                    : t("search.availableHomes")}
              </h2>

              {!loading && (
                <span className={styles.resultsCount}>
                  {displayedCount}
                </span>
              )}
            </div>

            <div className={styles.resultsActions}>
              {!isFavorites && (
                <div className={styles.sortControl}>
                  <CustomSelect
                    value={sortValue}
                    onChange={updateSort}
                    placeholder={t("search.sortBy")}
                    ariaLabel={t("search.sortListings")}
                    options={getSortOptions()}
                  />
                </div>
              )}

              {!isFavorites && query && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={styles.resetButton}
                  aria-label={t("search.clearFilters")}
                >
                  <RotateCcw size={15} />
                  <span>{t("search.clearFilters")}</span>
                </button>
              )}

              <Link
                href={mapHref}
                className={styles.mapButton}
                aria-label={t("navigation.map")}
              >
                <Map size={16} />
                <span>{t("navigation.map")}</span>
              </Link>
            </div>
          </header>

          {chips.length > 0 && (
            <div className={styles.activeFilters}>
              {chips.map((chip) => (
                <button
                  type="button"
                  key={`${chip.key}-${chip.value}`}
                  onClick={() => removeFilter(chip.key)}
                  aria-label={`${t("search.removeFilter")}: ${chip.label}`}
                >
                  <span>{chip.label}</span>
                  <X size={13} />
                </button>
              ))}
            </div>
          )}

          {error && (
            <div
              className={styles.catalogError}
              role="alert"
            >
              <Search size={22} />

              <div>
                <strong>{error}</strong>
                <button type="button" onClick={() => void load()}>
                  {t("common.tryAgain")}
                </button>
              </div>
            </div>
          )}

          {!error &&
            (loading || catalogItems.length > 0) && (
              <div className={styles.propertyGrid}>
                {loading
                  ? [1, 2, 3, 4, 5, 6].map((item) => (
                    <PropertySkeleton key={item} />
                  ))
                  : catalogItems.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      onFavorite={
                        isFavorites ? () => void load() : undefined
                      }
                    />
                  ))}
              </div>
            )}

          {!loading && !error && items.length === 0 && (
            <div className={styles.catalogEmpty}>
              <span className={styles.emptyIcon}>
                <Search size={24} />
              </span>

              <h3>
                {isFavorites
                  ? t("favorites.empty")
                  : t("search.noListings")}
              </h3>

              <p>
                {isFavorites
                  ? t("favorites.copy")
                  : t("search.emptyHint")}
              </p>

              {!isFavorites && query && (
                <button
                  type="button"
                  onClick={clearFilters}
                >
                  {t("search.clearFilters")}
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}

          {!loading &&
            !error &&
            items.length > 0 &&
            catalogItems.length === 0 &&
            showFeatured && (
              <div className={styles.featuredOnlyNote}>
                <Sparkles size={17} />
                {t("search.allHomesFeatured")}
              </div>
            )}

          {!loading && !error && !query && hasNextPage && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                marginTop: 28,
                marginBottom: 24,
              }}
            >
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className={styles.loginButton}
              >
                {loadingMore
                  ? "Loading..."
                  : "Load more properties"}
              </button>
            </div>
          )}

        </section>
      </div>
    </main>
  );
}

function FavoritesCollection({
  items,
  loading,
  error,
  retry,
  onRemoved,
}: {
  items: Property[];
  loading: boolean;
  error: string;
  retry: () => void;
  onRemoved: (propertyId: number) => void;
}) {
  const { t } = useI18n();

  return (
    <main className={favoritesStyles.page}>
      <div className={`shell ${favoritesStyles.shell}`}>
        <header className={favoritesStyles.header}>
          <div className={favoritesStyles.headerMain}>
            <span className={favoritesStyles.headerIcon} aria-hidden="true">
              <Heart size={20} />
            </span>

            <div className={favoritesStyles.headerCopy}>
              <p>{t("favorites.eyebrow")}</p>
              <h1>{t("favorites.title")}</h1>
              <span>{t("favorites.copy")}</span>
            </div>

            {!loading && !error && (
              <strong className={favoritesStyles.count} aria-live="polite">
                {t("favorites.count", { count: items.length })}
              </strong>
            )}
          </div>

          <div className={favoritesStyles.headerFooter}>
            <p>{t("favorites.removeHint")}</p>

            <Link href="/properties" className={favoritesStyles.exploreLink}>
              {t("favorites.browse")}
              <ArrowRight size={16} />
            </Link>
          </div>
        </header>

        <section
          className={favoritesStyles.content}
          aria-label={t("favorites.title")}
          aria-busy={loading}
        >
          {error && (
            <div className={favoritesStyles.error} role="alert">
              <Search size={22} aria-hidden="true" />
              <div>
                <strong>{error}</strong>
                <button type="button" onClick={retry}>
                  <RotateCcw size={14} />
                  {t("common.tryAgain")}
                </button>
              </div>
            </div>
          )}

          {!error && loading && (
            <div className={favoritesStyles.grid}>
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <PropertySkeleton key={item} />
              ))}
            </div>
          )}

          {!error && !loading && items.length > 0 && (
            <div className={favoritesStyles.grid}>
              {items.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  initiallySaved
                  onFavorite={(saved) => {
                    if (!saved) {
                      onRemoved(property.id);
                    }
                  }}
                />
              ))}
            </div>
          )}

          {!error && !loading && items.length === 0 && (
            <div className={favoritesStyles.empty}>
              <span aria-hidden="true">
                <Heart size={25} />
              </span>
              <h2>{t("favorites.empty")}</h2>
              <p>{t("favorites.emptyCopy")}</p>
              <Link href="/properties">
                {t("favorites.browse")}
                <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function getFilterLabel(
  key: string,
  value: string,
  t: (
    key: string,
    values?: Record<string, string | number>,
  ) => string,
): string {
  switch (key) {
    case "city":
      return cityOf(value);

    case "category":
      return (
        categoryLabels[
        value as keyof typeof categoryLabels
        ] || value
      );

    case "listing":
      return getListingLabel(value as never);

    case "rooms":
      return `${value} ${t("common.rooms")}`;

    case "bedrooms":
      return `${value} ${t("common.bedrooms")}`;

    case "minPrice":
      return `${t("common.from")} ${value}`;

    case "maxPrice":
      return `${t("common.to")} ${value}`;

    case "area":
      return `${value} m²`;

    case "minArea":
      return `${t("common.area")} ${t("common.from").toLowerCase()} ${value} m²`;

    case "maxArea":
      return `${t("common.area")} ${t("common.to").toLowerCase()} ${value} m²`;

    case "floor":
      return `${t("common.floor")} ${value}`;

    case "minFloor":
      return `${t("common.floor")} ${t("common.from").toLowerCase()} ${value}`;

    case "maxFloor":
      return `${t("common.floor")} ${t("common.to").toLowerCase()} ${value}`;

    case "constructionYear":
      return value;

    case "minConstructionYear":
      return `Built from ${value}`;

    case "maxConstructionYear":
      return `Built before ${value}`;

    case "currency":
      return value.toUpperCase();

    case "features":
      return getFeatureLabel(value as PropertyFeature);

    default:
      return value;
  }
}
