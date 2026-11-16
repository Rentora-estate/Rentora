"use client";

import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  BedDouble,
  MapPin,
  Maximize2,
} from "lucide-react";

import type {
  AiPropertyResult,
} from "@/types/models";

import {
  cityOf,
  formatMoney,
} from "./property-presentation";

import { useI18n } from "@/context/i18n-context";
import { getRentoraAiCopy } from "@/lib/rentora-ai-copy";
import styles from "./rentora-ai.module.css";

export function RentoraAiPropertyCard({
  property,
}: {
  property: AiPropertyResult;
}) {
  const { locale } = useI18n();

  const copy =
    getRentoraAiCopy(locale);

  const parsedPrice =
    Number(property.price);

  const formattedPrice =
    Number.isFinite(parsedPrice)
      ? formatMoney(
          parsedPrice,
          property.currency,
        )
      : String(property.price);

  return (
    <Link
      href={`/properties/${property.id}`}
      aria-label={`${copy.viewProperty}: ${property.title}`}
      className={styles.propertyCard}
    >
      <div className={styles.propertyImage}>
        {property.image ? (
          <Image
            src={property.image}
            alt={property.title}
            fill
            sizes="(max-width: 350px) 84px, 100px"
            unoptimized
          />
        ) : (
          <div
            className={styles.propertyPlaceholder}
            role="img"
            aria-label={property.title}
          />
        )}
      </div>

      <div className={styles.propertyBody}>
        <h4>
          {property.title}
        </h4>

        <p className={styles.propertyPrice}>
          {formattedPrice}
        </p>

        <div className={styles.propertyFacts}>
          <span>
            <BedDouble
              size={12}
            />
            {property.rooms}
          </span>

          <span>
            <Maximize2
              size={12}
            />
            {property.area} m²
          </span>

          <span className={styles.propertyCity}>
            <MapPin
              size={12}
            />

            <span className="truncate">
              {cityOf(
                property.city,
              )}
            </span>
          </span>
        </div>

        <span className={styles.propertyAction}>
          {copy.viewProperty}

          <ArrowUpRight
            size={11}
          />
        </span>
      </div>
    </Link>
  );
}
