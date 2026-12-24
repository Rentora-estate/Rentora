"use client";

import Link from "next/link";
import Image from "next/image";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CreditCard,
  Heart,
  House,
  LayoutGrid,
  LogIn,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  Plus,
  UserRound,
  UserPlus,
  X,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { useAuth } from "@/context/auth-context";
import { useUnreadMessages } from "@/context/unread-messages-context";
import { useI18n } from "@/context/i18n-context";
import { getMyAgency, invalidateMyAgency } from "@/lib/api";
import { queryWithSearchParams } from "@/lib/property-search";

import { RentoraLogo } from "./rentora-logo";
import { SignOutDialog } from "./sign-out-dialog";

const isActive = (path: string, href: string) =>
  href === "/properties"
    ? path === "/properties" ||
    path.startsWith("/properties/") ||
    path === "/search"
    : path === href || path.startsWith(`${href}/`);

type AgencyMenuState = "checking" | "exists" | "missing" | "error";

function useRouteScopedBoolean(scopeKey: string) {
  const [state, setState] = useState({ scopeKey, value: false });
  const value = state.scopeKey === scopeKey ? state.value : false;

  const setValue = useCallback(
    (next: boolean | ((current: boolean) => boolean)) => {
      setState((current) => {
        const currentValue = current.scopeKey === scopeKey ? current.value : false;
        return {
          scopeKey,
          value: typeof next === "function" ? next(currentValue) : next,
        };
      });
    },
    [scopeKey],
  );

  return [value, setValue] as const;
}

function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const options = [
    {
      value: "en" as const,
      flag: "/flags/gb.svg",
      label: t("language.english"),
    },
    {
      value: "ru" as const,
      flag: "/flags/ru.svg",
      label: t("language.russian"),
    },
    {
      value: "am" as const,
      flag: "/flags/am.svg",
      label: t("language.armenian"),
    },
  ];

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (
        root.current &&
        !root.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", close);

    return () => {
      document.removeEventListener("pointerdown", close);
    };
  }, []);

  return (
    <div
      ref={root}
      className={`language-selector ${compact ? "language-selector-mobile" : ""
        }`}
    >
      <button
        type="button"
        className="language-selector-trigger"
        aria-label={t("language.label")}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setIsOpen(false);
          }

          if (event.key === "ArrowDown") {
            event.preventDefault();
            setIsOpen(true);

            window.setTimeout(
              () =>
                root.current
                  ?.querySelector<HTMLButtonElement>(
                    "[role='menuitemradio']",
                  )
                  ?.focus(),
              0,
            );
          }
        }}
      >
        <LanguageFlag
          src={
            options.find((option) => option.value === locale)?.flag ??
            "/flags/gb.svg"
          }
        />

        <ChevronDown size={13} />
      </button>

      {isOpen && (
        <div
          className="language-selector-menu"
          role="menu"
          aria-label={t("language.label")}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsOpen(false);

              root.current
                ?.querySelector<HTMLButtonElement>(
                  ".language-selector-trigger",
                )
                ?.focus();
            }
          }}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={locale === option.value}
              className={
                locale === option.value ? "is-active" : ""
              }
              onClick={() => {
                setLocale(option.value);
                setIsOpen(false);
              }}
            >
              <LanguageFlag src={option.flag} />

              <span>{option.label}</span>

              {locale === option.value && (
                <span className="language-selector-check">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LanguageFlag({ src }: { src: string }) {
  return (
    <span className="language-selector-flag" aria-hidden="true">
      <Image src={src} alt="" width={20} height={14} />
    </span>
  );
}

export function Header() {
  const { user, loading, signOut } = useAuth();
  const { t } = useI18n();
  const { totalUnread } = useUnreadMessages();

  const pathname = usePathname();
  const params = useSearchParams();
  const paramsKey = params.toString();
  const navigationKey = `${pathname}?${paramsKey}`;

  const [open, setOpen] = useRouteScopedBoolean(navigationKey);
  const [requestedAccountOpen, setAccountOpen] = useRouteScopedBoolean(navigationKey);
  const [requestedAuthOptionsOpen, setAuthOptionsOpen] = useRouteScopedBoolean(navigationKey);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const accountOpen = requestedAccountOpen && !loading && Boolean(user);
  const authOptionsOpen = requestedAuthOptionsOpen && !loading && !user;

  const accountMenuRoot = useRef<HTMLDivElement>(null);
  const authOptionsRoot = useRef<HTMLDivElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);

  const [agencyResult, setAgencyResult] = useState<{
    userId: number | null;
    state: AgencyMenuState;
  }>({ userId: null, state: "checking" });
  const agencyUserId = user?.id;
  const agencyState = !user
    ? "missing"
    : agencyResult.userId === user.id
      ? agencyResult.state
      : "checking";

  // Close desktop dropdowns on outside click or Escape.
  useEffect(() => {
    if (!accountOpen && !authOptionsOpen) {
      return;
    }

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;

      if (
        accountOpen &&
        accountMenuRoot.current &&
        !accountMenuRoot.current.contains(target)
      ) {
        setAccountOpen(false);
      }

      if (
        authOptionsOpen &&
        authOptionsRoot.current &&
        !authOptionsRoot.current.contains(target)
      ) {
        setAuthOptionsOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      setAccountOpen(false);
      setAuthOptionsOpen(false);

      if (authOptionsOpen) {
        authOptionsRoot.current
          ?.querySelector<HTMLButtonElement>(
            ".auth-choice-trigger",
          )
          ?.focus();
      } else {
        accountMenuRoot.current
          ?.querySelector<HTMLButtonElement>(
            ".account-menu-trigger",
          )
          ?.focus();
      }
    };

    document.addEventListener(
      "pointerdown",
      closeOnOutsidePointer,
    );

    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener(
        "pointerdown",
        closeOnOutsidePointer,
      );

      document.removeEventListener(
        "keydown",
        closeOnEscape,
      );
    };
  }, [accountOpen, authOptionsOpen, setAccountOpen, setAuthOptionsOpen]);

  // Lock background scrolling while the mobile navigation is open.
  useEffect(() => {
    if (!open) {
      return;
    }

    const body = document.body;
    const scrollY = window.scrollY;
    const bodyStyle = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    body.dataset.mobileMenuOpen = "true";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";

    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusFrame = window.requestAnimationFrame(() => {
      mobileMenuRef.current
        ?.querySelector<HTMLElement>("a, button")
        ?.focus();
    });

    const handleMenuKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        mobileMenuButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab" || !mobileMenuRef.current) return;

      const focusable = Array.from(
        mobileMenuRef.current.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        ),
      );
      const first = focusable[0];
      const last = focusable.at(-1);

      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleMenuKeydown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleMenuKeydown);
      delete body.dataset.mobileMenuOpen;
      body.style.position = bodyStyle.position;
      body.style.top = bodyStyle.top;
      body.style.left = bodyStyle.left;
      body.style.right = bodyStyle.right;
      body.style.width = bodyStyle.width;
      body.style.overflow = bodyStyle.overflow;
      body.style.paddingRight = bodyStyle.paddingRight;
      window.scrollTo(0, scrollY);
    };
  }, [open, setOpen]);

  // Site chrome persists across client navigation. The API-level cache also
  // deduplicates StrictMode and any other consumers; navigation is not invalidation.
  useEffect(() => {
    if (agencyUserId == null) {
      invalidateMyAgency();
      return;
    }

    let active = true;
    getMyAgency(agencyUserId)
      .then((agency) => {
        if (!active) return;

        setAgencyResult({
          userId: agencyUserId,
          state: agency ? "exists" : "missing",
        });
      })
      .catch(() => {
        if (!active) return;

        setAgencyResult({
          userId: agencyUserId,
          state: "error",
        });
      });

    return () => {
      active = false;
    };
  }, [agencyUserId, pathname]);

  const filters = queryWithSearchParams(params).toString();

  const mapHref = `/map${filters ? `?${filters}` : ""}`;

  const exploreHref =
    pathname === "/map"
      ? `/search${filters ? `?${filters}` : ""}`
      : "/properties";

  const links = [
    {
      href: exploreHref,
      label: t("navigation.explore"),
      icon: House,
      section: "explore",
    },
    {
      href: mapHref,
      label: t("navigation.map"),
      icon: Map,
      section: "map",
    },
    {
      href: "/favorites",
      label: t("navigation.saved"),
      icon: Heart,
      section: "saved",
    },
    {
      href: "/messages",
      label: t("navigation.messages"),
      icon: MessageCircle,
      section: "messages",
    },
  ];

  const accountLinks = [
    {
      href: "/profile",
      label: t("navigation.profile"),
      icon: UserRound,
    },
    {
      href: "/my-properties",
      label: t("navigation.myListings"),
      icon: LayoutGrid,
    },
    {
      href: "/favorites",
      label: t("navigation.savedHomes"),
      icon: Heart,
    },
    {
      href: "/messages",
      label: t("navigation.messages"),
      icon: MessageCircle,
    },
    {
      href: "/support",
      label: t("navigation.support"),
      icon: CircleHelp,
    },
    {
      href: "/trust",
      label: t("navigation.trust"),
      icon: ShieldCheck,
    },
    {
      href: "/subscription",
      label: t("subscription.managePlan"),
      icon: CreditCard,
    },
  ];

  const agencyLabel =
    agencyState === "missing"
      ? t("agency.create")
      : t("agency.myAgency");

  const agencyChecking = agencyState === "checking";

  const handleSignOut = () => {
    setAccountOpen(false);
    setOpen(false);
    setSignOutConfirmOpen(true);
  };

  const confirmSignOut = () => {
    setSignOutConfirmOpen(false);
    void signOut();
  };

  const closeSignOutConfirm = () => setSignOutConfirmOpen(false);

  const handleAuthNavigation = () => {
    setAuthOptionsOpen(false);
    setOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[#e7dfd4] bg-[#fbf9f5]/90 backdrop-blur-xl">
        <div className="shell flex min-h-[88px] items-center justify-between py-4">
          <Link
            href="/"
            aria-label={t("navigation.homeLabel")}
            className="site-brand-link inline-flex shrink-0 items-center"
          >
            <RentoraLogo variant="header" size="nav" />
          </Link>

          {/* Desktop navigation */}
          <nav className="hidden items-center gap-1 rounded-2xl border border-stone-200/80 bg-white/70 p-1 xl:flex">
            {links.map((link) => {
              const Icon = link.icon;

              return (
                <Link
                  key={link.section}
                  href={link.href}
                  className={`nav-link ${isActive(
                    pathname,
                    link.section === "explore"
                      ? "/properties"
                      : link.href,
                  )
                    ? "is-active"
                    : ""
                    }`}
                  aria-label={link.section === "messages" && totalUnread > 0 ? `${link.label}, ${t("messages.unreadCount", { count: totalUnread })}` : undefined}
                >
                  <span className="relative inline-flex">
                    <Icon size={15} />
                    {link.section === "messages" && totalUnread > 0 && <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[#fbf9f5] bg-sky-500" aria-hidden="true" />}
                  </span>
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop actions */}
          <div className="hidden items-center gap-3 xl:flex">
            <LanguageSelector />

            <Link
              href="/properties/create"
              className="btn-secondary gap-1.5 px-3 py-2 text-xs"
            >
              <Plus size={15} />
              {t("navigation.addListing")}
            </Link>

            {loading ? (
              <div
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#eee5da] px-3"
                role="status"
                aria-label={t("navigation.loadingAccount")}
              >
                <span className="h-7 w-7 animate-pulse rounded-lg bg-stone-200" />
                <span className="h-2 w-12 animate-pulse rounded-full bg-stone-200" />
              </div>
            ) : user ? (
              <div className="relative" ref={accountMenuRoot}>
                <button
                  type="button"
                  onClick={() =>
                    setAccountOpen((value) => !value)
                  }
                  className={`account-menu-trigger ${accountOpen ? "is-open" : ""
                    }`}
                  aria-label={
                    user.name || t("navigation.profile")
                  }
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#ead8bd] text-[#513f30]">
                    <UserRound size={16} />
                  </span>

                  <span className="max-w-24 truncate text-sm font-bold text-stone-700">
                    {user.name || t("navigation.profile")}
                  </span>

                  <ChevronDown size={15} />
                </button>

                {accountOpen && (
                  <div
                    className="account-menu !min-w-[270px]"
                    role="menu"
                    aria-label={t("navigation.profile")}
                  >
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                    >
                      <UserRound size={15} />
                      {t("navigation.profile")}
                    </Link>

                    <div
                      className="my-1 h-px bg-[#eee5da]"
                      aria-hidden="true"
                    />

                    <Link
                      href={
                        agencyState === "missing"
                          ? "/agency/create"
                          : "/my-agency"
                      }
                      role="menuitem"
                      onClick={() => setAccountOpen(false)}
                      aria-current={
                        pathname === "/my-agency" ||
                          pathname === "/agency/create"
                          ? "page"
                          : undefined
                      }
                    >
                      <Building2 size={15} />
                      {agencyChecking
                        ? t("agency.myAgency")
                        : agencyLabel}
                    </Link>

                    {accountLinks.slice(1).map(
                      ({ href, label, icon: Icon }) => (
                        <Link
                          key={href}
                          href={href}
                          role="menuitem"
                          onClick={() => setAccountOpen(false)}
                          aria-label={href === "/messages" && totalUnread > 0 ? `${label}, ${t("messages.unreadCount", { count: totalUnread })}` : undefined}
                        >
                          <span className="relative inline-flex"><Icon size={15} />{href === "/messages" && totalUnread > 0 && <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-sky-500" aria-hidden="true" />}</span>
                          {label}
                        </Link>
                      ),
                    )}

                    <div
                      className="my-1 h-px bg-[#eee5da]"
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                    >
                      <LogOut size={15} />
                      {t("navigation.logOut")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative" ref={authOptionsRoot}>
                <button
                  type="button"
                  className="auth-choice-trigger btn-secondary inline-flex items-center gap-2 px-3 py-2 text-xs"
                  onClick={() =>
                    setAuthOptionsOpen((value) => !value)
                  }
                  aria-haspopup="menu"
                  aria-expanded={authOptionsOpen}
                >
                  <LogIn size={15} />

                  <span>
                    {t("auth.signIn")} / {t("navigation.createAccount")}
                  </span>

                  <ChevronDown size={14} />
                </button>

                {authOptionsOpen && (
                  <div
                    className="account-menu !min-w-[220px]"
                    role="menu"
                    aria-label={`${t("auth.signIn")} / ${t("navigation.createAccount")}`}
                  >
                    <Link
                      href="/login"
                      role="menuitem"
                      onClick={handleAuthNavigation}
                    >
                      <LogIn size={15} />
                      {t("auth.signIn")}
                    </Link>

                    <Link
                      href="/register"
                      role="menuitem"
                      onClick={handleAuthNavigation}
                    >
                      <UserPlus size={15} />
                      {t("navigation.createAccount")}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile language switcher is always accessible beside navigation. */}
          <div className="mobile-header-actions xl:hidden">
            <LanguageSelector compact />
            <button
              ref={mobileMenuButtonRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="mobile-menu-toggle"
              aria-label={open ? t("common.close") : t("navigation.menu")}
              aria-expanded={open}
              aria-controls="rentora-mobile-navigation"
              aria-haspopup="dialog"
            >
              {open ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation — rendered outside <header> so backdrop-blur on <header> does not trap fixed positioning */}
      {open && (
        <div
          className="mobile-navigation-backdrop xl:hidden"
          onClick={() => setOpen(false)}
        >
          <nav
            ref={mobileMenuRef}
            className="mobile-navigation-sheet shell"
            id="rentora-mobile-navigation"
            aria-label={t("navigation.menu")}
            aria-modal="true"
            role="dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-navigation-sheet-head">
              <div>
                <span>{t("navigation.menu")}</span>
                <small>{t("navigation.menuCopy")}</small>
              </div>
            </div>

            {loading ? (
              <div className="mobile-navigation-user is-loading" role="status" aria-label={t("common.loading")}>
                <span className="mobile-navigation-avatar" />
                <span className="mobile-navigation-user-copy">
                  <i />
                  <i />
                </span>
              </div>
            ) : user ? (
              <Link href="/profile" onClick={() => setOpen(false)} className="mobile-navigation-user">
                <span className="mobile-navigation-avatar">
                  {user.image?.url ? (
                    <Image src={user.image.url} alt="" width={52} height={52} unoptimized />
                  ) : (
                    (user.name || t("navigation.profile")).slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="mobile-navigation-user-copy">
                  <strong>{user.name || t("navigation.profile")}</strong>
                  <small>{t("navigation.viewProfile")}</small>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <div className="mobile-navigation-guest">
                <span><UserRound size={20} /></span>
                <div>
                  <strong>{t("navigation.guestTitle")}</strong>
                  <small>{t("navigation.guestCopy")}</small>
                </div>
              </div>
            )}

            <div className="mobile-navigation-groups">
              <section className="mobile-navigation-group" aria-labelledby="mobile-discover-title">
                <p id="mobile-discover-title">{t("navigation.discover")}</p>
                <div className="mobile-navigation-list">
                  {links
                    .filter((link) => link.section !== "messages" && (user || link.section !== "saved"))
                    .map((link) => {
                      const Icon = link.icon;
                      const activeHref = link.section === "explore"
                        ? "/properties"
                        : link.section === "map"
                          ? "/map"
                          : link.href;

                      return (
                        <Link
                          key={link.section}
                          href={link.href}
                          onClick={() => setOpen(false)}
                          className={`mobile-navigation-link ${isActive(pathname, activeHref) ? "is-active" : ""}`}
                          aria-current={isActive(pathname, activeHref) ? "page" : undefined}
                        >
                          <span className="mobile-navigation-link-icon"><Icon size={18} /></span>
                          <span>{link.label}</span>
                          <ChevronRight size={15} className="mobile-navigation-link-arrow" aria-hidden="true" />
                        </Link>
                      );
                    })}
                </div>
              </section>

              {user ? (
                <>
                  <section className="mobile-navigation-group" aria-labelledby="mobile-activity-title">
                    <p id="mobile-activity-title">{t("navigation.activity")}</p>
                    <div className="mobile-navigation-list">
                      <Link
                        href="/messages"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/messages") ? "is-active" : ""}`}
                        aria-current={isActive(pathname, "/messages") ? "page" : undefined}
                      >
                        <span className="mobile-navigation-link-icon relative"><MessageCircle size={18} />{totalUnread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-[#fbf9f5] bg-sky-500" aria-hidden="true" />}</span>
                        <span>{t("navigation.messages")}</span>
                        {totalUnread > 0 && <span className="sr-only">{t("messages.unreadCount", { count: totalUnread })}</span>}
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/my-properties"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/my-properties") ? "is-active" : ""}`}
                        aria-current={isActive(pathname, "/my-properties") ? "page" : undefined}
                      >
                        <span className="mobile-navigation-link-icon"><LayoutGrid size={18} /></span>
                        <span>{t("navigation.myListings")}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" aria-hidden="true" />
                      </Link>
                    </div>
                  </section>

                  <section className="mobile-navigation-group" aria-labelledby="mobile-manage-title">
                    <p id="mobile-manage-title">{t("navigation.manage")}</p>
                    <div className="mobile-navigation-list">
                      <Link href="/properties/create" onClick={() => setOpen(false)} className="mobile-navigation-primary">
                        <span><Plus size={18} /></span>
                        <strong>{t("navigation.addListing")}</strong>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                      <Link
                        href={agencyState === "missing" ? "/agency/create" : "/my-agency"}
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${pathname === "/my-agency" || pathname === "/agency/create" ? "is-active" : ""}`}
                        aria-current={pathname === "/my-agency" || pathname === "/agency/create" ? "page" : undefined}
                      >
                        <span className="mobile-navigation-link-icon"><Building2 size={18} /></span>
                        <span>{agencyChecking ? t("agency.myAgency") : agencyLabel}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/subscription"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/subscription") ? "is-active" : ""}`}
                        aria-current={isActive(pathname, "/subscription") ? "page" : undefined}
                      >
                        <span className="mobile-navigation-link-icon"><CreditCard size={18} /></span>
                        <span>{t("subscription.managePlan")}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" aria-hidden="true" />
                      </Link>
                    </div>
                  </section>


                  <section
                    className="mobile-navigation-group"
                    aria-labelledby="mobile-account-title"
                  >
                    <p id="mobile-account-title">{t("navigation.account")}</p>

                    <div className="mobile-navigation-list">
                      <Link
                        href="/profile"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/profile") ? "is-active" : ""}`}
                      >
                        <span className="mobile-navigation-link-icon">
                          <UserRound size={18} />
                        </span>
                        <span>{t("navigation.profile")}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" />
                      </Link>

                      <Link
                        href="/support"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/support") ? "is-active" : ""}`}
                      >
                        <span className="mobile-navigation-link-icon">
                          <CircleHelp size={18} />
                        </span>
                        <span>{t("navigation.support")}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" />
                      </Link>

                      <Link
                        href="/trust"
                        onClick={() => setOpen(false)}
                        className={`mobile-navigation-link ${isActive(pathname, "/trust") ? "is-active" : ""}`}
                        aria-current={isActive(pathname, "/trust") ? "page" : undefined}
                      >
                        <span className="mobile-navigation-link-icon">
                          <ShieldCheck size={18} />
                        </span>
                        <span>{t("navigation.trust")}</span>
                        <ChevronRight size={15} className="mobile-navigation-link-arrow" />
                      </Link>

                      <button
                        type="button"
                        className="mobile-navigation-link mobile-navigation-logout"
                        onClick={handleSignOut}
                      >
                        <span className="mobile-navigation-link-icon">
                          <LogOut size={18} />
                        </span>
                        <span>{t("navigation.logOut")}</span>
                      </button>
                    </div>
                  </section>
                </>
              ) : (
                <section className="mobile-navigation-group mobile-navigation-auth" aria-labelledby="mobile-account-title">
                  <p id="mobile-account-title">{t("navigation.account")}</p>
                  <div>
                    <Link href="/login" onClick={handleAuthNavigation} className="mobile-navigation-primary">
                      <span><LogIn size={18} /></span>
                      <strong>{t("auth.signIn")}</strong>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                    <Link href="/register" onClick={handleAuthNavigation} className="mobile-navigation-register">
                      <UserPlus size={17} />
                      {t("navigation.createAccount")}
                    </Link>
                  </div>
                </section>
              )}
            </div>
          </nav >
        </div >
      )
      }
      <SignOutDialog
        open={signOutConfirmOpen}
        title={t("common.signOutTitle")}
        description={t("common.signOutDescription")}
        cancelLabel={t("common.cancel")}
        confirmLabel={t("common.signOutConfirm")}
        onCancel={closeSignOutConfirm}
        onConfirm={confirmSignOut}
      />
    </>
  );
}

export function Footer() {
  const { t } = useI18n();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="shell site-footer__main">
        <div className="site-footer__brand">
          <Link
            href="/"
            aria-label={t("navigation.homeLabel")}
            className="site-footer__brand-link"
          >
            <RentoraLogo variant="light" size="footer" />
          </Link>
          <p>{t("navigation.rentoraTagline")}</p>
        </div>

        <nav
          className="site-footer__navigation"
          aria-label={t("footer.navigationLabel")}
        >
          <div className="site-footer__group">
            <p>{t("footer.discover")}</p>
            <Link href="/properties">{t("footer.exploreHomes")}</Link>
            <Link href="/map">{t("navigation.map")}</Link>
            <Link href="/agencies">{t("footer.agencies")}</Link>
            <Link href="/trust">{t("navigation.trust")}</Link>
          </div>

          <div className="site-footer__group">
            <p>{t("footer.decide")}</p>
            <Link href="/favorites">{t("navigation.savedHomes")}</Link>
            <Link href="/compare">{t("footer.compare")}</Link>
            <Link href="/messages">{t("navigation.messages")}</Link>
          </div>

          <div className="site-footer__group">
            <p>{t("footer.owners")}</p>
            <Link href="/properties/create">{t("navigation.addListing")}</Link>
            <Link href="/subscription">{t("footer.plans")}</Link>
            <Link href="/support">{t("navigation.support")}</Link>
          </div>
        </nav>
      </div>

      <div className="shell site-footer__bottom">
        <p>© {year} Rentora. {t("footer.rights")}</p>
        <p>{t("footer.armenia")}</p>
      </div>
    </footer>
  );
}

export function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const isMapWorkspace =
    pathname === "/map" ||
    pathname === "/my-properties/map";

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="min-h-0 flex-1">
        {children}
      </main>

      {!isMapWorkspace && <Footer />}
    </div>
  );
}
