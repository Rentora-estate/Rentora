"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Crown,
  Heart,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { agencyApi, apiMessage, propertiesApi, userApi } from "@/lib/api";
import type { Agency } from "@/types/models";
import { useI18n } from "@/context/i18n-context";
import { useSubscription } from "@/context/subscription-context";
import styles from "./stage-seven-mobile.module.css";
import { SignOutDialog } from "./sign-out-dialog";

function formatArmenianPhone(value: string) {
  const digits = value.replace(/\D/g, "").replace(/^374/, "").slice(0, 8);
  const groups = [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 8),
  ].filter(Boolean);
  return `+374 ${groups.join(" ")}`.trim();
}

export function ProfilePage() {
  const { user, refresh, signOut } = useAuth();
  const { t, formatDate } = useI18n();
  const { subscription, loading: subscriptionLoading } = useSubscription();

  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "+374");
  const [age, setAge] = useState(String(user?.age || ""));
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [agency, setAgency] = useState<Agency | null>(null);
  const [agencyLoading, setAgencyLoading] = useState(true);
  const [activeListingsCount, setActiveListingsCount] = useState<number>(0);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) return;

    const timer = window.setTimeout(() => {
      setName(user.name || "");
      setPhone(user.phone || "+374");
      setAge(String(user.age || ""));
    }, 0);

    return () => window.clearTimeout(timer);
  }, [user]);

  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    },
    [photoPreview]
  );

  useEffect(() => {
    agencyApi
      .mine()
      .then(setAgency)
      .catch((error) => {
        const status = (
          error as { response?: { status?: number } }
        ).response?.status;

        if (status === 404) {
          setAgency(null);
        } else {
          console.error("Failed to load agency");
        }
      })
      .finally(() => setAgencyLoading(false));

    propertiesApi
      .mine()
      .then((items) => {
        if (!Array.isArray(items)) return;
        const active = items.filter(
          (item) => String(item.status ?? "").toUpperCase() !== "ARCHIVED"
        );
        setActiveListingsCount(active.length);
      })
      .catch(() => {
        // Fallback silently
      });
  }, []);

  const selectPhoto = (file: File | null) => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhoto(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  };

  const reset = () => {
    setName(user?.name || "");
    setPhone(user?.phone || "+374");
    setAge(String(user?.age || ""));
    selectPhoto(null);
    setError("");
    setSuccess("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const form = new FormData();
      form.append("name", name);
      form.append("phone", phone);
      form.append("age", age);
      if (photo) form.append("photo", photo);
      await userApi.update(form);
      await refresh();
      selectPhoto(null);
      setSuccess(t("profile.updated"));
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  const initials = (user?.name || t("profile.title"))
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((item) => item[0])
    .join("")
    .toUpperCase();

  const avatarSrc = photoPreview || user?.image?.url;

  const navigation = [
    {
      href: "/profile",
      label: t("navigation.profile"),
      icon: UserRound,
      active: true,
    },
    {
      href: "/my-properties",
      label: t("navigation.myListings"),
      icon: LayoutGrid,
      active: false,
    },
    {
      href: "/favorites",
      label: t("navigation.savedHomes"),
      icon: Heart,
      active: false,
    },
    {
      href: "/messages",
      label: t("navigation.messages"),
      icon: MessageCircle,
      active: false,
    },
    {
      href: agency ? "/my-agency" : "/agency/create",
      label: agency ? t("agency.myAgency") : t("agency.create"),
      icon: Building2,
      active: false,
    },
  ];

  const maxAllowedListings = subscription?.config?.maxProperties ?? 1;
  const usedRatio = Math.min(
    100,
    Math.round((activeListingsCount / Math.max(1, maxAllowedListings)) * 100)
  );

  return (
    <>
    <main className={`${styles.profilePage} min-h-[calc(100vh-5rem)] bg-[#F7F2EC] py-10 md:py-14 text-[#2C1A11]`}>
      <div className="shell mx-auto max-w-6xl px-4 sm:px-6">
        {/* Page Header */}
        <header className={`${styles.profileHeader} mb-8`}>
          <p className="inline-flex items-center gap-2 rounded-full border border-[#E5D7C8] bg-[#FBF8F5] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A6455]">
            <Sparkles size={12} className="text-[#A46338]" />
            {t("profile.eyebrow")}
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#2C1A11] sm:text-4xl">
            {t("profile.title")}
          </h1>
          <p className="mt-1.5 text-sm text-[#6E5A4C]">
            {t("profile.personalInfo")}
          </p>
        </header>

        {/* Main 2-Column Layout */}
        <div className={`${styles.profileLayout} grid items-start gap-6 lg:grid-cols-[310px_1fr] lg:gap-8`}>
          {/* 1. LEFT SIDEBAR (Unified User Card + Navigation Menu) */}
          <aside
            aria-label={t("profile.title")}
            className={`${styles.profileSidebar} flex flex-col rounded-2xl border border-[#EADCCF] bg-[#FBF8F5] p-6 shadow-[0_10px_30px_-15px_rgba(44,26,17,0.07)]`}
          >
            {/* User Identity Block */}
            <div className={`${styles.profileIdentity} flex flex-col items-center border-b border-[#EADCCF]/80 pb-6 text-center`}>
              <div className="relative">
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#3A2318] to-[#6B442A] text-xl font-bold tracking-wide text-white shadow-md ring-4 ring-[#F5ECE5]">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={t("profile.profilePhoto")}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>

                {/* Quick Camera Trigger in Avatar Corner */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={t("profile.changePhoto")}
                  aria-label={t("profile.changePhoto")}
                  className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#FBF8F5] bg-[#2C1A11] text-[#FBF8F5] shadow-sm transition-colors hover:bg-[#4A2F21]"
                >
                  <Camera size={13} />
                </button>
              </div>

              <h2 className="mt-4 text-lg font-bold tracking-tight text-[#2C1A11]">
                {user?.name || t("profile.title")}
              </h2>

              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#7A6455]">
                <Mail size={13} className="text-[#9A8271]" />
                <span className="truncate max-w-[210px]">{user?.gmail}</span>
              </p>

              {/* Verification Badge (Soft Olive-Sand Pill) */}
              {user?.gmailStatus === "VERIFIED" && (
                <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#D5DEC9] bg-[#EEF2E6] px-3 py-1 text-[11px] font-semibold tracking-wide text-[#3F5A36]">
                  <ShieldCheck size={13} className="text-[#4D6B43]" />
                  <span>{t("profile.verifiedEmail")}</span>
                </div>
              )}
            </div>

            {/* Navigation Links */}
            <nav className={`${styles.profileNav} mt-5 flex flex-col gap-1.5`}>
              {navigation.map(({ href, label, icon: Icon, active }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "flex items-center gap-3 rounded-xl bg-[#2C1A11] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all"
                      : "flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-[#5C4A3E] transition-colors hover:bg-[#F5ECE5] hover:text-[#2C1A11]"
                  }
                >
                  <Icon
                    size={17}
                    className={active ? "text-[#D4A373]" : "text-[#8A7362]"}
                  />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>

            {/* Log out pinned at bottom */}
            <div className="mt-6 border-t border-[#EADCCF]/80 pt-4">
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(true)}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#7A5C4D] transition-colors hover:bg-red-50/50 hover:text-red-700"
              >
                <LogOut size={17} />
                <span>{t("profile.logOut")}</span>
              </button>
            </div>
          </aside>

          {/* 2. RIGHT MAIN CONTENT */}
          <div className="flex flex-col gap-6">
            {/* Personal Information Form Card */}
            <form
              onSubmit={save}
              className={`${styles.profileForm} rounded-2xl border border-[#EADCCF] bg-[#FBF8F5] p-6 sm:p-8 shadow-[0_10px_30px_-15px_rgba(44,26,17,0.07)]`}
            >
              <div className="border-b border-[#EADCCF]/80 pb-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9A7B63]">
                  {t("profile.eyebrow")}
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#2C1A11]">
                  {t("profile.personalInfo")}
                </h2>
              </div>

              {/* Inputs Grid */}
              <div className={`${styles.profileFields} mt-6 grid gap-5 sm:grid-cols-2`}>
                {/* Name Field */}
                <label className="block sm:col-span-1">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#7A6455]">
                    {t("profile.name")}
                  </span>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#9C8574]">
                      <UserRound size={16} />
                    </span>
                    <input
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                      className="w-full rounded-xl border border-[#E3D4C5] bg-[#FAF6F2] py-2.5 pl-10 pr-4 text-sm font-medium text-[#2C1A11] placeholder-[#A89688] outline-none transition-all focus:border-[#A46338] focus:bg-white focus:ring-2 focus:ring-[#A46338]/15"
                    />
                  </div>
                </label>

                {/* Age Field */}
                <label className="block sm:col-span-1">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#7A6455]">
                    {t("profile.age")}
                  </span>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#9C8574]">
                      <Calendar size={16} />
                    </span>
                    <input
                      required
                      type="number"
                      min="18"
                      max="120"
                      value={age}
                      onChange={(event) => setAge(event.target.value)}
                      inputMode="numeric"
                      className="w-full rounded-xl border border-[#E3D4C5] bg-[#FAF6F2] py-2.5 pl-10 pr-4 text-sm font-medium text-[#2C1A11] placeholder-[#A89688] outline-none transition-all focus:border-[#A46338] focus:bg-white focus:ring-2 focus:ring-[#A46338]/15"
                    />
                  </div>
                </label>

                {/* Phone Field */}
                <label className="block sm:col-span-2">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#7A6455]">
                    {t("profile.phone")}
                  </span>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#9C8574]">
                      <Phone size={16} />
                    </span>
                    <input
                      value={formatArmenianPhone(phone || "+374")}
                      onChange={(event) =>
                        setPhone(formatArmenianPhone(event.target.value))
                      }
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="+374 91 123 456"
                      aria-label={t("profile.phone")}
                      className="w-full rounded-xl border border-[#E3D4C5] bg-[#FAF6F2] py-2.5 pl-10 pr-4 text-sm font-medium text-[#2C1A11] placeholder-[#A89688] outline-none transition-all focus:border-[#A46338] focus:bg-white focus:ring-2 focus:ring-[#A46338]/15"
                    />
                  </div>
                  <span className="mt-1.5 block text-[11px] font-medium text-[#9A8678]">
                    {t("profile.phoneFormat")}
                  </span>
                </label>
              </div>

              {/* Profile Photo Horizontal Bar */}
              <section
                aria-labelledby="profile-photo-title"
                className={`${styles.profilePhoto} mt-6 flex flex-col justify-between gap-4 rounded-xl border border-[#E3D4C5] bg-[#FAF6F2] p-4 sm:flex-row sm:items-center`}
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#3A2318] to-[#6B442A] text-base font-bold text-white shadow-sm">
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={t("profile.profilePhoto")}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div>
                    <h3
                      id="profile-photo-title"
                      className="text-sm font-bold text-[#2C1A11]"
                    >
                      {t("profile.profilePhoto")}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#7A6455]">
                      {t("profile.photoHint")}
                    </p>
                    {photo && (
                      <p className="mt-1 text-xs font-semibold text-[#A46338]">
                        {photo.name}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D8C5B4] bg-white px-4 py-2 text-xs font-semibold text-[#2C1A11] shadow-2xs transition-colors hover:bg-[#F5ECE5]">
                    <Upload size={14} className="text-[#8A6B54]" />
                    <span>{t("profile.uploadPhoto")}</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(event) =>
                        selectPhoto(event.target.files?.[0] || null)
                      }
                    />
                  </label>
                </div>
              </section>

              {/* Status Feedback & Action Buttons */}
              <div className={`${styles.profileActions} mt-6 flex flex-col justify-between gap-4 border-t border-[#EADCCF]/80 pt-5 sm:flex-row sm:items-center`}>
                <div>
                  {error && (
                    <p
                      role="alert"
                      className="text-sm font-medium text-red-700"
                    >
                      {error}
                    </p>
                  )}
                  {success && (
                    <p
                      role="status"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#3F5A36]"
                    >
                      <CheckCircle2 size={16} />
                      <span>{success}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={reset}
                    disabled={saving}
                    className="rounded-xl border border-[#E3D4C5] bg-transparent px-5 py-2.5 text-sm font-medium text-[#5C4A3E] transition-colors hover:bg-[#F5ECE5] hover:text-[#2C1A11] disabled:opacity-50"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2C1A11] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#3E271D] disabled:opacity-60"
                  >
                    {saving && (
                      <LoaderCircle size={15} className="animate-spin" />
                    )}
                    <span>
                      {saving ? t("profile.saving") : t("profile.saveChanges")}
                    </span>
                  </button>
                </div>
              </div>
            </form>

            {/* 3. MEMBERSHIP / CURRENT PLAN CARD */}
            {subscriptionLoading ? (
              <div className="h-28 animate-pulse rounded-2xl border border-[#EADCCF] bg-[#FBF8F5]" />
            ) : (
              subscription && (
                <section
                  aria-label={t("subscription.currentPlan")}
                  className={`${styles.profilePlan} flex flex-col justify-between gap-5 rounded-2xl border border-[#EADCCF] bg-[#FBF8F5] p-6 shadow-[0_10px_30px_-15px_rgba(44,26,17,0.07)] md:flex-row md:items-center`}
                >
                  {/* Left: Plan Icon, Plan Name, Active Badge & Validity */}
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2C1A11] text-[#D4A373] shadow-xs">
                      {subscription.plan === "PRO" ? (
                        <Crown size={20} />
                      ) : (
                        <Sparkles size={20} />
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-lg font-bold tracking-tight text-[#2C1A11]">
                          {t(`subscription.planNames.${subscription.plan}`)}{" "}
                          {t("subscription.plan")}
                        </h3>
                        <span className="inline-flex items-center rounded-full border border-[#D8C7B6] bg-[#F3EAE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C4332]">
                          {subscription.status === "ACTIVE"
                            ? t("subscription.active")
                            : subscription.status}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-medium text-[#7A6455]">
                        {subscription.expiresAt && subscription.plan !== "FREE"
                          ? subscription.autoRenew
                            ? t("subscription.renewsOn", {
                              date: formatDate(subscription.expiresAt),
                            })
                            : t("subscription.validUntil", {
                              date: formatDate(subscription.expiresAt),
                            })
                          : t("subscription.currentPlan")}
                      </p>
                    </div>
                  </div>

                  {/* Center: Mini Limit Usage Indicator */}
                  <div className="min-w-[200px] rounded-xl border border-[#EAE0D5] bg-[#FAF6F2] px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[#5C4A3E]">
                      <span>
                        {t("subscription.activeListings", {
                          count: maxAllowedListings,
                        })}
                      </span>
                      <span className="text-[#2C1A11]">
                        {activeListingsCount}/{maxAllowedListings}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5D9CC]">
                      <div
                        className="h-full rounded-full bg-[#2C1A11] transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            usedRatio,
                            activeListingsCount > 0 ? 10 : 0
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Right: Manage Plan Link */}
                  <div className="shrink-0">
                    <Link
                      href="/subscription"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8C5B4] bg-white px-4 py-2.5 text-xs font-semibold text-[#2C1A11] shadow-2xs transition-colors hover:bg-[#F5ECE5]"
                    >
                      <span>{t("subscription.managePlan")}</span>
                      <ArrowUpRight size={14} className="text-[#8A6B54]" />
                    </Link>
                  </div>
                </section>
              )
            )}

            {/* Agency Quick Card */}
            <section className={`${styles.profileAgency} flex flex-col justify-between gap-4 rounded-2xl border border-[#EADCCF] bg-[#FBF8F5] p-6 shadow-[0_10px_30px_-15px_rgba(44,26,17,0.07)] sm:flex-row sm:items-center`}>
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5D7C8] bg-[#FAF6F2] text-[#6B442A]">
                  <Building2 size={19} />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7B63]">
                    {t("agency.eyebrow")}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-[#2C1A11]">
                    {agencyLoading
                      ? t("common.loading")
                      : agency
                        ? agency.name
                        : t("agency.createYourAgency")}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#7A6455]">
                    {agency ? t("agency.dashboardCopy") : t("agency.createCopy")}
                  </p>
                </div>
              </div>

              <Link
                href={agency ? "/my-agency" : "/agency/create"}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D8C5B4] bg-white px-4 py-2.5 text-xs font-semibold text-[#2C1A11] shadow-2xs transition-colors hover:bg-[#F5ECE5]"
              >
                <span>{agency ? t("agency.myAgency") : t("agency.create")}</span>
                <ArrowUpRight size={14} className="text-[#8A6B54]" />
              </Link>
            </section>
          </div>
        </div>
      </div>
    </main>
    <SignOutDialog
      open={signOutConfirmOpen}
      title={t("common.signOutTitle")}
      description={t("common.signOutDescription")}
      cancelLabel={t("common.cancel")}
      confirmLabel={t("common.signOutConfirm")}
      onCancel={() => setSignOutConfirmOpen(false)}
      onConfirm={() => { setSignOutConfirmOpen(false); void signOut(); }}
    />
    </>
  );
}
