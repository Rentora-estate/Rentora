
"use client";

import Link from "next/link";
import {
  BedDouble,
  Check,
  GitCompare,
  Heart,
  House,
  MapPin,
  Maximize2,
  Sparkles,
} from "lucide-react";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { useState } from "react";

import { apiMessage, userApi } from "@/lib/api";
import type { Property } from "@/types/models";

import { useAuth } from "@/context/auth-context";
import { useCompare } from "@/context/compare-context";
import { useI18n } from "@/context/i18n-context";

import {
  categoryLabels,
  cityOf,
  formatMoney,
  getListingLabel,
  priceOf,
} from "./property-presentation";

import styles from "./properties-catalog.module.css";
import { AgencyBadge } from "./agency-brand";

export const labels = categoryLabels;

export {
  cityOf,
  priceOf,
} from "./property-presentation";

type PropertyCardProps = {
  property: Property;
  onFavorite?: () => void;
};

export function PropertyCard({
  property,
  onFavorite,
}: PropertyCardProps) {
  const { user } = useAuth();
  const { t } = useI18n();

  const {
    toggleProperty,
    isSelected,
  } = useCompare();

  const router = useRouter();

  const [saved, setSaved] = useState(false);
  const [heartAnimating, setHeartAnimating] = useState(false);
  const [error, setError] = useState("");

  // Use the first image that has a valid URL.
  const image = property.images?.find(
    (item) => Boolean(item.url),
  )?.url;

  const selected = isSelected(property.id);

  const boosted = Boolean(
    property.boops &&
      property.status === "active" &&
      property.publishing === "ACTIVE",
  );

  const hasBedrooms = Number(property.bedrooms) > 0;

  const pricePerSquareMeter =
    property.area > 0
      ? Math.round(
          Number(property.price) / property.area,
        )
      : undefined;

  // FAVORITE

  const favorite = async (
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (!user) {
      router.push("/login");
      return;
    }

    try {
      setError("");

      const result = await userApi.toggleFavorite(
        property.id,
      );

      setSaved(result.status === "added");

      setHeartAnimating(true);

      window.setTimeout(() => {
        setHeartAnimating(false);
      }, 450);

      onFavorite?.();
    } catch (reason) {
      setError(apiMessage(reason));
    }
  };

  // COMPARE

  const compare = (
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    toggleProperty(property.id);
  };

  return (
    <article
      aria-label={`${t("common.viewProperty")}: ${property.title}`}
      className={[
        styles.propertyCard,
        boosted ? styles.propertyCardBoosted : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* ==========================================
          TOP TOOLBAR
          BADGES + ACTION BUTTONS
          ========================================== */}

      <div className={styles.propertyCardToolbar}>
        <div className={styles.propertyBadges}>
          {boosted && (
            <span className={styles.propertyBoostBadge}>
              <Sparkles
                size={10}
                aria-hidden="true"
              />
              BOOST
            </span>
          )}

          <span className={styles.propertyTypeBadge}>
            {labels[property.category] || property.category}
          </span>

          {property.listing && (
            <span className={styles.propertyListingBadge}>
              {getListingLabel(property.listing)}
            </span>
          )}
        </div>

        <div className={styles.propertyActions}>
          {/* COMPARE BUTTON */}

          <button
            type="button"
            onClick={compare}
            className={[
              styles.propertyAction,
              selected ? styles.propertyActionActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={
              selected
                ? t("property.removeFromCompare")
                : t("compare.compareProperties")
            }
            aria-pressed={selected}
            title={t("property.compare")}
          >
            {selected ? (
              <Check
                size={15}
                strokeWidth={3}
              />
            ) : (
              <GitCompare size={15} />
            )}
          </button>

          {/* FAVORITE BUTTON */}

          <button
            type="button"
            onClick={favorite}
            className={[
              styles.propertyAction,
              saved ? styles.propertyFavoriteActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={t("property.saveHome")}
            aria-pressed={saved}
            title={t("property.saveHome")}
          >
            <Heart
              size={15}
              className={[
                saved ? styles.propertyHeartFilled : "",
                heartAnimating ? styles.propertyHeartPop : "",
              ]
                .filter(Boolean)
                .join(" ")}
            />
          </button>
        </div>
      </div>

      {/* ==========================================
          PROPERTY CONTENT
          ========================================== */}

      <Link
        href={`/properties/${property.id}`}
        className={styles.propertyCardLink}
      >
        {/* PROPERTY IMAGE */}

        <div className={styles.propertyMedia}>
          {image ? (
            <PropertyMediaImage
              key={image}
              src={image}
              alt={property.title}
            />
          ) : (
            <div
              className={styles.propertyPlaceholder}
              aria-hidden="true"
            >
              <House
                size={36}
                strokeWidth={1.35}
              />
            </div>
          )}
        </div>

        {/* PROPERTY INFORMATION */}

        <div className={styles.propertyBody}>
          {/* PRICE */}

          <div className={styles.propertyPriceBlock}>
            <div className={styles.propertyPriceMain}>
              <span className={styles.propertyPriceLabel}>
                {t("common.price")}
              </span>

              <strong className={styles.propertyPrice}>
                {priceOf(property)}
              </strong>
            </div>

            {pricePerSquareMeter !== undefined && (
              <span className={styles.propertySquarePrice}>
                {formatMoney(
                  pricePerSquareMeter,
                  property.currency,
                )}{" "}
                / m²
              </span>
            )}
          </div>

          {/* TITLE AND LOCATION */}

          <div className={styles.propertyMainInfo}>
            <h3 className={styles.propertyTitle}>
              {property.title}
            </h3>

            <p className={styles.propertyLocation}>
              <MapPin
                size={13}
                aria-hidden="true"
              />

              <span>{cityOf(property.city)}</span>
            </p>

            {property.agency && (
              <span className={styles.propertyAgency}>
                <AgencyBadge agency={property.agency} />
              </span>
            )}
          </div>

          {/* PROPERTY SPECIFICATIONS */}

          <div
            className={[
              styles.propertySpecs,
              !hasBedrooms
                ? styles.propertySpecsTwo
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <span>
              <BedDouble
                size={15}
                aria-hidden="true"
              />

              <strong>{property.rooms}</strong>

              <small>{t("common.rooms")}</small>
            </span>

            <span>
              <Maximize2
                size={15}
                aria-hidden="true"
              />

              <strong>{property.area}</strong>

              <small>m²</small>
            </span>

            {hasBedrooms && (
              <span>
                <BedDouble
                  size={15}
                  aria-hidden="true"
                />

                <strong>{property.bedrooms}</strong>

                <small>{t("property.bedrooms")}</small>
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* ERROR MESSAGE */}

      {error && (
        <p
          className={styles.propertyError}
          role="alert"
        >
          {error}
        </p>
      )}
    </article>
  );
}

/*
 * PROPERTY IMAGE
 *
 * Handles broken image URLs without displaying
 * the browser's broken-image icon or alt text.
 */

function PropertyMediaImage({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={styles.propertyPlaceholder}
        aria-hidden="true"
      >
        <House
          size={36}
          strokeWidth={1.35}
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={styles.propertyImage}
      onError={() => setFailed(true)}
    />
  );
}

/*
 * PROPERTY SKELETON
 */

export function PropertySkeleton() {
  return (
    <div
      className={styles.propertySkeleton}
      aria-hidden="true"
    >
      <div className={styles.propertySkeletonToolbar}>
        <div className={styles.skeletonPulse} />
        <div className={styles.skeletonPulse} />
      </div>

      <div
        className={`${styles.skeletonPulse} ${styles.skeletonImage}`}
      />

      <div className={styles.skeletonBody}>
        <div
          className={`${styles.skeletonPulse} ${styles.skeletonTitle}`}
        />

        <div
          className={`${styles.skeletonPulse} ${styles.skeletonMeta}`}
        />

        <div
          className={`${styles.skeletonPulse} ${styles.skeletonSpecs}`}
        />
      </div>
    </div>
  );
}
