"use client";

import "../app/subscription.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type PointerEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Crown,
  HousePlus,
  LoaderCircle,
  LogIn,
  Minus,
  RefreshCw,
  SearchCheck,
  Sparkles,
} from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { useSubscription } from "@/context/subscription-context";
import { useI18n } from "@/context/i18n-context";
import { apiMessage, propertiesApi, subscriptionApi } from "@/lib/api";
import type { Property, SubscriptionPlan, SubscriptionPlanName } from "@/types/models";
import styles from "./subscription-page.module.css";

type PlanFeature = {
  icon: typeof HousePlus;
  label: string;
  included: boolean;
};

function planOrder(plan: SubscriptionPlan) {
  return { FREE: 0, PLUS: 1, PRO: 2 }[plan.plan];
}

function updateCardSpotlight(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;

  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
  event.currentTarget.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
}

function PlanArtwork({ plan }: { plan: SubscriptionPlanName }) {
  return (
    <svg className={styles.planArtwork} viewBox="0 0 76 54" fill="none" aria-hidden="true">
      {plan === "FREE" ? (
        <>
          <path d="M9 35 35 20l27 14-26 14L9 35Z" />
          <path d="M9 28 35 13l27 14-26 15L9 28Z" />
          <path d="M9 21 35 6l27 14-26 15L9 21Z" />
          <path d="m23 18 13 7 13-7M36 25v10" opacity=".55" />
        </>
      ) : plan === "PLUS" ? (
        <>
          <path d="m8 35 26-15 28 14-27 14L8 35Z" />
          <path d="m8 27 26-15 28 14-27 15L8 27Z" />
          <path d="m8 19 26-15 28 14-27 15L8 19Z" />
          <path d="m35 9 2.5 5.5L43 17l-5.5 2.5L35 25l-2.5-5.5L27 17l5.5-2.5L35 9Z" />
          <path d="m65 5 1.3 3.7L70 10l-3.7 1.3L65 15l-1.3-3.7L60 10l3.7-1.3L65 5Z" />
        </>
      ) : (
        <>
          <path d="m8 34 27-15 31 14-28 15L8 34Z" />
          <path d="m8 28 27-15 31 14-28 15L8 28Z" />
          <path d="m19 12 9 7 8-13 8 13 10-7-4 15-14 6-14-6-3-15Z" />
          <path d="m22 24 14 6 14-6M36 7v20" opacity=".6" />
        </>
      )}
    </svg>
  );
}

function CountValue({ value }: { value: number }) {
  return <span className={styles.countUpdate} key={value}>{value}</span>;
}

function PlanCard({
  plan,
  currentPlan,
  busyPlan,
  isDevelopment,
  onSelect,
}: {
  plan: SubscriptionPlan;
  currentPlan?: SubscriptionPlanName;
  busyPlan: SubscriptionPlanName | null;
  isDevelopment: boolean;
  onSelect: (plan: SubscriptionPlan) => void;
}) {
  const { t, formatNumber } = useI18n();
  const isCurrent = plan.plan === currentPlan;
  const isPlus = plan.plan === "PLUS";
  const isPro = plan.plan === "PRO";
  const isBusy = busyPlan === plan.plan;
  const isUnavailable = !isDevelopment && plan.price > 0;

  const features: PlanFeature[] = [
    {
      icon: HousePlus,
      label: t("subscription.activeListings", { count: plan.maxProperties }),
      included: true,
    },
    {
      icon: BarChart3,
      label: t("subscription.advancedAnalytics"),
      included: plan.advancedAnalytics,
    },
    {
      icon: Sparkles,
      label: t("subscription.listingBoosts", { count: plan.monthlyBumps }),
      included: plan.monthlyBumps > 0,
    },
    {
      icon: SearchCheck,
      label: t("subscription.prioritySearch"),
      included: plan.prioritySearch,
    },
  ];

  const cardClasses = [
    styles.planCard,
    plan.plan === "FREE" ? styles.planFree : "",
    isPlus ? styles.planPlus : "",
    isPro ? styles.planPro : "",
    isCurrent ? styles.current : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article
      className={cardClasses}
      aria-label={t(`subscription.planNames.${plan.plan}`)}
      aria-current={isCurrent ? "true" : undefined}
      onPointerMove={updateCardSpotlight}
    >
      <div className={styles.planBadges}>
        {isPlus && (
          <span className={styles.planTag}>
            <Sparkles size={12} aria-hidden="true" />
            {t("subscription.recommended")}
          </span>
        )}
        {isCurrent && <span className={styles.currentTag}>{t("subscription.currentPlan")}</span>}
      </div>

      <div className={styles.planHeading}>
        <div>
          <p className={styles.planEyebrow}>{t("subscription.plan")}</p>
          <h2>{t(`subscription.planNames.${plan.plan}`)}</h2>
        </div>
        <span className={styles.planSymbol} aria-hidden="true">
          <span className={styles.mobilePlanSymbol}>
            {isPro ? <Crown size={18} /> : isPlus ? <Sparkles size={18} /> : <HousePlus size={18} />}
          </span>
          <PlanArtwork plan={plan.plan} />
        </span>
      </div>

      <div className={styles.price}>
        {plan.price === 0 ? (
          <strong>{t("subscription.freePrice")}</strong>
        ) : (
          <strong>
            {formatNumber(plan.price, {
              style: "currency",
              currency: "AMD",
              currencyDisplay: "narrowSymbol",
              maximumFractionDigits: 0,
            })}
          </strong>
        )}
        <span>{t("subscription.perMonth")}</span>
      </div>

      <ul className={styles.features}>
        {features.map(({ icon: Icon, label, included }) => (
          <li className={included ? styles.included : styles.muted} key={label}>
            <span className={styles.featureIcon}>
              <Icon size={15} aria-hidden="true" />
            </span>
            <span className={styles.featureLabel}>{label}</span>
            <span className={styles.featureStatus} aria-hidden="true">
              {included ? <Check size={15} strokeWidth={2.2} /> : <Minus size={14} strokeWidth={2} />}
            </span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        className={`${styles.planButton} ${isPlus ? styles.plusButton : ""} ${
          isCurrent ? styles.currentButton : ""
        } ${isUnavailable ? styles.unavailable : ""}`}
        disabled={isCurrent || Boolean(busyPlan) || isUnavailable}
        onClick={() => onSelect(plan)}
      >
        {isBusy ? <LoaderCircle className="animate-spin" size={17} /> : null}
        {isCurrent
          ? t("subscription.currentPlan")
          : plan.price === 0
            ? t("subscription.freePlan")
            : isDevelopment
              ? t("subscription.activateTestPlan")
              : t("subscription.checkoutComingSoon")}
      </button>
    </article>
  );
}

function PlansSkeleton() {
  const { t } = useI18n();

  return (
    <div className={styles.planGrid} aria-label={t("subscription.loadingPlans")}>
      {[1, 2, 3].map((item) => (
        <div className={`${styles.planCard} ${styles.skeletonCard}`} key={item}>
          <div className={styles.skeletonLineSmall} />
          <div className={styles.skeletonLineMedium} />
          <div className={styles.skeletonLineLarge} />
          <div className={styles.skeletonLines}>
            {[1, 2, 3, 4].map((line) => (
              <div className={styles.skeletonLine} key={line} />
            ))}
          </div>
          <div className={styles.skeletonButton} />
        </div>
      ))}
    </div>
  );
}

export function SubscriptionPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { subscription, loading: subscriptionLoading, refresh } = useSubscription();
  const { t, formatDate } = useI18n();

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [plansError, setPlansError] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "success" | "neutral" } | null>(null);
  const [busyPlan, setBusyPlan] = useState<SubscriptionPlanName | null>(null);
  const [ownedProperties, setOwnedProperties] = useState<Property[]>([]);
  const [propertiesLoading, setPropertiesLoading] = useState(false);

  const canTestPurchase = process.env.NODE_ENV === "development";

  const loadPlans = async () => {
    setLoadingPlans(true);
    setPlansError(false);

    try {
      const result = await subscriptionApi.plans();
      setPlans([...result].sort((first, second) => planOrder(first) - planOrder(second)));
    } catch {
      setPlansError(true);
    } finally {
      setLoadingPlans(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPlans(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!user) return;

    let active = true;
    const timer = window.setTimeout(() => {
      setPropertiesLoading(true);
      propertiesApi
        .mine()
        .then((items) => {
          if (!active || !Array.isArray(items)) return;
          setOwnedProperties(items);
        })
        .catch(() => {
          if (active) setOwnedProperties([]);
        })
        .finally(() => {
          if (active) setPropertiesLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user]);

  const currentConfig = subscription?.config;
  const currentPlan = subscription?.plan;
  const activeListingsCount = ownedProperties.filter(
    (property) => String(property.status).toLowerCase() === "active",
  ).length;
  const activeBoosts = ownedProperties.filter(
    (property) =>
      Boolean(property.boops) &&
      String(property.status).toLowerCase() === "active" &&
      property.publishing === "ACTIVE",
  );
  const maxAllowedListings = currentConfig?.maxProperties ?? 1;
  const usedListingsRatio = Math.min(
    100,
    Math.round((activeListingsCount / Math.max(1, maxAllowedListings)) * 100)
  );

  const currentSummary = useMemo(() => {
    if (!subscription || subscription.plan === "FREE") return null;
    if (subscription.status !== "ACTIVE") return t("subscription.subscriptionExpired");
    if (!subscription.expiresAt) return null;
    return subscription.autoRenew
      ? t("subscription.renewsOn", { date: formatDate(subscription.expiresAt) })
      : t("subscription.validUntil", { date: formatDate(subscription.expiresAt) });
  }, [formatDate, subscription, t]);

  const currentStatus = !subscription
    ? ""
    : subscription.status === "ACTIVE"
      ? t("subscription.active")
      : subscription.status === "EXPIRED"
        ? t("subscription.subscriptionExpired")
        : subscription.status === "CANCELED"
          ? t("subscription.canceled")
          : subscription.status;

  const selectPlan = async (plan: SubscriptionPlan) => {
    setNotice(null);

    if (!user) {
      router.push("/login");
      return;
    }

    if (plan.plan === "FREE" || !canTestPurchase) {
      setNotice({ text: t("subscription.checkoutComingSoon"), tone: "neutral" });
      return;
    }

    setBusyPlan(plan.plan);

    try {
      await subscriptionApi.testPurchase(plan.plan);
      await refresh();
      setNotice({ text: t("subscription.testPurchaseSuccess"), tone: "success" });
    } catch (reason) {
      setNotice({ text: apiMessage(reason), tone: "neutral" });
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.pageHeader}>
          <p className={styles.eyebrow}>
            <Sparkles size={13} aria-hidden="true" />
            {t("subscription.eyebrow")}
          </p>
          <div className={styles.headingRow}>
            <h1>{t("subscription.title")}</h1>
            <p>{t("subscription.copy")}</p>
          </div>
        </header>

        {subscriptionLoading ? (
          <div className={`${styles.statusSkeleton} ${styles.skeletonCard}`} />
        ) : currentConfig ? (
          <section className={styles.currentSummary} aria-label={t("subscription.currentPlan")}>
            <div className={styles.summaryIdentity}>
              <span className={styles.summaryIcon} aria-hidden="true">
                {subscription.plan === "PRO" ? (
                  <Crown size={19} />
                ) : subscription.plan === "PLUS" ? (
                  <Sparkles size={19} />
                ) : (
                  <HousePlus size={19} />
                )}
              </span>
              <div>
                <span>{t("subscription.currentPlan")}</span>
                <strong>{t(`subscription.planNames.${subscription.plan}`)}</strong>
              </div>
              <span className={styles.statusBadge}>{currentStatus}</span>
            </div>

            <div className={styles.summaryTerm}>
              <span>{t("subscription.subscriptionTerm")}</span>
              <strong>
                <CalendarDays aria-hidden="true" size={15} />
                {currentSummary ?? t("subscription.noExpiry")}
              </strong>
            </div>

            <div className={styles.usageBlock}>
              <div className={styles.usageLabels}>
                <span>{t("subscription.listingUsage")}</span>
                <strong>
                  <CountValue value={activeListingsCount} />/{maxAllowedListings}
                </strong>
              </div>
              <div
                className={styles.progressTrack}
                role="progressbar"
                aria-label={t("subscription.listingsUsed", {
                  used: activeListingsCount,
                  max: maxAllowedListings,
                })}
                aria-valuenow={usedListingsRatio}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={styles.progressFill}
                  style={{ width: `${Math.max(usedListingsRatio, activeListingsCount > 0 ? 8 : 0)}%` }}
                />
              </div>
            </div>

            <div className={styles.summaryBoost}>
              <span>{t("subscription.boostBalance")}</span>
              <strong>
                <Sparkles size={16} aria-hidden="true" />
                <CountValue value={subscription.boopsCount ?? 0} />
              </strong>
            </div>

            <Link href="/my-properties" className={styles.summaryAction}>
              {t("subscription.manageBoosts")}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </section>
        ) : user ? (
          <aside className={styles.subscriptionError} role="alert">
            <CircleAlert size={21} aria-hidden="true" />
            <div>
              <strong>{t("subscription.currentUnavailable")}</strong>
              <p>{t("subscription.currentUnavailableCopy")}</p>
            </div>
            <button type="button" onClick={() => void refresh()}>
              <RefreshCw size={15} aria-hidden="true" />
              {t("common.tryAgain")}
            </button>
          </aside>
        ) : (
          <aside className={styles.guestSummary}>
            <span className={styles.guestIcon}><LogIn size={20} aria-hidden="true" /></span>
            <div>
              <strong>{t("subscription.signInToChoose")}</strong>
              <p>{t("subscription.guestPlanCopy")}</p>
            </div>
            <Link href="/login">
              {t("navigation.logIn")}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </aside>
        )}

        {notice && (
          <aside
            className={`${styles.notice} ${
              notice.tone === "success" ? styles.noticeSuccess : styles.noticeNeutral
            }`}
            role="status"
          >
            {notice.tone === "success" && <CheckCircle2 aria-hidden="true" size={18} />}
            <p>{notice.text}</p>
          </aside>
        )}

        <section className={styles.plansSection}>
          <header className={styles.sectionHeading}>
            <div>
              <p className={styles.sectionEyebrow}>{t("subscription.compareEyebrow")}</p>
              <h2>{t("subscription.compareTitle")}</h2>
            </div>
            <p>{t("subscription.compareCopy")}</p>
          </header>

          {loadingPlans ? (
            <PlansSkeleton />
          ) : plansError ? (
            <section className={styles.error} role="alert">
              <CircleAlert size={24} aria-hidden="true" />
              <h2>{t("subscription.unableToLoad")}</h2>
              <p>{t("subscription.planLoadError")}</p>
              <button type="button" className={styles.retryButton} onClick={() => void loadPlans()}>
                <RefreshCw size={15} aria-hidden="true" />
                {t("common.tryAgain")}
              </button>
            </section>
          ) : plans.length ? (
            <div className={styles.planGrid} aria-label={t("subscription.title")}>
              {plans.map((plan) => (
                <PlanCard
                  busyPlan={busyPlan}
                  currentPlan={currentPlan}
                  isDevelopment={canTestPurchase}
                  key={plan.id}
                  onSelect={selectPlan}
                  plan={plan}
                />
              ))}
            </div>
          ) : (
            <section className={styles.error}>
              <h2>{t("subscription.noPlans")}</h2>
              <p>{t("subscription.noPlansCopy")}</p>
            </section>
          )}
        </section>

        {user && (
          <section className={styles.boostSection}>
            <header className={styles.boostHeader}>
              <span className={styles.boostIcon}><Sparkles size={20} aria-hidden="true" /></span>
              <div>
                <p className={styles.sectionEyebrow}>{t("subscription.boostEyebrow")}</p>
                <h2>{t("subscription.boostTitle")}</h2>
                <p>{t("subscription.boostCopy")}</p>
              </div>
              <div className={styles.boostCount}>
                <strong>{subscriptionLoading ? "—" : <CountValue value={subscription?.boopsCount ?? 0} />}</strong>
                <span>{t("subscription.boostsAvailable")}</span>
              </div>
              <Link href="/my-properties" className={styles.boostAction}>
                {t("subscription.manageBoosts")}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </header>

            <div className={styles.boostListings} aria-live="polite">
              {propertiesLoading ? (
                <div className={styles.boostLoading}>{t("common.loading")}</div>
              ) : activeBoosts.length ? (
                activeBoosts.map((property) => (
                  <Link href={`/properties/${property.id}`} key={property.id}>
                    <span className={styles.activeBoostMark}><Sparkles size={14} /></span>
                    <span className={styles.boostListingCopy}>
                      <strong>{property.title}</strong>
                      <small>
                        {property.boopsExpiredAt
                          ? t("subscription.boostValidUntil", {
                              date: formatDate(property.boopsExpiredAt),
                            })
                          : t("subscription.boostActive")}
                      </small>
                    </span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ))
              ) : (
                <div className={styles.boostEmpty}>
                  <span className={styles.emptyMark} aria-hidden="true"><Sparkles size={20} /></span>
                  <strong>{t("subscription.noActiveBoosts")}</strong>
                  <p>{t("subscription.noActiveBoostsCopy")}</p>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
