"use client";

import {
  Sparkles,
} from "lucide-react";

import {
  usePathname,
} from "next/navigation";

import { useI18n } from "@/context/i18n-context";
import { useRentoraAi } from "@/context/rentora-ai-context";
import { useCompare } from "@/context/compare-context";
import { getRentoraAiCopy } from "@/lib/rentora-ai-copy";
import styles from "./rentora-ai.module.css";

const HIDDEN_PATHS = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/account-blocked",
];

export function RentoraAiFloatingButton() {
  const pathname =
    usePathname();

  const { locale } =
    useI18n();

  const {
    isOpen,
    openPanel,
  } = useRentoraAi();
  const { selectedIds } = useCompare();

  const copy =
    getRentoraAiCopy(locale);

  const hidden =
    pathname === "/" ||
    pathname === "/messages" ||
    pathname === "/subscription" ||
    HIDDEN_PATHS.some(
      (path) =>
        pathname === path ||
        pathname.startsWith(
          `${path}/`,
        ),
    );

  const isMapWorkspace =
    pathname === "/map" ||
    pathname === "/my-properties/map";

  // Long, action-heavy mobile workspaces need unobstructed controls. The
  // assistant remains available in the header-free discovery flows and on
  // every one of these routes at tablet/desktop widths.
  const isDenseMobileWorkspace =
    pathname === "/search" ||
    pathname === "/compare" ||
    pathname === "/favorites" ||
    pathname === "/messages" ||
    pathname === "/profile" ||
    pathname.startsWith("/properties/") ||
    pathname.startsWith("/my-properties") ||
    (isMapWorkspace && selectedIds.length > 0);

  if (
    hidden ||
    isOpen
  ) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={openPanel}
      aria-label={copy.askAi}
      className={`${styles.fab} rentora-ai-fab ${isMapWorkspace ? "map-ai-fab" : ""} ${isDenseMobileWorkspace ? "mobile-hidden-ai" : ""}`}
    >
      <span className={styles.fabIcon}>
        <Sparkles
          size={16}
        />
      </span>

      <span className={styles.fabLabel}>
        {copy.askAi}
      </span>
    </button>
  );
}
