"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Eye,
  GitCompare,
  Heart,
  Map,
  MapPin,
  MessageCircle,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useI18n } from "@/context/i18n-context";
import { apiMessage, isCanceledRequest, propertiesApi } from "@/lib/api";
import type { Property } from "@/types/models";

import { RentoraAiHeroSearch } from "./rentora-ai-hero-search";
import { SearchForm } from "./search-form";
import { PropertyCard, PropertySkeleton } from "./property-card";
import { CityDiscoverySection } from "./city-discovery-section";

import mapStyles from "./home-map-showcase.module.css";
import decisionStyles from "./home-decision-showcase.module.css";
import extraStyles from "./home-extra-sections.module.css";

type DiscoveryMode = "ai" | "manual";

const DeferredRentoraMap = dynamic(
  () => import("./rentora-map").then((module) => module.RentoraMap),
  { ssr: false },
);

const DeferredMarketPulse = dynamic(
  () => import("./market-pulse").then((module) => module.MarketPulse),
  { ssr: false },
);

const mobileFeaturedQuery = "(max-width: 1023px)";
const subscribeMobileFeatured = (callback: () => void) => {
  const query = window.matchMedia(mobileFeaturedQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const getMobileFeaturedSnapshot = () => window.matchMedia(mobileFeaturedQuery).matches;
const getMobileFeaturedServerSnapshot = () => false;

export function HomeView() {
  const { t } = useI18n();

  const [discoveryMode, setDiscoveryMode] =
    useState<DiscoveryMode>("ai");
  const [expandedFeature, setExpandedFeature] = useState<number | null>(null);
  const features = [
    {
      icon: Sparkles,
      title: t("home.featureAiTitle"),
      summary: t("home.featureAiSummary"),
      details: t("home.featureAiDetails"),
      benefits: [t("home.featureAiBenefitOne"), t("home.featureAiBenefitTwo")],
      cta: t("home.featureAiCta"),
      href: "#rentora-ai",
    },
    {
      icon: Map,
      title: t("home.featureMapTitle"),
      summary: t("home.featureMapSummary"),
      details: t("home.featureMapDetails"),
      benefits: [t("home.featureMapBenefitOne"), t("home.featureMapBenefitTwo")],
      cta: t("home.featureMapCta"),
      href: "/map",
    },
    {
      icon: GitCompare,
      title: t("home.featureSavedTitle"),
      summary: t("home.featureSavedSummary"),
      details: t("home.featureSavedDetails"),
      benefits: [t("home.featureSavedBenefitOne"), t("home.featureSavedBenefitTwo")],
      cta: t("home.featureSavedCta"),
      href: "/favorites",
    },
  ];

  return (
    <main className="rentora-home rentora-home--redesign">
      {/* =====================================================
          01 — HERO
      ===================================================== */}
      <section className="rentora-home-hero">
        <div className="shell rentora-home-hero-shell">
          <div className="rentora-home-hero-copy">
            <p className="rentora-home-kicker">
              <Sparkles size={14} aria-hidden="true" />

              {t("home.heroProductEyebrow")}
            </p>

            <h1>
              <span className="min-[1024px]:hidden">{t("home.heroProductTitle")}</span>
              <span className="hidden min-[1024px]:inline">{t("home.heroDesktopTitle")}</span>
            </h1>

            <p className="rentora-home-hero-intro">
              <span className="min-[1024px]:hidden">{t("home.heroProductCopy")}</span>
              <span className="hidden min-[1024px]:inline">{t("home.heroDesktopCopy")}</span>
            </p>

            <div
              id="rentora-ai"
              className="rentora-home-discovery"
              aria-label={t("home.discoveryLabel")}
            >
              <div
                className="rentora-home-discovery-tabs"
                role="tablist"
                aria-label={t("home.discoveryLabel")}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={discoveryMode === "ai"}
                  className={
                    discoveryMode === "ai"
                      ? "is-active"
                      : ""
                  }
                  onClick={() => setDiscoveryMode("ai")}
                >
                  <Sparkles size={15} />

                  {t("home.askAi")}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={discoveryMode === "manual"}
                  className={
                    discoveryMode === "manual"
                      ? "is-active"
                      : ""
                  }
                  onClick={() => setDiscoveryMode("manual")}
                >
                  <SlidersHorizontal size={15} />

                  {t("home.searchManually")}
                </button>
              </div>

              <div className="rentora-home-discovery-body">
                {discoveryMode === "ai" ? (
                  <RentoraAiHeroSearch />
                ) : (
                  <SearchForm />
                )}
              </div>
            </div>
          </div>

          <AiProductDemo compact />
        </div>
      </section>

      {/* =====================================================
          PRODUCT STRIP
      ===================================================== */}
      <section
        className="rentora-home-trust-strip"
        aria-label={t("home.productToolsTitle")}
      >
        <div className="shell">
          <span>
            <Sparkles size={16} aria-hidden="true" />
            {t("home.askAi")}
          </span>

          <span>
            <Map size={16} aria-hidden="true" />
            {t("home.mapSearch")}
          </span>

          <span>
            <GitCompare size={16} aria-hidden="true" />
            {t("home.compareProperties")}
          </span>

          <span>
            <MessageCircle size={16} aria-hidden="true" />
            {t("home.talkDirectly")}
          </span>

          <span>
            <MapPin size={16} aria-hidden="true" />
            {t("home.builtForArmenia")}
          </span>
        </div>
      </section>

      <MobileFeaturedHomes />

      {/* =====================================================
          CITY DISCOVERY — editorial city guide
      ===================================================== */}
      <CityDiscoverySection />
      {/* =====================================================
          02 — MAP DISCOVERY
      ===================================================== */}
      <section className={`${mapStyles.section} home-mobile-map-section`}>
        <div
          className={mapStyles.backgroundGrid}
          aria-hidden="true"
        />

        <div className={`shell ${mapStyles.layout} home-mobile-map-layout`}>
          <div className={`${mapStyles.copy} home-mobile-map-copy`}>
            <p className={mapStyles.eyebrow}>
              <MapPin size={14} aria-hidden="true" />

              {t("home.mapFirstEyebrow")}
            </p>

            <h2 className={mapStyles.title}>
              {t("home.mapFirstTitle")}
            </h2>

            <p className={mapStyles.description}>
              {t("home.mapFirstCopy")}
            </p>

            <Link
              href="/map"
              className={mapStyles.action}
            >
              {t("home.openMap")}

              <ArrowRight size={17} />
            </Link>

            <div className={mapStyles.note}>
              <span className={mapStyles.noteDot} />

              <span>
                {t("home.builtForArmenia")}
              </span>
            </div>
          </div>

          <div className={`${mapStyles.visual} home-mobile-map-visual`}>
            <div
              className={`${mapStyles.backPanel} home-mobile-map-backdrop`}
              aria-hidden="true"
            />

            <div className={mapStyles.mapCard}>
              <div className={mapStyles.mapBadge}>
                <span className={mapStyles.mapBadgeDot} />

                <div>
                  <strong>Armenia</strong>

                  <small>
                    {t("home.mapSearch")}
                  </small>
                </div>
              </div>

              <HomeMapPreview />
            </div>

            <div
              className={`${mapStyles.countryMark} home-mobile-map-country`}
              aria-hidden="true"
            >
              AM
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          03 — WHY RENTORA
      ===================================================== */}
      <section className={extraStyles.featureSection}>
        <div className={`shell ${extraStyles.featureLayout}`}>
          <div className={extraStyles.featureIntro}>
            <p className={extraStyles.lightEyebrow}>
              {t("home.approach")}
            </p>

            <h2 className={extraStyles.featureTitle}>
              {t("home.featureCardsTitle")}
            </h2>

            <p className={extraStyles.featureCopy}>
              {t("home.featureCardsCopy")}
            </p>
          </div>

          <div className={extraStyles.featureGrid}>
            {features.map((feature, index) => (
              <FeatureCard
                key={feature.href}
                {...feature}
                number={`0${index + 1}`}
                expanded={expandedFeature === index}
                onToggle={() => setExpandedFeature((current) => current === index ? null : index)}
              />
            ))}
            <div
              id="home-feature-desktop-details"
              className={extraStyles.featureDesktopDetails}
              hidden={expandedFeature === null}
              aria-labelledby={expandedFeature === null ? undefined : `home-feature-trigger-0${expandedFeature + 1}`}
            >
              {expandedFeature !== null && (
                <>
                  <p>{features[expandedFeature].details}</p>
                  <ul>
                    {features[expandedFeature].benefits.map((benefit) => (
                      <li key={benefit}><Check size={16} aria-hidden="true" />{benefit}</li>
                    ))}
                  </ul>
                  <Link href={features[expandedFeature].href} className={extraStyles.featureAction}>
                    {features[expandedFeature].cta}<ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
          04 — DECISION WORKSPACE
      ===================================================== */}
      <section className={decisionStyles.journeySection}>
        <div className={`shell ${decisionStyles.journeyInner}`}>
          <header className={decisionStyles.journeyHeader}>
            <p className={decisionStyles.journeyEyebrow}>
              {t("home.decisionEyebrow")}
            </p>
            <h2>{t("home.decisionTitle")}</h2>
            <p>{t("home.decisionCopy")}</p>
          </header>

          <div className={decisionStyles.journeyGrid}>
            <DecisionStep
              number="01"
              href="/favorites"
              icon={Heart}
              title={t("home.decisionSave")}
              copy={t("home.decisionSaveCopy")}
              action={t("home.decisionOpenSaved")}
            />
            <DecisionStep
              number="02"
              href="/compare"
              icon={GitCompare}
              title={t("home.decisionCompare")}
              copy={t("home.decisionCompareCopy")}
              action={t("home.decisionOpenCompare")}
            />
            <DecisionStep
              number="03"
              href="/messages"
              icon={MessageCircle}
              title={t("home.decisionMessage")}
              copy={t("home.decisionMessageCopy")}
              action={t("home.decisionOpenMessages")}
            />
          </div>
        </div>
      </section>

      {/* =====================================================
          05 — FOR OWNERS
      ===================================================== */}
      <section className={`${extraStyles.ownerSection} home-mobile-owner-section`}>
        <div className={`shell ${extraStyles.ownerLayout} home-mobile-owner-layout`}>
          <div className={`${extraStyles.ownerVisual} home-mobile-owner-visual`}>
            <div
              className={extraStyles.ownerGlow}
              aria-hidden="true"
            />

            <div className={extraStyles.ownerDashboard}>
              <div className={extraStyles.ownerHeader}>
                <div>
                  <span className={extraStyles.ownerBrand}>
                    R
                  </span>

                  <div>
                    <strong>Rentora</strong>

                    <small>
                      {t("home.readyToList")}
                    </small>
                  </div>
                </div>

                <Link
                  href="/properties/create"
                  className={extraStyles.ownerAddMini}
                >
                  <Plus size={14} />

                  {t("home.createListing")}
                </Link>
              </div>

              <div className={extraStyles.ownerStats}>
                <div>
                  <Eye size={16} />
                  <strong>1,924</strong>
                </div>

                <div>
                  <MessageCircle size={16} />
                  <strong>12</strong>
                </div>

                <div>
                  <Heart size={16} />
                  <strong>38</strong>
                </div>
              </div>

              <div className={extraStyles.ownerList}>
                <OwnerListing
                  city={t("home.cityYerevan")}
                  status={t("myListings.published")}
                  views="1,284"
                  active
                />

                <OwnerListing
                  city={t("home.cityGyumri")}
                  status={t("myListings.published")}
                  views="640"
                  active
                />

                <OwnerListing
                  city={t("home.cityDilijan")}
                  status={t("myListings.pending")}
                  views="—"
                />
              </div>

              <div className={extraStyles.ownerChart}>
                <div className={extraStyles.ownerChartTop}>
                  <span>
                    <Eye size={14} />
                    7 days
                  </span>

                  <strong>+24%</strong>
                </div>

                <div className={extraStyles.bars}>
                  <i style={{ height: "32%" }} />
                  <i style={{ height: "47%" }} />
                  <i style={{ height: "41%" }} />
                  <i style={{ height: "66%" }} />
                  <i style={{ height: "58%" }} />
                  <i style={{ height: "78%" }} />
                  <i style={{ height: "92%" }} />
                </div>
              </div>
            </div>
          </div>

          <div className={`${extraStyles.ownerCopy} home-mobile-owner-copy`}>
            <p className={extraStyles.darkEyebrow}>
              {t("home.readyToList")}
            </p>

            <h2 className={extraStyles.ownerTitle}>
              {t("home.listingCtaTitle")}
            </h2>

            <p className={extraStyles.ownerDescription}>
              {t("home.listingCtaCopy")}
            </p>

            <div className={`${extraStyles.ownerBenefits} home-mobile-owner-benefits`}>
              <span>
                <Check size={15} />
                {t("home.talkDirectly")}
              </span>

              <span>
                <Check size={15} />
                {t("home.builtForArmenia")}
              </span>

              <span>
                <Check size={15} />
                {t("home.mapSearch")}
              </span>
            </div>

            <Link
              href="/properties/create"
              className={extraStyles.ownerAction}
            >
              <Plus size={17} />

              {t("home.createListing")}

              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* =====================================================
          06 — RENTORA PULSE
      ===================================================== */}
      <DeferredMarketPulse defer />

      {false && (
      <section className="home-mobile-space-section relative isolate overflow-hidden bg-[#2c2019] py-16 text-[#fff4e7] sm:py-20 lg:py-20">
        {/* Atmospheric background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-[#bd8d5e]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 right-0 h-[30rem] w-[30rem] rounded-full bg-[#e3c29b]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(238,218,192,.3) 1px, transparent 1px), linear-gradient(90deg, rgba(238,218,192,.3) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        <div className="home-mobile-space-layout shell relative grid items-center gap-9 lg:grid-cols-[0.88fr_1.12fr] lg:gap-12">
          {/* Editorial text */}
          <div className="home-mobile-space-copy relative z-10 max-w-xl">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d0a87e]/30 bg-white/[0.04] px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#dfbd94]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#dfbd94]" />
              {t("home.architectureEyebrow")}
            </p>

            <h2 className="max-w-[590px] text-[38px] font-semibold leading-[1.06] tracking-[-0.045em] sm:text-[46px] lg:text-[54px]">
              {t("home.architectureTitle")}
            </h2>

            <p className="mt-5 max-w-md text-[14px] leading-7 text-[#cdb8a2] sm:text-[15px]">
              {t("home.architectureCopy")}
            </p>

            <div className="mt-8 flex flex-wrap gap-2">
              {[
                t("home.architectureTagLayout"),
                t("home.architectureTagLight"),
                t("home.architectureTagFlow"),
              ].map((label, index) => (
                <span
                  key={label}
                  className="rounded-full border border-[#e4c7a5]/20 px-3.5 py-2 text-[10px] font-semibold tracking-[0.06em] text-[#e7cfb3]"
                >
                  <span className="mr-2 text-[#b88d64]">
                    0{index + 1}
                  </span>
                  {label}
                </span>
              ))}
            </div>

            <Link
              href="/properties"
              className="group mt-8 inline-flex min-h-12 items-center gap-3 rounded-full bg-[#e8c79d] px-5 py-3 text-[13px] font-bold text-[#38271b] shadow-[0_8px_25px_rgba(0,0,0,0.18)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#f3d9b7]"
            >
              {t("home.architectureCta")}

              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#513a28] text-[#fff5e8] transition-transform group-hover:translate-x-0.5">
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
          </div>

          {/* Signature illustration */}
          <div className="home-mobile-space-visual relative mx-auto w-full max-w-[760px] min-w-0">
            <div
              aria-hidden="true"
              className="absolute inset-[10%] rounded-full bg-[#cda477]/10 blur-3xl"
            />

            <div className="relative rounded-[28px] border border-[#e7c9a5]/20 bg-[#d8c1a5] p-3 shadow-[0_35px_100px_rgba(0,0,0,0.3)] sm:rounded-[36px] sm:p-5">
              <div
                className="relative overflow-hidden rounded-[22px] bg-[#e9dac6] p-2 sm:p-3"
                style={{
                  backgroundImage:
                    "radial-gradient(#8c6d4d 0.7px, transparent 0.7px)",
                  backgroundSize: "13px 13px",
                }}
              >
                <svg
                  viewBox="0 0 680 500"
                  role="img"
                  aria-labelledby="rentora-space-title rentora-space-desc"
                  className="block h-auto w-full"
                >
                  <title id="rentora-space-title">
                    {t("home.architectureSvgTitle")}
                  </title>
                  <desc id="rentora-space-desc">
                    {t("home.architectureSvgDescription")}
                  </desc>

                  <defs>
                    <linearGradient
                      id="rentora-wall-light"
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#fff4e3" />
                      <stop offset="100%" stopColor="#d9c1a3" />
                    </linearGradient>

                    <linearGradient
                      id="rentora-wall-side"
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#e2c8a7" />
                      <stop offset="100%" stopColor="#b69470" />
                    </linearGradient>

                    <filter
                      id="rentora-space-shadow"
                      x="-30%"
                      y="-30%"
                      width="160%"
                      height="180%"
                    >
                      <feDropShadow
                        dx="0"
                        dy="18"
                        stdDeviation="12"
                        floodColor="#5b4029"
                        floodOpacity=".2"
                      />
                    </filter>
                  </defs>

                  {/* Editorial heading */}
                  <text
                    x="34"
                    y="35"
                    fill="#987654"
                    fontSize="10"
                    fontWeight="700"
                    letterSpacing="2.6"
                  >
                    RENTORA / SPACE STUDY
                  </text>

                  <path
                    d="M34 49H646"
                    stroke="#ad8e6d"
                    strokeOpacity=".35"
                  />

                  {/* Ground shadow */}
                  <ellipse
                    cx="359"
                    cy="345"
                    rx="247"
                    ry="89"
                    fill="#8e6b49"
                    opacity=".17"
                  />

                  {/* Apartment model */}
                  <g filter="url(#rentora-space-shadow)">
                    {/* Ground floor */}
                    <path
                      d="M110 274 L352 135 L594 274 L352 416 Z"
                      fill="#b99875"
                    />

                    <path
                      d="M110 274 L352 135 L594 274 L352 404 Z"
                      fill="#f0e0c9"
                    />

                    {/* Left exterior wall */}
                    <path
                      d="M110 274 L110 174 L352 35 L352 135 Z"
                      fill="url(#rentora-wall-light)"
                      stroke="#77583e"
                      strokeWidth="2"
                    />

                    {/* Right exterior wall */}
                    <path
                      d="M352 135 L352 35 L594 174 L594 274 Z"
                      fill="url(#rentora-wall-side)"
                      stroke="#77583e"
                      strokeWidth="2"
                    />

                    {/* Left wall window */}
                    <path
                      d="M147 230 L147 187 L204 154 L204 197 Z"
                      fill="#b8d0cb"
                      stroke="#8e7255"
                      strokeWidth="3"
                    />
                    <path
                      d="M175 171 L175 214 M147 208 L204 175"
                      stroke="#fff2dc"
                      strokeWidth="2"
                    />

                    {/* Right wall window */}
                    <path
                      d="M443 187 L443 143 L510 181 L510 225 Z"
                      fill="#b8d0cb"
                      stroke="#8b6b4a"
                      strokeWidth="3"
                    />
                    <path
                      d="M477 162 L477 206 M443 165 L510 203"
                      stroke="#fff2dc"
                      strokeWidth="2"
                    />

                    {/* Interior floor zones */}
                    <path
                      d="M110 274 L232 204 L352 274 L231 345 Z"
                      fill="#e8d4b8"
                    />
                    <path
                      d="M232 204 L352 135 L474 204 L352 274 Z"
                      fill="#f4e7d5"
                    />
                    <path
                      d="M352 274 L474 204 L594 274 L472 344 Z"
                      fill="#ddc4a3"
                    />
                    <path
                      d="M231 345 L352 274 L472 344 L352 404 Z"
                      fill="#eddec9"
                    />

                    {/* Interior partition walls */}
                    <path
                      d="M232 204 L232 265 L352 335 L352 274"
                      fill="#c5a580"
                      stroke="#77583e"
                      strokeWidth="2"
                    />
                    <path
                      d="M352 274 L352 335 L472 405 L472 344"
                      fill="#b99570"
                      stroke="#77583e"
                      strokeWidth="2"
                    />

                    {/* Bed */}
                    <path
                      d="M381 196 L434 166 L510 210 L456 241 Z"
                      fill="#b29a7c"
                    />
                    <path
                      d="M386 191 L434 164 L504 204 L456 233 Z"
                      fill="#fbf3e8"
                    />
                    <path
                      d="M397 190 L423 175 L444 188 L418 203 Z"
                      fill="#d7c2a7"
                    />
                    <path
                      d="M428 208 L454 193 L476 206 L450 221 Z"
                      fill="#d7c2a7"
                    />
                    <path
                      d="M386 191 L456 233 L456 241 L386 200 Z"
                      fill="#c4a888"
                    />

                    {/* Living-room sofa */}
                    <path
                      d="M150 283 L201 254 L280 299 L229 329 Z"
                      fill="#75543b"
                    />
                    <path
                      d="M151 274 L201 246 L280 291 L230 320 Z"
                      fill="#a58665"
                    />
                    <path
                      d="M161 270 L201 248 L229 264 L189 287 Z"
                      fill="#d8c1a5"
                    />
                    <path
                      d="M202 293 L242 270 L270 286 L230 309 Z"
                      fill="#d8c1a5"
                    />

                    {/* Coffee table */}
                    <path
                      d="M261 309 L293 291 L329 312 L297 331 Z"
                      fill="#997553"
                    />
                    <path
                      d="M261 303 L293 285 L329 306 L297 325 Z"
                      fill="#f7ebda"
                      stroke="#9f7e5d"
                      strokeWidth="1.5"
                    />

                    {/* Kitchen cabinetry */}
                    <path
                      d="M171 214 L216 188 L270 219 L225 246 Z"
                      fill="#a47f59"
                    />
                    <path
                      d="M171 205 L216 179 L270 210 L225 237 Z"
                      fill="#fbf0df"
                      stroke="#8d6b49"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M189 196 L234 222 M207 186 L252 212"
                      stroke="#c5a887"
                      strokeWidth="1.5"
                    />

                    {/* Island */}
                    <path
                      d="M279 227 L316 206 L355 228 L318 249 Z"
                      fill="#8f6d4c"
                    />
                    <path
                      d="M279 219 L316 198 L355 220 L318 241 Z"
                      fill="#fff4e4"
                      stroke="#9b7957"
                      strokeWidth="1.5"
                    />

                    {/* Decorative plants */}
                    <path
                      d="M501 266 L512 248 L516 267 L527 252 L525 274 Z"
                      fill="#78907a"
                    />
                    <path
                      d="M499 269 L528 269 L523 286 L504 286 Z"
                      fill="#b18b64"
                    />

                    {/* Fine architectural guide lines */}
                    <path
                      d="M110 274 L352 416 L594 274 M232 204 L352 274 L474 204"
                      fill="none"
                      stroke="#7f6043"
                      strokeOpacity=".5"
                      strokeWidth="1.2"
                    />
                  </g>

                  <text
                    x="34"
                    y="464"
                    fill="#987654"
                    fontSize="9"
                    fontWeight="700"
                    letterSpacing="2"
                  >
                    {t("home.architectureDrawingCaption")}
                  </text>

                  <text
                    x="646"
                    y="464"
                    textAnchor="end"
                    fill="#987654"
                    fontSize="9"
                    letterSpacing="1"
                  >
                    01 — 03
                  </text>
                </svg>
              </div>

              {/* Floating editorial labels */}
              <div className="absolute right-5 top-5 rounded-2xl border border-white/70 bg-[#fff8ef]/95 px-3.5 py-3 shadow-[0_12px_28px_rgba(70,47,28,0.15)] backdrop-blur-sm sm:right-8 sm:top-8 sm:px-4">
                <p className="text-[8px] font-extrabold uppercase tracking-[0.17em] text-[#a18567]">
                  {t("home.architectureFloatTopLabel")}
                </p>
                <p className="mt-1 text-[12px] font-bold text-[#493424]">
                  {t("home.architectureFloatTopValue")}
                </p>
              </div>

              <div className="absolute bottom-6 left-5 flex items-center gap-3 rounded-2xl border border-white/70 bg-[#fff8ef]/95 px-3.5 py-3 shadow-[0_12px_28px_rgba(70,47,28,0.15)] backdrop-blur-sm sm:bottom-8 sm:left-8 sm:px-4">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#4d3526] text-[#efd2ae]">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 19V5h16v14M4 10h16M9 5v14M15 10v9"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <div>
                  <p className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-[#a18567]">
                    {t("home.architectureFloatBottomLabel")}
                  </p>
                  <p className="mt-1 text-[11px] font-bold text-[#493424]">
                    {t("home.architectureFloatBottomValue")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}
      </main>
      )
    }


/* =========================================================
      HERO AI
      ========================================================= */

function MobileFeaturedHomes() {
  const { t } = useI18n();
  const enabled = useSyncExternalStore(
    subscribeMobileFeatured,
    getMobileFeaturedSnapshot,
    getMobileFeaturedServerSnapshot,
  );
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();

    propertiesApi
      .featured(controller.signal)
      .then((items) => {
        setProperties(items);
        setError("");
      })
      .catch((cause) => {
        if (isCanceledRequest(cause)) return;
        setError(apiMessage(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, requestVersion]);

  if (!enabled) return null;

  if (!loading && !error && properties.length === 0) {
    return null;
  }

  const retry = () => {
    setLoading(true);
    setError("");
    setRequestVersion((version) => version + 1);
  };

  return (
    <section
      className="home-mobile-featured"
      aria-labelledby="home-mobile-featured-title"
    >
      <div className="shell">
        <div className="home-mobile-featured-heading">
          <div>
            <p>
              <Sparkles size={13} aria-hidden="true" />
              {t("home.discoveryEyebrow")}
            </p>
            <h2 id="home-mobile-featured-title">
              {t("home.discoveryTitle")}
            </h2>
          </div>

          <Link href="/properties">
            {t("home.seeAllHomes")}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <p className="home-mobile-featured-copy">
          {t("home.discoveryCopy")}
        </p>

        {error ? (
          <div className="home-mobile-featured-error" role="status">
            <span>{error}</span>
            <button type="button" onClick={retry}>
              {t("common.tryAgain")}
            </button>
          </div>
        ) : (
          <div
            className="home-mobile-featured-rail"
            aria-busy={loading}
            aria-live="polite"
          >
            {loading
              ? [1, 2].map((item) => (
                  <PropertySkeleton key={item} />
                ))
              : properties.map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                  />
                ))}
          </div>
        )}
      </div>
    </section>
  );
}

function HomeMapPreview() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!("IntersectionObserver" in window)) {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "240px 0px" },
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={`${mapStyles.mapViewport} home-mobile-map-viewport`}
    >
      {visible ? (
        <DeferredRentoraMap
          preview
          highlightArmenia
          initialBounds={{
            west: 43.55,
            south: 38.85,
            east: 46.55,
            north: 41.25,
          }}
          className={mapStyles.map}
        />
      ) : (
        <div className={mapStyles.map} aria-hidden="true" />
      )}
    </div>
  );
}

      function AiProductDemo({
        compact = false,
}: {
        compact ?: boolean;
}) {
  const {t} = useI18n();

      const criteria = [
      t("home.aiDemoCity"),
      t("home.aiDemoBedrooms"),
      t("home.aiDemoBudget"),
      t("home.aiDemoCentre"),
      t("home.aiDemoComfort"),
      ];

      return (
      <div
        className={`rentora-ai-product-demo ${compact
          ? "is-hero-demo"
          : ""
          }`}
        aria-label={t("home.aiExperienceEyebrow")}
      >
        {compact && <div className="rentora-hero-architecture hidden min-[1024px]:block" aria-hidden="true" />}
        <div className="contents rentora-ai-demo-content">
        <div
          className="rentora-ai-product-demo-glow"
          aria-hidden="true"
        />

        <div className="rentora-ai-demo-topline">
          <span>
            <Sparkles size={15} aria-hidden="true" />
            Rentora AI
          </span>

          <i aria-hidden="true" />
        </div>

        <p className="rentora-ai-demo-label">
          {t("home.aiDemoPrompt")}
        </p>

        <p className="rentora-ai-demo-query">
          “{t("home.aiDemoQuery")}
          <span
            className="rentora-ai-demo-cursor"
            aria-hidden="true"
          />
          ”
        </p>

        <div className="rentora-ai-demo-reading">
          <span
            className="rentora-ai-demo-scan"
            aria-hidden="true"
          />

          <Bot size={16} aria-hidden="true" />

          {t("home.aiDemoReading")}
        </div>

        <div className="rentora-ai-demo-criteria">
          {criteria.map((criterion, index) => (
            <span
              key={`${criterion}-${index}`}
              style={{
                animationDelay:
                  `${300 + index * 120}ms`,
              }}
            >
              <Check size={14} aria-hidden="true" />

              {criterion}
            </span>
          ))}
        </div>

        <Link
          href="/properties"
          className="rentora-ai-demo-action"
        >
          {t("home.exploreHomes")}

          <ArrowRight size={16} />
        </Link>
        </div>
      </div>
      );
}

      /* =========================================================
         WHY RENTORA
         ========================================================= */

      function FeatureCard({
        number,
        icon: Icon,
        title,
        summary,
        details,
        benefits,
        cta,
        href,
        expanded,
        onToggle,
      }: {
        number: string;
        icon: typeof Sparkles;
        title: string;
        summary: string;
        details: string;
        benefits: string[];
        cta: string;
        href: string;
        expanded: boolean;
        onToggle: () => void;
      }) {
        const panelId = `home-feature-${number}`;

        return (
          <article
            className={`${extraStyles.featureCard} ${expanded ? extraStyles.featureCardExpanded : ""}`}
          >
            <button
              type="button"
              id={`home-feature-trigger-${number}`}
              className={extraStyles.featureTrigger}
              aria-expanded={expanded}
              aria-controls={`${panelId} home-feature-desktop-details`}
              onClick={onToggle}
            >
              <span className={extraStyles.featureNumber}>{number}</span>
              <span className={extraStyles.featureIcon} aria-hidden="true">
                <Icon size={19} />
              </span>
              <span className={extraStyles.featureHeading}>
                <strong>{title}</strong>
                <small>{summary}</small>
              </span>
              <ChevronDown
                size={18}
                className={extraStyles.featureChevron}
                aria-hidden="true"
              />
            </button>

              <div id={panelId} className={extraStyles.featureDetails} hidden={!expanded}>
                <p>{details}</p>
                <ul>
                  {benefits.map((benefit) => (
                    <li key={benefit}>
                      <Check size={14} aria-hidden="true" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
                <Link href={href} className={extraStyles.featureAction}>
                  {cta}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
          </article>
        );
      }

      /* =========================================================
         DECISION
         ========================================================= */

      function DecisionStep({
        number,
        href,
        icon: Icon,
        title,
        copy,
        action,
      }: {
        number: string;
        href: string;
        icon: typeof Heart;
        title: string;
        copy: string;
        action: string;
      }) {
        return (
          <Link href={href} className={decisionStyles.journeyCard}>
            <span className={decisionStyles.journeyNumber}>{number}</span>
            <span className={decisionStyles.journeyIcon} aria-hidden="true">
              <Icon size={19} />
            </span>
            <span className={decisionStyles.journeyContent}>
              <strong>{title}</strong>
              <small>{copy}</small>
            </span>
            <span className={decisionStyles.journeyAction}>
              {action}
              <ArrowRight size={15} aria-hidden="true" />
            </span>
          </Link>
        );
      }

      /* =========================================================
         OWNER
         ========================================================= */

      function OwnerListing({
        city,
        status,
        views,
        active = false,
}: {
        city: string;
      status: string;
      views: string;
      active?: boolean;
}) {
  return (
      <div className={extraStyles.ownerListing}>
        <span className={extraStyles.ownerPropertyIcon}>
          <MapPin size={14} />
        </span>

        <div className={extraStyles.ownerListingCopy}>
          <strong>{city}</strong>
          <small>{status}</small>
        </div>

        <span
          className={`${extraStyles.ownerStatus} ${active
            ? extraStyles.ownerStatusActive
            : ""
            }`}
        >
          <i />
          {active ? "●" : "○"}
        </span>

        <span className={extraStyles.ownerViews}>
          <Eye size={13} />
          {views}
        </span>
      </div>
      );
}

      /* =========================================================
         EXISTING HELPERS
         ========================================================= */

      export function Empty({
        label,
}: {
        label: string;
}) {
  const {t} = useI18n();

      return (
      <div className="rentora-home-empty">
        <p>{label}</p>

        <span>
          {t("search.emptyHint")}
        </span>
      </div>
      );
}

      export function ErrorBlock({
        message,
        retry,
}: {
        message: string;
  retry: () => void;
}) {
  const {t} = useI18n();

      return (
      <div className="rentora-home-error">
        <p>{message}</p>

        <button
          type="button"
          onClick={retry}
        >
          {t("common.tryAgain")}
        </button>
      </div>
      );
}
