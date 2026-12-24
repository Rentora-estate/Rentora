"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Map, MapPin } from "lucide-react";

import { useI18n } from "@/context/i18n-context";
import styles from "./city-discovery-section.module.css";

const cities = [
  { code: "YEREVAN", slug: "yerevan", name: "home.cityDiscoveryYerevan", caption: "home.cityDiscoveryYerevanCaption" },
  { code: "GYUMRI", slug: "gyumri", name: "home.cityDiscoveryGyumri", caption: "home.cityDiscoveryGyumriCaption" },
  { code: "VANADZOR", slug: "vanadzor", name: "home.cityDiscoveryVanadzor", caption: "home.cityDiscoveryVanadzorCaption" },
  { code: "DILIJAN", slug: "dilijan", name: "home.cityDiscoveryDilijan", caption: "home.cityDiscoveryDilijanCaption" },
  { code: "SEVAN", slug: "sevan", name: "home.cityDiscoverySevan", caption: "home.cityDiscoverySevanCaption" },
  { code: "TSAGHKADZOR", slug: "tsaghkadzor", name: "home.cityDiscoveryTsaghkadzor", caption: "home.cityDiscoveryTsaghkadzorCaption" },
  { code: "IJEVAN", slug: "ijevan", name: "home.cityDiscoveryIjevan", caption: "home.cityDiscoveryIjevanCaption" },
] as const;

function CityCard({ city, mobile = false }: { city: (typeof cities)[number]; mobile?: boolean }) {
  const { t } = useI18n();
  const name = t(city.name);

  return (
    <article className={`${styles.card} ${mobile ? "home-mobile-city-card" : ""}`}>
      <Image
        src={`/city-guide/${city.slug}.webp`}
        alt=""
        fill
        unoptimized
        className={styles.photo}
        onError={(event) => { event.currentTarget.style.display = "none"; }}
      />
      <div className={styles.cardContent}>
        <h3>{name}</h3>
        <p>{t(city.caption)}</p>
        <div className={styles.actions}>
          <Link href={`/properties?city=${city.code}`} aria-label={`${t("common.listings")} — ${name}`}>
            {t("common.listings")} <ArrowRight size={14} aria-hidden="true" />
          </Link>
          <Link href={`/map?city=${city.code}`} aria-label={`${t("navigation.map")} — ${name}`}>
            <Map size={14} aria-hidden="true" /> {t("navigation.map")}
          </Link>
        </div>
      </div>
    </article>
  );
}

export function CityDiscoverySection() {
  const { t } = useI18n();

  return (
    <>
      <section className={styles.section} aria-labelledby="city-guide-title">
        <div className="shell">
          <div className={styles.header}>
            <div className={styles.heading}>
              <p className={styles.eyebrow}><MapPin size={15} aria-hidden="true" />{t("home.cityDiscoveryEyebrow")}</p>
              <h2 id="city-guide-title">{t("home.cityDiscoveryTitle")}</h2>
              <p className={styles.intro}>{t("home.cityDiscoveryCopy")}</p>
            </div>
            <Link href="/properties" className={styles.allLink}>
              {t("home.cityDiscoveryAllListings")} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className={styles.grid}>
            {cities.map((city) => <CityCard key={city.code} city={city} />)}
          </div>
        </div>
      </section>

      <section className={`home-mobile-city-section ${styles.mobileSection}`} aria-labelledby="mobile-city-guide-title">
        <div className="shell">
          <div className="home-mobile-city-heading mb-7 flex flex-col justify-between gap-5">
            <div>
              <p className="mb-3 text-[11px] font-bold text-[#926b48]">{t("home.cityDiscoveryEyebrow")}</p>
              <h2 id="mobile-city-guide-title" className="text-[30px] font-bold leading-[1.04] tracking-[-0.05em] text-[#38271d]">{t("home.cityDiscoveryTitle")}</h2>
              <p className="mt-3 text-[13px] leading-6 text-[#7f6d5b]">{t("home.cityDiscoveryCopy")}</p>
            </div>
            <div className="flex items-center gap-2">
              <Link href="/properties" className={styles.allLink}>{t("home.cityDiscoveryAllListings")} <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link href="/map" aria-label={t("home.cityDiscoveryViewMap")} className={styles.mobileMapLink}><Map size={17} aria-hidden="true" /></Link>
            </div>
          </div>
          <div className={`home-mobile-city-grid ${styles.mobileGrid}`}>
            {cities.map((city) => <CityCard key={city.code} city={city} mobile />)}
          </div>
        </div>
      </section>
    </>
  );
}
