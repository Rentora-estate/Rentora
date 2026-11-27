"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import {
  MapPin,
  Navigation,
} from "lucide-react";

import type { Property } from "@/types/models";

import {
  cityOf,
} from "./property-card";

import { hasValidCoordinates } from "@/lib/geocoding";

import {
  useI18n,
} from "@/context/i18n-context";

import styles from "./property-experience.module.css";

const DeferredRentoraMap = dynamic(
  () => import("./rentora-map").then((module) => module.RentoraMap),
  { ssr: false },
);

export function PropertyLocation({
  property,
}: {
  property: Property;
}) {
  const { t } =
    useI18n();
  const mapBoundaryRef = useRef<HTMLDivElement>(null);
  const [shouldRenderMap, setShouldRenderMap] = useState(false);

  const coordinates =
    hasValidCoordinates(
      property,
    )
      ? {
          latitude:
            Number(
              property.latitude,
            ),

          longitude:
            Number(
              property.longitude,
            ),
        }
      : null;
  const latitude = coordinates?.latitude;
  const longitude = coordinates?.longitude;

  const locationLabel =
    property.address ||
    cityOf(
      property.city,
    );

  useEffect(() => {
    const boundary = mapBoundaryRef.current;
    if (!coordinates || !boundary || shouldRenderMap) return;

    if (!("IntersectionObserver" in window)) {
      setShouldRenderMap(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setShouldRenderMap(true);
        observer.disconnect();
      },
      { rootMargin: "480px 0px" },
    );

    observer.observe(boundary);
    return () => observer.disconnect();
  }, [latitude, longitude, shouldRenderMap]);

  return (
    <section
      className={`${styles.contentCard} ${styles.locationSection}`}
    >
      <div
        className={
          styles.locationHeader
        }
      >
        <div>
          <p
            className={
              styles.sectionEyebrow
            }
          >
            {t(
              "create.location",
            )}
          </p>

          <h2
            className={
              styles.sectionTitle
            }
          >
            {t(
              "property.address",
            )}
          </h2>

          <p
            className={
              styles.locationAddress
            }
          >
            <MapPin
              size={16}
            />

            {
              locationLabel
            }
          </p>
        </div>

        {coordinates && (
          <Link
            href={`/map?lat=${coordinates.latitude}&lng=${coordinates.longitude}&zoom=15&property=${property.id}`}
            className={
              styles.locationAction
            }
          >
            <Navigation
              size={16}
            />

            {t(
              "property.viewOnMap",
            )}
          </Link>
        )}
      </div>

      {coordinates ? (
        <div
          ref={mapBoundaryRef}
          className={
            styles.locationMapWrap
          }
        >
          <div
            className={
              styles.locationMapTop
            }
          >
            <span>
              <MapPin
                size={13}
              />

              {cityOf(
                property.city,
              )}
            </span>

            <small>
              {coordinates.latitude.toFixed(
                4,
              )}
              ,{" "}
              {coordinates.longitude.toFixed(
                4,
              )}
            </small>
          </div>

          {shouldRenderMap ? (
            <DeferredRentoraMap
              preview
              marker={coordinates}
              initialCenter={coordinates}
              initialZoom={15.25}
              className={styles.locationMap}
            />
          ) : (
            <div className={`${styles.locationMap} ${styles.locationMapPlaceholder}`} role="status">
              <MapPin size={22} />
              <span>{t("map.loadingResults")}</span>
            </div>
          )}
        </div>
      ) : (
        <div
          className={
            styles.locationFallback
          }
        >
          <span>
            <MapPin
              size={20}
            />
          </span>

          <div>
            <strong>
              {t(
                "property.noLocation",
              )}
            </strong>

            <p>
              {t(
                "map.noMappedListingsCopy",
              )}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
