"use client";

import Link from "next/link";
import { Home, ShieldAlert, UserRound } from "lucide-react";
import { useI18n } from "@/context/i18n-context";
import { RentoraLogo } from "./rentora-logo";
import styles from "./auth-experience.module.css";

export function AccountBlockedPage() {
  const { t } = useI18n();

  return <main className={styles.blockedPage}>
    <section className={styles.blockedCard}>
      <Link href="/" aria-label={t("navigation.homeLabel")} className={styles.blockedLogo}><RentoraLogo size="auth"/></Link>
      <span className={styles.blockedIcon}><ShieldAlert aria-hidden="true" size={25}/></span>
      <p className={styles.blockedEyebrow}>{t("errors.accountStatus")}</p>
      <h1>{t("errors.accountBlockedTitle")}</h1>
      <p className={styles.blockedCopy}>{t("errors.accountBlockedCopy")}</p>
      <p className={styles.blockedNote}>{t("errors.accountBlockedSupportUnavailable")}</p>
      <div className={styles.blockedActions}>
        <Link href="/login" className={styles.blockedPrimary}><UserRound size={17}/>{t("errors.anotherAccount")}</Link>
        <Link href="/" className={styles.blockedSecondary}><Home size={17}/>{t("errors.backHome")}</Link>
      </div>
    </section>
  </main>;
}
