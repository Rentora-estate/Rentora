"use client";

import { AxiosError } from "axios";
import {
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Headphones,
  LoaderCircle,
  Plus,
  RefreshCw,
  Send,
  Ticket,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useI18n } from "@/context/i18n-context";
import { apiMessage, supportApi } from "@/lib/api";
import type {
  SupportStatus,
  SupportTicket,
  SupportTicketType,
} from "@/types/models";

import { CustomSelect } from "./custom-select";
import styles from "./support-experience.module.css";

const ticketTypes: SupportTicketType[] = [
  "ACCOUNT",
  "PROPERTY",
  "PAYMENT",
  "CHAT",
  "TECHNICAL_PROBLEM",
  "MODERATION",
  "SECURITY",
  "FEATURE_REQUEST",
  "OTHER",
];

function statusTone(status: SupportStatus) {
  if (status === "CLOSED" || status === "CANCELED") return styles.muted;
  if (status === "RESOLVED") return styles.success;
  if (status === "OPEN" || status === "IN_PROGRESS") return styles.active;
  return styles.waiting;
}

function isEmptyListError(reason: unknown) {
  const error = reason as AxiosError<{ message?: string | string[] }>;
  const message = error.response?.data?.message;
  const text = Array.isArray(message) ? message.join(" ") : message || "";
  return (
    error.response?.status === 400 &&
    /no support|обращен|աջակցության/i.test(text)
  );
}

function StatusBadge({ status }: { status: SupportStatus }) {
  const { t } = useI18n();
  return (
    <span className={`${styles.status} ${statusTone(status)}`}>
      {t(`support.statuses.${status}`)}
    </span>
  );
}

type Notice = { tone: "success" | "error"; message: string } | null;

export function SupportView() {
  const { t, formatDate, locale } = useI18n();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [activeTicket, setActiveTicket] = useState<SupportTicket | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await supportApi.mine();
      setTickets(
        [...result].sort(
          (first, second) =>
            new Date(second.createdAt || 0).getTime() -
            new Date(first.createdAt || 0).getTime(),
        ),
      );
    } catch (reason) {
      if (isEmptyListError(reason)) setTickets([]);
      else setLoadError(apiMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadTickets(), 0);
    return () => window.clearTimeout(timer);
  }, [loadTickets]);

  const openTicket = async (ticket: SupportTicket) => {
    if (detailLoadingId !== null) return;
    setNotice(null);
    setActiveTicket(ticket);
    setDetailLoadingId(ticket.id);
    try {
      setActiveTicket(await supportApi.one(ticket.id));
    } catch (reason) {
      setActiveTicket(null);
      setNotice({ tone: "error", message: apiMessage(reason) });
    } finally {
      setDetailLoadingId(null);
    }
  };

  const completeCreate = async () => {
    await loadTickets();
    setFormOpen(false);
    setNotice({ tone: "success", message: t("support.created") });
  };

  const completeCancel = async (ticketId: number) => {
    const result = await supportApi.cancel(ticketId);
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === ticketId ? { ...ticket, status: "CANCELED" } : ticket,
      ),
    );
    setActiveTicket((current) =>
      current?.id === ticketId ? { ...current, status: "CANCELED" } : current,
    );
    setNotice({
      tone: "success",
      message: result.message || t("support.canceled"),
    });
  };

  return (
    <main className={styles.page} data-locale={locale}>
      <div className={styles.shell}>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{t("support.eyebrow")}</p>
            <h1>{t("support.title")}</h1>
            <p>{t("support.subtitle")}</p>
          </div>
          <button
            type="button"
            className={styles.createButton}
            onClick={() => {
              setFormOpen(true);
              setNotice(null);
            }}
          >
            <Plus size={18} aria-hidden="true" />
            {t("support.createTicket")}
          </button>
        </section>

        {notice && (
          <p
            className={`${styles.notice} ${notice.tone === "success" ? styles.noticeSuccess : styles.noticeError}`}
            role={notice.tone === "error" ? "alert" : "status"}
          >
            {notice.tone === "success" ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <CircleAlert size={18} aria-hidden="true" />
            )}
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t("common.close")}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </p>
        )}

        {formOpen && (
          <SupportCompose
            onClose={() => setFormOpen(false)}
            onComplete={completeCreate}
          />
        )}

        <section className={styles.ticketSection} aria-labelledby="support-history">
          <header className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>{t("support.myTickets")}</p>
              <h2 id="support-history">{t("support.ticketHistory")}</h2>
            </div>
            <div className={styles.sectionTools}>
              {!loading && !loadError && (
                <span>{t("support.ticketsCount", { count: tickets.length })}</span>
              )}
              <button
                type="button"
                className={styles.refreshButton}
                onClick={() => void loadTickets()}
                disabled={loading}
                aria-label={t("support.refresh")}
                title={t("support.refresh")}
              >
                <RefreshCw
                  size={17}
                  aria-hidden="true"
                  className={loading ? styles.spinning : undefined}
                />
              </button>
            </div>
          </header>

          {loading ? (
            <div className={styles.stateCard} role="status">
              <LoaderCircle size={28} className={styles.spinning} />
              <strong>{t("common.loading")}</strong>
              <span>{t("support.loadingCopy")}</span>
            </div>
          ) : loadError ? (
            <div className={`${styles.stateCard} ${styles.errorState}`} role="alert">
              <CircleAlert size={30} />
              <strong>{t("support.loadFailed")}</strong>
              <span>{loadError}</span>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => void loadTickets()}
              >
                <RefreshCw size={17} aria-hidden="true" />
                {t("common.tryAgain")}
              </button>
            </div>
          ) : tickets.length ? (
            <div className={styles.ticketList}>
              {tickets.map((ticket) => {
                const detailLoading = detailLoadingId === ticket.id;
                return (
                  <button
                    type="button"
                    key={ticket.id}
                    className={styles.ticketCard}
                    onClick={() => void openTicket(ticket)}
                    disabled={detailLoadingId !== null}
                    aria-label={`${ticket.subject}. ${t(`support.statuses.${ticket.status}`)}`}
                  >
                    <span className={styles.ticketIcon} aria-hidden="true">
                      <Ticket size={19} />
                    </span>
                    <span className={styles.ticketCopy}>
                      <span className={styles.ticketMeta}>
                        #{ticket.id}
                        <i aria-hidden="true" />
                        {t(`support.tickets.${ticket.ticket}`)}
                      </span>
                      <strong>{ticket.subject}</strong>
                      <small>{ticket.message}</small>
                    </span>
                    <span className={styles.ticketEnd}>
                      <StatusBadge status={ticket.status} />
                      <time dateTime={ticket.createdAt || undefined}>
                        {ticket.createdAt ? formatDate(ticket.createdAt) : "—"}
                      </time>
                      {detailLoading ? (
                        <LoaderCircle size={18} className={styles.spinning} />
                      ) : (
                        <ChevronRight size={18} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={styles.stateCard}>
              <ClipboardList size={32} aria-hidden="true" />
              <strong>{t("support.noTickets")}</strong>
              <span>{t("support.noTicketsCopy")}</span>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => setFormOpen(true)}
              >
                <Plus size={17} aria-hidden="true" />
                {t("support.createTicket")}
              </button>
            </div>
          )}
        </section>
      </div>

      {activeTicket && (
        <SupportTicketDialog
          ticket={activeTicket}
          onClose={() => setActiveTicket(null)}
          onCancel={completeCancel}
        />
      )}
    </main>
  );
}

function SupportCompose({
  onClose,
  onComplete,
}: {
  onClose: () => void;
  onComplete: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [ticket, setTicket] = useState<SupportTicketType | "">("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ticket || busy) return;
    setBusy(true);
    setError("");
    try {
      await supportApi.create({
        ticket,
        subject: subject.trim(),
        message: message.trim(),
      });
      await onComplete();
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.compose} aria-labelledby="support-compose-title">
      <div className={styles.composeHeading}>
        <div>
          <p className={styles.eyebrow}>{t("support.newTicket")}</p>
          <h2 id="support-compose-title">{t("support.tellUs")}</h2>
          <p>{t("support.composeCopy")}</p>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          onClick={onClose}
          disabled={busy}
          aria-label={t("common.close")}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={submit} className={styles.composeForm}>
        <label className={styles.fieldGroup}>
          <span>{t("support.category")}</span>
          <CustomSelect
            value={ticket}
            onChange={(value) => setTicket(value as SupportTicketType)}
            placeholder={t("support.chooseCategory")}
            ariaLabel={t("support.category")}
            className={styles.customSelect}
            options={ticketTypes.map((value) => ({
              value,
              label: t(`support.tickets.${value}`),
            }))}
          />
        </label>
        <label className={styles.fieldGroup}>
          <span>{t("support.subject")}</span>
          <input
            className={styles.input}
            required
            maxLength={160}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder={t("support.subjectPlaceholder")}
            autoComplete="off"
          />
          <small className={styles.counter}>{subject.length}/160</small>
        </label>
        <label className={`${styles.fieldGroup} ${styles.messageField}`}>
          <span>{t("support.message")}</span>
          <textarea
            required
            minLength={1}
            maxLength={4000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t("support.messagePlaceholder")}
          />
          <small className={styles.counter}>{message.length}/4000</small>
        </label>

        {error && (
          <p className={styles.inlineError} role="alert">
            <CircleAlert size={17} aria-hidden="true" />
            {error}
          </p>
        )}

        <div className={styles.composeActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy}
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
          <button
            className={styles.primaryButton}
            disabled={busy || !ticket || !subject.trim() || !message.trim()}
          >
            {busy ? (
              <LoaderCircle size={17} className={styles.spinning} />
            ) : (
              <Send size={17} aria-hidden="true" />
            )}
            {busy ? t("support.sending") : t("support.send")}
          </button>
        </div>
      </form>
    </section>
  );
}

function SupportTicketDialog({
  ticket,
  onClose,
  onCancel,
}: {
  ticket: SupportTicket;
  onClose: () => void;
  onCancel: (ticketId: number) => Promise<void>;
}) {
  const { t, formatDate } = useI18n();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canCancel = !["CLOSED", "CANCELED", "RESOLVED"].includes(ticket.status);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [busy, onClose]);

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onCancel(ticket.id);
      setConfirming(false);
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.dialogBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-ticket-title"
      >
        <header className={styles.dialogHeader}>
          <div>
            <p className={styles.eyebrow}>
              {t(`support.tickets.${ticket.ticket}`)} · #{ticket.id}
            </p>
            <h2 id="support-ticket-title">{ticket.subject}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className={styles.iconButton}
            disabled={busy}
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.dialogScroll}>
          <div className={styles.detailMeta}>
            <StatusBadge status={ticket.status} />
            <time dateTime={ticket.createdAt || undefined}>
              {ticket.createdAt
                ? formatDate(ticket.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "—"}
            </time>
          </div>

          <section className={styles.detailMessage}>
            <span>{t("support.yourMessage")}</span>
            <p>{ticket.message}</p>
          </section>

          {ticket.adminRespone && (
            <section className={styles.adminAnswer}>
              <span>
                <Headphones size={16} aria-hidden="true" />
                {t("support.teamResponse")}
              </span>
              <p>{ticket.adminRespone}</p>
            </section>
          )}

          {error && (
            <p className={styles.inlineError} role="alert">
              <CircleAlert size={17} aria-hidden="true" />
              {error}
            </p>
          )}
        </div>

        <footer className={styles.dialogFooter}>
          {canCancel && !confirming && (
            <button
              type="button"
              className={styles.cancelButton}
              onClick={() => setConfirming(true)}
            >
              {t("support.cancelTicket")}
            </button>
          )}
          {confirming && (
            <div className={styles.cancelConfirm}>
              <span>{t("support.cancelConfirm")}</span>
              <div>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={busy}
                  onClick={() => void cancel()}
                >
                  {busy ? (
                    <LoaderCircle size={16} className={styles.spinning} />
                  ) : null}
                  {t("support.cancelTicket")}
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy}
            onClick={onClose}
          >
            {t("common.close")}
          </button>
        </footer>
      </section>
    </div>
  );
}
