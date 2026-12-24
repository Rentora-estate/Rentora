"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/context/auth-context";
import { CompareProvider } from "@/context/compare-context";
import { I18nProvider } from "@/context/i18n-context";
import { RentoraAiProvider } from "@/context/rentora-ai-context";
import { SubscriptionProvider } from "@/context/subscription-context";
import { UnreadMessagesProvider } from "@/context/unread-messages-context";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <I18nProvider>
        <UserRouteProviders>{children}</UserRouteProviders>
      </I18nProvider>
    </AuthProvider>
  );
}

function UserRouteProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute) return children;

  return (
    <SubscriptionProvider>
      <CompareProvider>
        <UnreadMessagesProvider>
          <RentoraAiProvider>{children}</RentoraAiProvider>
        </UnreadMessagesProvider>
      </CompareProvider>
    </SubscriptionProvider>
  );
}
