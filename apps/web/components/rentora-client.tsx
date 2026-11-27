"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { AdminAuthProvider } from "@/context/admin-auth-context";
import { useI18n } from "@/context/i18n-context";
import { useRentoraAi } from "@/context/rentora-ai-context";
import { useCompare } from "@/context/compare-context";

import { AppShell } from "./site-chrome";
import { HomeView } from "./home-view";
import { RentoraAiFloatingButton } from "./rentora-ai-floating-button";
import { getStoredLocale } from "@/lib/i18n";

const dynamicExport = <Props extends object>(
  loader: () => Promise<Record<string, unknown>>,
  name: string,
) => dynamic<Props>(() => loader().then((module) => module[name] as React.ComponentType<Props>));

const AuthView = dynamicExport<{ mode: string }>(() => import("./views"), "AuthView");
const CreatePropertyView = dynamicExport(() => import("./views"), "CreatePropertyView");
const DetailView = dynamicExport<{ id: string }>(() => import("./views"), "DetailView");
const EditPropertyView = dynamicExport<{ id: string }>(() => import("./views"), "EditPropertyView");
const MessagesView = dynamicExport(() => import("./views"), "MessagesView");
const NeedLogin = dynamicExport<{ children: React.ReactNode }>(() => import("./views"), "NeedLogin");
const ProfileView = dynamicExport(() => import("./views"), "ProfileView");
const ListingsView = dynamicExport<{ kind: string }>(() => import("./listings-view"), "ListingsView");
const CompareView = dynamicExport(() => import("./compare-view"), "CompareView");
const MapSearchView = dynamicExport<{ scope?: "public" | "mine" }>(() => import("./map-search-view"), "MapSearchView");
const AdminPanel = dynamicExport(() => import("./admin-panel"), "AdminPanel");
const SupportView = dynamicExport(() => import("./support-view"), "SupportView");
const AccountBlockedPage = dynamicExport(() => import("./account-blocked-page"), "AccountBlockedPage");
const PropertyAnalyticsView = dynamicExport<{ id: string }>(() => import("./property-analytics-view"), "PropertyAnalyticsView");
const SubscriptionPage = dynamicExport(() => import("./subscription-page"), "SubscriptionPage");
const AgenciesPage = dynamicExport(() => import("./agency-pages"), "AgenciesPage");
const AgencyPublicPage = dynamicExport<{ id: string }>(() => import("./agency-pages"), "AgencyPublicPage");
const CreateAgencyPage = dynamicExport(() => import("./agency-pages"), "CreateAgencyPage");
const MyAgencyPage = dynamicExport(() => import("./agency-pages"), "MyAgencyPage");
const TrustView = dynamicExport(() => import("./trust-view"), "TrustView");
const CompareBar = dynamicExport(() => import("./compare-bar"), "CompareBar");
const RentoraAiPanel = dynamicExport(() => import("./rentora-ai-panel"), "RentoraAiPanel");
const MarketView = dynamicExport(() => import("./market-view"), "MarketView");

export function RentoraClient() {
  return <LocalizedRentoraClient />;
}

function LocalizedRentoraClient() {
  const { locale, t, setLocale } = useI18n();
  const path = usePathname();

  // Restore saved language only after this component mounts.
  useEffect(() => {
    const storedLocale = getStoredLocale();
    if (storedLocale !== locale) setLocale(storedLocale);
  }, [locale, setLocale]);
  const segments = path.split("/");

  if (path === "/admin" || path.startsWith("/admin/")) {
    return (
      <AdminAuthProvider>
        <AdminPanel />
      </AdminAuthProvider>
    );
  }

  const analyticsPropertyId =
    segments[1] === "my-properties" &&
      Boolean(segments[2]) &&
      segments[3] === "analytics"
      ? segments[2]
      : segments[1] === "my" &&
        segments[2] === "properties" &&
        Boolean(segments[3]) &&
        segments[4] === "analytics"
        ? segments[3]
        : null;

  return (
    <>
          <AppShell>
            {path === "/" ? (
              <HomeView />
            ) : path === "/account-blocked" ? (
              <AccountBlockedPage />
            ) : path === "/login" ||
              path === "/register" ||
              path === "/verify-email" ||
              path === "/forgot-password" ? (
              <AuthView mode={path.slice(1)} />
            ) : path === "/map" ? (
              <MapSearchView />
            ) : path === "/my-properties/map" ? (
              <NeedLogin>
                <MapSearchView scope="mine" />
              </NeedLogin>
            ) : analyticsPropertyId ? (
              <NeedLogin>
                <PropertyAnalyticsView id={analyticsPropertyId} />
              </NeedLogin>
            ) : path === "/compare" ? (
              <CompareView />
            ) : path === "/trust" ? (
              <TrustView />
            ) : path === "/support" ? (
              <NeedLogin>
                <SupportView />
              </NeedLogin>
            ) : path === "/subscription" ? (
              <SubscriptionPage />
            ) : path === "/market" ? (
              <MarketView />
            ) : path === "/agency/create" ? (
              <NeedLogin>
                <CreateAgencyPage />
              </NeedLogin>
            ) : path === "/my-agency" ? (
              <NeedLogin>
                <MyAgencyPage />
              </NeedLogin>
            ) : path === "/agencies" ? (
              <AgenciesPage />
            ) : segments[1] === "agency" && segments[2] ? (
              <AgencyPublicPage id={segments[2]} />
            ) : (
              path === "/properties" ||
              path === "/search" ||
              path === "/favorites" ||
              path === "/my-properties"
            ) ? (
              <ListingsView
                kind={
                  path === "/search"
                    ? "properties"
                    : path.slice(1)
                }
              />
            ) : path === "/properties/create" ? (
              <CreatePropertyView />
            ) : path === "/messages" ? (
              <MessagesView />
            ) : path === "/profile" ? (
              <ProfileView />
            ) : segments[1] === "properties" &&
              segments[3] === "edit" ? (
              <EditPropertyView id={segments[2]} />
            ) : path.startsWith("/properties/") ? (
              <DetailView id={segments[2]} />
            ) : (
              <div className="shell py-24">
                <h1 className="text-4xl font-black">
                  {t("property.notFound")}
                </h1>
              </div>
            )}

            {path !== "/compare" &&
              path !== "/account-blocked" && <CompareBarSlot />}
          </AppShell>

          <RentoraAiPanelSlot />
          <RentoraAiFloatingButton />
    </>
  );
}

function CompareBarSlot() {
  const { selectedIds } = useCompare();
  return selectedIds.length > 0 ? <CompareBar /> : null;
}

function RentoraAiPanelSlot() {
  const { isOpen } = useRentoraAi();
  return isOpen ? <RentoraAiPanel /> : null;
}
