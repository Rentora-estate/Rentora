"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowUp,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";

import {
  useEffect,
  useRef,
} from "react";

import {
  usePathname,
} from "next/navigation";

import { useAuth } from "@/context/auth-context";
import { useI18n } from "@/context/i18n-context";
import { useRentoraAi } from "@/context/rentora-ai-context";

import { getRentoraAiCopy } from "@/lib/rentora-ai-copy";

import { RentoraAiPropertyCard } from "./rentora-ai-property-card";
import styles from "./rentora-ai.module.css";

const MAX_MESSAGE_LENGTH = 500;
const AUTO_SCROLL_DISTANCE = 96;

const HIDDEN_PATHS = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/account-blocked",
];

export function RentoraAiPanel() {
  const pathname =
    usePathname();

  const { user } =
    useAuth();

  const { locale } =
    useI18n();

  const {
    messages,
    isOpen,
    loading,
    error,
    draft,
    quota,
    setDraft,
    closePanel,
    sendMessage,
    retryMessage,
    resetConversation,
    clearError,
  } = useRentoraAi();

  const copy =
    getRentoraAiCopy(locale);

  const scrollRef =
    useRef<HTMLDivElement>(
      null,
    );

  const panelRef =
    useRef<HTMLElement>(null);

  const textareaRef =
    useRef<HTMLTextAreaElement>(null);

  const shouldAutoScrollRef =
    useRef(true);

  const hidden =
    HIDDEN_PATHS.some(
      (path) =>
        pathname === path ||
        pathname.startsWith(
          `${path}/`,
        ),
    );

  useEffect(() => {
    if (!isOpen || hidden) {
      return;
    }

    const closeOnEscape = (
      event: KeyboardEvent,
    ) => {
      if (
        event.key === "Escape"
      ) {
        closePanel();
      }
    };

    document.addEventListener(
      "keydown",
      closeOnEscape,
    );

    return () =>
      document.removeEventListener(
        "keydown",
        closeOnEscape,
      );
  }, [
    isOpen,
    hidden,
    closePanel,
  ]);

  useEffect(() => {
    if (!isOpen || hidden) return;

    const scrollY = window.scrollY;
    const previous = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
      paddingRight: document.body.style.paddingRight,
    };

    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.documentElement.dataset.rentoraAiOpen = "true";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      delete document.documentElement.dataset.rentoraAiOpen;
      document.body.style.position = previous.position;
      document.body.style.top = previous.top;
      document.body.style.left = previous.left;
      document.body.style.right = previous.right;
      document.body.style.width = previous.width;
      document.body.style.overflow = previous.overflow;
      document.body.style.paddingRight = previous.paddingRight;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen, hidden]);

  useEffect(() => {
    if (!isOpen || hidden) return;

    const panel = panelRef.current;
    const viewport = window.visualViewport;
    if (!panel) return;

    const syncViewport = () => {
      panel.style.setProperty(
        "--ai-viewport-height",
        `${Math.round(viewport?.height ?? window.innerHeight)}px`,
      );
      panel.style.setProperty(
        "--ai-viewport-top",
        `${Math.round(viewport?.offsetTop ?? 0)}px`,
      );
    };

    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    window.addEventListener("resize", syncViewport);

    return () => {
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, [isOpen, hidden]);

  useEffect(() => {
    if (!isOpen || hidden) return;

    const element =
      scrollRef.current;

    if (!element || !shouldAutoScrollRef.current) return;

    const frame = window.requestAnimationFrame(() => {
      element.scrollTo({
        top: element.scrollHeight,
        behavior: "smooth",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    messages,
    loading,
    error,
    isOpen,
    hidden,
  ]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || hidden) return;

    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 144)}px`;
  }, [draft, isOpen, hidden]);

  if (
    hidden ||
    !isOpen
  ) {
    return null;
  }

  const submit = async () => {
    if (!draft.trim() || loading) {
      return;
    }

    shouldAutoScrollRef.current = true;
    await sendMessage(draft);
  };

  return (
    <>
      <button
        type="button"
        aria-label={copy.close}
        onClick={closePanel}
        className={`${styles.backdrop} rentora-ai-backdrop`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Rentora AI"
        aria-busy={loading}
        ref={panelRef}
        className={`${styles.panel} rentora-ai-panel`}
      >
        <div className={styles.panelInner}>
          <header className={styles.header}>
            <div className={styles.identity}>
              <div className={styles.identityIcon}>
                <Sparkles
                  size={18}
                />
              </div>

              <div className={styles.identityCopy}>
                <div>
                  <h2>
                    Rentora AI
                  </h2>
                </div>

                <p>
                  {
                    copy.panelSubtitle
                  }
                </p>

                {quota && (
                  <span className={styles.quota}>
                    {copy.requestsRemaining.replace(
                      "{count}",
                      String(quota.remaining),
                    )}
                  </span>
                )}
              </div>
            </div>

            <div className={styles.headerActions}>
              {messages.length >
                0 && (
                <button
                  type="button"
                  onClick={
                    resetConversation
                  }
                  title={
                    copy.reset
                  }
                  aria-label={
                    copy.reset
                  }
                  className={styles.iconButton}
                  disabled={loading}
                >
                  <RotateCcw
                    size={16}
                  />
                </button>
              )}

              <button
                type="button"
                onClick={
                  closePanel
                }
                aria-label={
                  copy.close
                }
                className={styles.iconButton}
              >
                <X
                  size={18}
                />
              </button>
            </div>
          </header>

          <div
            ref={scrollRef}
            className={styles.messages}
            onScroll={(event) => {
              const element = event.currentTarget;
              const distanceFromEnd =
                element.scrollHeight - element.scrollTop - element.clientHeight;

              shouldAutoScrollRef.current =
                distanceFromEnd <= AUTO_SCROLL_DISTANCE;
            }}
          >
            {messages.length ===
              0 && (
              <div className={styles.empty}>
                <div className={styles.emptyIcon}>
                  <Sparkles
                    size={23}
                  />
                </div>

                <h3>
                  {
                    copy.welcomeTitle
                  }
                </h3>

                <p>
                  {
                    copy.welcomeText
                  }
                </p>

                {!user && (
                  <div className={styles.guestHint}>
                    <p>
                      {
                        copy.guestHint
                      }
                    </p>

                    <Link
                      href="/login"
                      onClick={closePanel}
                    >
                      {
                        copy.signIn
                      }
                    </Link>
                  </div>
                )}

                <p className={styles.disclaimer}>
                  {
                    copy.disclaimer
                  }
                </p>
              </div>
            )}

            <div className={styles.conversation}>
              {messages.map(
                (message) => {
                  const isUser =
                    message.role ===
                    "user";

                  return (
                    <div
                      key={
                        message.id
                      }
                      className={`${styles.messageRow} ${
                        isUser
                          ? styles.messageRowUser
                          : styles.messageRowAssistant
                      }`}
                    >
                      <div
                        className={styles.messageGroup}
                      >
                        {!isUser && (
                          <div className={styles.messageLabel}>
                            <Sparkles
                              size={
                                11
                              }
                            />
                            Rentora AI
                          </div>
                        )}

                        <div
                          className={`${styles.bubble} ${
                            isUser
                              ? styles.bubbleUser
                              : styles.bubbleAssistant
                          }`}
                        >
                          {
                            message.text
                          }
                        </div>

                        {message.status ===
                          "error" && (
                          <button
                            type="button"
                            onClick={() =>
                              void retryMessage(
                                message.id,
                              )
                            }
                            disabled={loading}
                            className={styles.retryButton}
                          >
                            <RotateCcw
                              size={
                                12
                              }
                            />

                            {
                              copy.retry
                            }
                          </button>
                        )}

                        {!isUser &&
                          message
                            .properties &&
                          message
                            .properties
                            .length >
                            0 && (
                            <div className={styles.propertyResults}>
                              {message.properties.map(
                                (
                                  property,
                                ) => (
                                  <RentoraAiPropertyCard
                                    key={
                                      property.id
                                    }
                                    property={
                                      property
                                    }
                                  />
                                ),
                              )}
                            </div>
                          )}

                        {!isUser &&
                          message.status === "sent" &&
                          Array.isArray(message.properties) &&
                          message.properties.length === 0 && (
                            <p className={styles.noResults}>{copy.noResults}</p>
                          )}
                      </div>
                    </div>
                  );
                },
              )}

              {loading && (
                <div className={`${styles.messageRow} ${styles.messageRowAssistant}`}>
                  <div className={styles.loadingBubble}>
                      <Loader2
                        size={14}
                        className="animate-spin text-[#a8794f]"
                      />

                      {
                        copy.searching
                      }
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className={styles.error} role="alert">
                <AlertCircle
                  size={15}
                  className="mt-0.5 flex-none"
                />

                <span>
                  {error}
                </span>

                <button
                  type="button"
                  onClick={clearError}
                  aria-label={copy.dismiss}
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          <footer className={styles.composerArea}>
            <form
              onSubmit={(
                event,
              ) => {
                event.preventDefault();

                void submit();
              }}
              className={styles.composer}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={MAX_MESSAGE_LENGTH}
                value={draft}
                placeholder={
                  copy.inputPlaceholder
                }
                onChange={(
                  event,
                ) =>
                  setDraft(
                    event
                      .target
                      .value,
                  )
                }
                onKeyDown={(
                  event,
                ) => {
                  if (
                    event.key ===
                      "Enter" &&
                    !event.shiftKey &&
                    (event.metaKey ||
                      event.ctrlKey ||
                      window.matchMedia("(pointer: fine)").matches) &&
                    !event
                      .nativeEvent
                      .isComposing
                  ) {
                    event.preventDefault();

                    void submit();
                  }
                }}
              />

              <button
                type="submit"
                disabled={
                  loading ||
                  !draft.trim()
                }
                aria-label={
                  copy.send
                }
                className={styles.sendButton}
              >
                {loading ? (
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                ) : (
                  <ArrowUp
                    size={17}
                    strokeWidth={
                      2.5
                    }
                  />
                )}
              </button>
            </form>

            {draft.length >= 420 && (
              <div className={styles.composerMeta} aria-live="polite">
                {draft.length} / {MAX_MESSAGE_LENGTH}
              </div>
            )}
          </footer>
        </div>
      </aside>
    </>
  );
}
