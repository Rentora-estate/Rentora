"use client";

import Link from "next/link";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  Building2,
  ChevronRight,
  CircleAlert,
  Eye,
  Globe2,
  ImagePlus,
  LoaderCircle,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Settings2,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { agencyApi, api, apiMessage, getMyAgency, invalidateMyAgency, propertiesApi } from "@/lib/api";
import type { Agency, Property } from "@/types/models";
import { useI18n } from "@/context/i18n-context";
import { useAuth } from "@/context/auth-context";

import { PropertyCard } from "./property-card";
import { AgencyLogo, AgencyVerified } from "./agency-brand";
import styles from "./agency-pages.module.css";

type AgencyDraft = {
  name: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  website: string;
};

const emptyDraft: AgencyDraft = {
  name: "",
  description: "",
  phone: "",
  email: "",
  address: "",
  website: "",
};

const fromAgency = (agency: Agency): AgencyDraft => ({
  name: agency.name,
  description: agency.description,
  phone: agency.phone,
  email: agency.email,
  address: agency.address,
  website: agency.website || "",
});

const Verified = AgencyVerified;

const studioCopy = {
  en: { preview: "Public profile preview", previewHint: "Updates as you enter your agency details.", unnamed: "Agency name", noDescription: "Your agency description will appear here.", progress: "Required details", settings: "Agency settings", contacts: "Contact details" },
  ru: { preview: "Предпросмотр публичного профиля", previewHint: "Обновляется при заполнении данных агентства.", unnamed: "Название агентства", noDescription: "Здесь появится описание агентства.", progress: "Обязательные данные", settings: "Настройки агентства", contacts: "Контактные данные" },
  am: { preview: "Հանրային պրոֆիլի նախադիտում", previewHint: "Թարմացվում է գործակալության տվյալները լրացնելիս։", unnamed: "Գործակալության անվանում", noDescription: "Այստեղ կհայտնվի գործակալության նկարագրությունը։", progress: "Պարտադիր տվյալներ", settings: "Գործակալության կարգավորումներ", contacts: "Կոնտակտային տվյալներ" },
};

const creationErrors = {
  en: { existing: "You already have an agency. Open your agency to manage it.", conflict: "An agency with this name or phone already exists. Check the details.", upload: "Logo upload is temporarily unavailable. Please try again." },
  ru: { existing: "У вас уже есть агентство. Откройте его для управления.", conflict: "Агентство с таким названием или телефоном уже существует. Проверьте данные.", upload: "Загрузка логотипа временно недоступна. Попробуйте ещё раз." },
  am: { existing: "Դուք արդեն ունեք գործակալություն։ Բացեք այն՝ կառավարելու համար։", conflict: "Այս անվանումով կամ հեռախոսահամարով գործակալություն արդեն կա։ Ստուգեք տվյալները։", upload: "Լոգոյի վերբեռնումը ժամանակավորապես անհասանելի է։ Փորձեք կրկին։" },
};

function ErrorNotice({ children }: { children: string }) {
  return children ? (
    <p className={styles.error} role="alert">
      {children}
    </p>
  ) : null;
}

function AgencyErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();

  return (
    <section className={styles.errorState} role="alert">
      <span><CircleAlert size={22} /></span>
      <div>
        <h2>{t("agency.loadErrorTitle")}</h2>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          <RefreshCw size={15} />
          {t("common.tryAgain")}
        </button>
      )}
    </section>
  );
}

function AgencyEmptyState() {
  const { t } = useI18n();

  return (
    <section className={styles.emptyState}>
      <span className={styles.emptyStateIcon} aria-hidden="true">
        <Building2 size={30} />
      </span>
      <div>
        <p className={styles.emptyStateEyebrow}>{t("agency.eyebrow")}</p>
        <h1>{t("agency.emptyTitle")}</h1>
        <p className={styles.emptyStateCopy}>{t("agency.emptyCopy")}</p>
      </div>
      <Link href="/agency/create" className="btn-primary">
        <Plus size={17} aria-hidden="true" />
        {t("agency.create")}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

function AgencySignInState() {
  const { t } = useI18n();
  return (
    <section className={styles.emptyState}>
      <span className={styles.emptyStateIcon} aria-hidden="true"><Building2 size={30} /></span>
      <div>
        <p className={styles.emptyStateEyebrow}>{t("agency.eyebrow")}</p>
        <h1>{t("auth.signIn")}</h1>
        <p className={styles.emptyStateCopy}>{t("auth.signInCopy")}</p>
      </div>
      <Link href="/login?next=%2Fmy-agency" className="btn-primary">{t("auth.signIn")}</Link>
    </section>
  );
}

function AgencyForm({
  agency,
  onSaved,
  onCancel,
  showHeading = Boolean(agency),
}: {
  agency?: Agency;
  onSaved?: (agency: Agency) => void;
  onCancel?: () => void;
  showHeading?: boolean;
}) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<AgencyDraft>(
    agency ? fromAgency(agency) : emptyDraft,
  );
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(
    agency?.image?.url || null,
  );
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existingAgency, setExistingAgency] = useState(false);
  const requiredCount = [draft.name, draft.description, draft.phone, draft.email, draft.address]
    .filter((value, index) => value.trim() && (index !== 3 || /^[^\s@]+@[^\s@]+$/.test(value.trim()))).length;
  const copy = studioCopy[locale];

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  const selectLogo = (file?: File | null) => {
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError(t("agency.logoValidation"));
      return;
    }

    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }

    setLogo(file);
    setPreview(URL.createObjectURL(file));
    setError("");
    setExistingAgency(false);
  };

  const removeLogo = () => {
    if (preview?.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
    }
    setLogo(null);
    setPreview(null);
  };

  const update = (key: keyof AgencyDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    setError("");
    setExistingAgency(false);

    if (
      !draft.name.trim() ||
      !draft.description.trim() ||
      !draft.phone.trim() ||
      !draft.email.trim() ||
      !draft.address.trim()
    ) {
      setError(t("agency.required"));
      return;
    }

    setBusy(true);

    try {
      const data = new FormData();

      Object.entries(draft).forEach(([key, value]) => {
        if (value.trim()) data.append(key, value.trim());
      });

      if (logo) {
        data.append("logo", logo);
      }

      if (agency) {
        await agencyApi.change(data);
        invalidateMyAgency();
        const updatedAgency = user ? await getMyAgency(user.id) : null;

        if (!updatedAgency) {
          throw new Error(t("agency.loadErrorTitle"));
        }

        onSaved?.(updatedAgency);
      } else {
        await agencyApi.create(data);
        invalidateMyAgency();
        router.replace("/my-agency?created=1");
      }
    } catch (reason) {
      const code = axios.isAxiosError<{ code?: string }>(reason)
        ? reason.response?.data?.code
        : undefined;
      const messages = creationErrors[locale];
      setExistingAgency(code === "AGENCY_ALREADY_EXISTS");
      setError(
        code === "AGENCY_ALREADY_EXISTS" ? messages.existing :
        code === "AGENCY_DETAILS_CONFLICT" ? messages.conflict :
        code === "AGENCY_LOGO_UPLOAD_FAILED" ? messages.upload : apiMessage(reason)
      );
    } finally {
      setBusy(false);
    }
  };

  const logoAgency = preview
    ? {
      ...(agency || {
        id: 0,
        name: draft.name,
        description: "",
        phone: "",
        email: "",
        address: "",
        verified: false,
      }),
      image: { id: 0, url: preview },
    }
    : undefined;

  return (
    <form className={`${styles.form} ${!agency ? styles.studioForm : ""}`} onSubmit={submit}>
      {showHeading && (
        <div className={styles.formTop}>
          <div>
            <span className={styles.formKicker}>
              <Building2 size={14} />
              {t("agency.eyebrow")}
            </span>
            <h2>{t("agency.editTitle")}</h2>
            <p>{t("agency.editCopy")}</p>
          </div>
          <span className={styles.formStep}>02</span>
        </div>
      )}

      <div className={styles.studioFields}>
      {!agency && <div className={styles.formProgress}>
        <div><strong>{requiredCount === 5 && <Check size={15} />} {copy.progress}</strong><span>{requiredCount} / 5</span></div>
        <progress value={requiredCount} max={5} aria-label={copy.progress} />
      </div>}
      <section
        className={`${styles.uploadCard} ${dragging ? styles.uploadCardDragging : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          selectLogo(event.dataTransfer.files?.[0]);
        }}
      >
        <div className={styles.uploadVisual}>
          <AgencyLogo agency={logoAgency} size="large" />
          <span className={styles.uploadPulse} aria-hidden="true" />
        </div>

        <div className={styles.uploadCopy}>
          <strong>{t("agency.logo")}</strong>
          <p>{t("agency.logoHint")}</p>
          <span>{t("agency.dropLogo")}</span>
        </div>

        <input
          ref={input}
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => selectLogo(event.target.files?.[0])}
        />

        <div className={styles.uploadActions}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => input.current?.click()}
          >
            <UploadCloud size={16} />
            {preview ? t("agency.changeLogo") : t("agency.uploadLogo")}
          </button>

          {preview && (
            <button
              type="button"
              className={styles.textButton}
              onClick={removeLogo}
            >
              <Trash2 size={15} />
              {t("agency.removeLogo")}
            </button>
          )}
        </div>

        {dragging && (
          <span className={styles.dropHint}>{t("agency.dropLogo")}</span>
        )}
      </section>

      <aside className={styles.verificationNote}>
        <span><ShieldCheck size={18} /></span>
        <div>
          <strong>{t("agency.verificationNoteTitle")}</strong>
          <p>{t("agency.verificationNoteCopy")}</p>
        </div>
      </aside>

      <fieldset className={styles.formSection}>
        <legend>{t("agency.profileDetails")}</legend>
        <div className={styles.formGrid}>
        <label>
          <span>{t("agency.name")}</span>
          <input
            className="field"
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
            autoComplete="organization"
            required
          />
        </label>

        <label>
          <span>{t("agency.email")}</span>
          <input
            className="field"
            type="email"
            value={draft.email}
            onChange={(event) => update("email", event.target.value)}
            autoComplete="email"
            required
          />
        </label>

        <label>
          <span>{t("agency.phone")}</span>
          <input
            className="field"
            type="tel"
            inputMode="tel"
            value={draft.phone}
            onChange={(event) => update("phone", event.target.value)}
            autoComplete="tel"
            required
          />
        </label>

        <label>
          <span>{t("agency.website")}</span>
          <input
            className="field"
            type="url"
            value={draft.website}
            onChange={(event) => update("website", event.target.value)}
            placeholder="https://"
            autoComplete="url"
          />
        </label>

        <label className={styles.full}>
          <span>{t("agency.address")}</span>
          <input
            className="field"
            value={draft.address}
            onChange={(event) => update("address", event.target.value)}
            autoComplete="street-address"
            required
          />
        </label>

        <label className={styles.full}>
          <span>{t("agency.description")}</span>
          <textarea
            className="field"
            rows={5}
            value={draft.description}
            onChange={(event) => update("description", event.target.value)}
            required
          />
        </label>
        </div>
      </fieldset>

      <ErrorNotice>{error}</ErrorNotice>
      {existingAgency && <Link href="/my-agency" className="btn-secondary">{t("agency.myAgency")}</Link>}

      <div className={styles.formFooter}>
        {onCancel ? (
          <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
            {t("common.cancel")}
          </button>
        ) : (
          <Link href="/profile" className="btn-secondary">{t("common.cancel")}</Link>
        )}
        <button className="btn-primary" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle size={17} className="animate-spin" />
              {agency ? t("agency.saving") : t("agency.creating")}
            </>
          ) : (
            <>
              <ImagePlus size={17} />
              {agency ? t("agency.save") : t("agency.create")}
            </>
          )}
        </button>
      </div>
      </div>
      {!agency && <aside className={styles.studioPreview}>
        <div className={styles.previewHeading}>
          <span><Eye size={19} /></span>
          <div><h2>{copy.preview}</h2><p>{copy.previewHint}</p></div>
        </div>
        <div className={styles.previewProfile}>
          <div className={styles.previewLogo} key={preview || "empty"}>
            <AgencyLogo agency={logoAgency} size="large" />
          </div>
          <h3>{draft.name.trim() || copy.unnamed}</h3>
          <p>{draft.description.trim() || copy.noDescription}</p>
          <div className={styles.previewContacts}>
            {draft.address.trim() && <span><MapPin size={16} />{draft.address}</span>}
            {draft.phone.trim() && <span><Phone size={16} />{draft.phone}</span>}
            {draft.email.trim() && <span><Mail size={16} />{draft.email}</span>}
            {draft.website.trim() && <span><Globe2 size={16} />{draft.website}</span>}
          </div>
        </div>
      </aside>}
    </form>
  );
}

export function CreateAgencyPage() {
  const { t } = useI18n();

  return (
    <main className={styles.page}>
      <div className={`shell ${styles.narrow} ${styles.studioCreate}`}>
        <header className={styles.intro}>
          <p className="eyebrow">{t("agency.eyebrow")}</p>
          <h1>{t("agency.createTitle")}</h1>
          <p>{t("agency.createCopy")}</p>
        </header>
        <AgencyForm showHeading={false} />
      </div>
    </main>
  );
}

export function MyAgencyPage() {
  const { t, locale } = useI18n();
  const copy = studioCopy[locale];
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [agency, setAgency] = useState<Agency | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadedForUser, setLoadedForUser] = useState<number | null>(null);
  const userId = user?.id;

  useEffect(() => {
    if (authLoading || userId == null) return;
    let active = true;

    getMyAgency(userId)
      .then(async (current) => {
        if (!active) return;

        setLoadedForUser(userId);
        setAgency(current);

        if (!current) {
          setProperties([]);
          return;
        }

        const mine = await propertiesApi.mine();

        if (!active) return;

        setProperties(
          mine.filter((property) => property.agency?.id === current.id),
        );
      })
      .catch((reason) => {
        if (!active) return;
        setError(apiMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, userId, loadVersion]);

  useEffect(() => {
    if (!confirmDelete) return;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !removing) setConfirmDelete(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [confirmDelete, removing]);

  const deleteAgency = async () => {
    if (!agency || removing) return;

    setRemoving(true);
    setError("");

    try {
      await agencyApi.delete(agency.id);
      invalidateMyAgency(user?.id);
      router.replace("/profile?agencyDeleted=1");
    } catch (reason) {
      setError(apiMessage(reason));
      setConfirmDelete(false);
    } finally {
      setRemoving(false);
    }
  };

  if (authLoading || (userId != null && (loading || loadedForUser !== userId))) {
    return (
      <main className={styles.page}>
        <div className={`shell ${styles.narrow}`}>
          <div className={styles.loadingShell}>
            <div className={styles.loadingHero} />
            <div className={styles.loadingStats}>
              <span />
              <span />
              <span />
            </div>
            <div className={styles.loadingContent} />
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className={styles.page}>
        <div className={`shell ${styles.narrow}`}>
          <AgencySignInState />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className={styles.page}>
        <div className={`shell ${styles.narrow}`}>
          <AgencyErrorState
            message={error}
            onRetry={() => {
              setError("");
              setLoading(true);
              setLoadVersion((version) => version + 1);
            }}
          />
        </div>
      </main>
    );
  }

  if (!agency) {
    return (
      <main className={styles.page}>
        <div className={`shell ${styles.narrow}`}>
          <AgencyEmptyState />
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={`shell ${styles.studioDashboard}`}>
        <header className={styles.intro}>
          <p className="eyebrow">{t("agency.eyebrow")}</p>
          <h1>{editing ? t("agency.editTitle") : t("agency.myAgency")}</h1>
          <p>
            {editing ? t("agency.editCopy") : t("agency.dashboardCopy")}
          </p>
        </header>

        {editing ? (
          <AgencyForm
            agency={agency}
            onCancel={() => setEditing(false)}
            onSaved={(updated) => {
              setAgency(updated);
              setEditing(false);
              setSuccess(t("agency.saved"));
            }}
          />
        ) : (
          <>
            <section className={styles.dashboard}>
              <div className={styles.dashboardGlow} aria-hidden="true" />

              <div className={styles.dashboardIdentity}>
                <AgencyLogo agency={agency} size="large" />
                <div className={styles.dashboardCopy}>
                  <div className={styles.dashboardEyebrow}>
                    <span>{t("agency.eyebrow")}</span>
                    <Verified verified={agency.verified} />
                  </div>
                  <div className={styles.titleRow}>
                    <h2>{agency.name}</h2>
                  </div>
                  <p>{agency.description}</p>
                </div>
              </div>

              <div className={styles.dashboardActions}>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setSuccess("");
                    setEditing(true);
                  }}
                >
                  <Pencil size={16} />
                  {t("agency.edit")}
                </button>
                <button
                  className={`${styles.dangerButton} ${styles.mobileDelete}`}
                  disabled={removing}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={16} />
                  {removing ? t("agency.deleting") : t("agency.delete")}
                </button>
              </div>
            </section>

            {!agency.verified && (
              <aside className={styles.verificationStatus}>
                <span><ShieldCheck size={19} /></span>
                <div>
                  <strong>{t("agency.verificationUnconfirmed")}</strong>
                  <p>{t("agency.verificationUnconfirmedCopy")}</p>
                </div>
              </aside>
            )}

            <section className={styles.statGrid} aria-label={t("agency.properties")}>
              <div className={styles.statCard}>
                <span className={styles.statIcon}>
                  <Building2 size={17} />
                </span>
                <strong key={properties.length}>{properties.length}</strong>
                <span className={styles.statLabel}>{t("agency.properties")}</span>
              </div>

              <div className={styles.statCard}>
                <span className={styles.statIcon}>
                  <Eye size={17} />
                </span>
                <strong key={properties.reduce((sum, property) => sum + (property.views || 0), 0)}>
                  {properties.reduce(
                    (sum, property) => sum + (property.views || 0),
                    0,
                  )}
                </strong>
                <span className={styles.statLabel}>{t("agency.views")}</span>
              </div>


            </section>

            <div className={styles.workspace}>
            <aside className={styles.workspaceAside}>
            <h2 className={styles.workspaceContactTitle}>{copy.contacts}</h2>
            <section className={styles.contactCard} aria-label={copy.contacts}>
              <div className={styles.contactItem}>
                <span className={styles.contactIcon}>
                  <Phone size={16} />
                </span>
                <div>
                  <small>{t("agency.phone")}</small>
                  <span>{agency.phone}</span>
                </div>
              </div>

              <div className={styles.contactItem}>
                <span className={styles.contactIcon}>
                  <Mail size={16} />
                </span>
                <div>
                  <small>{t("agency.email")}</small>
                  <span>{agency.email}</span>
                </div>
              </div>

              <div className={styles.contactItem}>
                <span className={styles.contactIcon}>
                  <MapPin size={16} />
                </span>
                <div>
                  <small>{t("agency.address")}</small>
                  <span>{agency.address}</span>
                </div>
              </div>

              {agency.website && (
                <a
                  href={agency.website}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.contactItem}
                >
                  <span className={styles.contactIcon}>
                    <Globe2 size={16} />
                  </span>
                  <div>
                    <small>{t("agency.website")}</small>
                    <span>{agency.website}</span>
                  </div>
                </a>
              )}
            </section>

            <details className={styles.dangerZone}>
              <summary><Settings2 size={17} />{copy.settings}</summary>
              <button type="button" className={styles.dangerButton} disabled={removing} onClick={() => setConfirmDelete(true)}>
                <Trash2 size={16} />{removing ? t("agency.deleting") : t("agency.delete")}
              </button>
            </details>
            </aside>
            <div className={styles.workspaceMain}>

            <ErrorNotice>{error}</ErrorNotice>
            {success && <p className={styles.success}>{success}</p>}

            <section className={styles.propertiesHead}>
              <div>
                <p className="eyebrow">{t("agency.properties")}</p>
                <h2>{t("agency.yourProperties")}</h2>
              </div>

              <Link href="/my-properties" className="btn-secondary">
                {t("agency.manageProperties")}
                <ChevronRight size={16} />
              </Link>
            </section>

            {properties.length ? (
              <div className={styles.propertyGrid}>
                {properties.map((property) => (
                  <PropertyCard property={property} key={property.id} />
                ))}
              </div>
            ) : (
              <div className={styles.empty}>
                <span className={styles.emptyIcon}>
                  <Building2 size={24} />
                </span>
                <div>
                  <h2>{t("agency.noProperties")}</h2>
                  <p>{t("agency.discoverCopy")}</p>
                </div>
                <Link href="/properties/create" className="btn-primary">
                  <Plus size={16} />
                  {t("navigation.addListing")}
                </Link>
              </div>
            )}
            </div>
            </div>
          </>
        )}
      </div>

      {confirmDelete && (
        <div
          className={styles.confirmBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !removing) {
              setConfirmDelete(false);
            }
          }}
        >
          <section
            className={styles.confirmDialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-agency-title"
            aria-describedby="delete-agency-copy"
          >
            <button
              type="button"
              className={styles.confirmClose}
              aria-label={t("common.close")}
              disabled={removing}
              onClick={() => setConfirmDelete(false)}
            >
              <X size={18} />
            </button>
            <span className={styles.confirmIcon}><Trash2 size={22} /></span>
            <h2 id="delete-agency-title">{t("agency.confirmDeleteTitle")}</h2>
            <p id="delete-agency-copy">{t("agency.confirmDeleteCopy")}</p>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className="btn-secondary"
                disabled={removing}
                onClick={() => setConfirmDelete(false)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className={styles.confirmDelete}
                disabled={removing}
                onClick={() => void deleteAgency()}
              >
                {removing ? <LoaderCircle size={17} className="animate-spin" /> : <Trash2 size={17} />}
                {removing ? t("agency.deleting") : t("agency.confirmDeleteAction")}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function AgencyPublicStudio({ agency, total }: {
  agency: Agency;
  total: number;
}) {
  const { t, formatNumber } = useI18n();
  return (
    <div className={styles.publicStudio}>
      <section className={styles.publicStudioHero}>
        <div className={styles.publicStudioIdentity}>
          <AgencyLogo agency={agency} size="large" />
          <div>
            <p>{t("agency.eyebrow")}</p>
            <h1>{agency.name}</h1>
            <span className={styles.publicStudioStatus}>
              {agency.verified ? <ShieldCheck size={16} /> : <CircleAlert size={16} />}
              {agency.verified ? t("agency.verified") : t("agency.verificationUnconfirmed")}
            </span>
          </div>
        </div>
        <div className={styles.publicStudioCount}>
          <strong>{formatNumber(total)}</strong>
          <span>{t("agency.properties")}</span>
        </div>
      </section>
      <nav className={styles.publicStudioNav} aria-label={t("agency.profileDetails")}>
        <a href="#agency-properties">{t("agency.properties")}</a>
        <a href="#agency-about">{t("agency.aboutAgency")}</a>
        <a href="#agency-contacts">{t("agency.contacts")}</a>
      </nav>
    </div>
  );
}

function AgencyPublicSidebar({ agency }: { agency: Agency }) {
  const { t } = useI18n();
  return (
        <aside className={styles.publicStudioSidebar}>
          <section id="agency-about" className={styles.publicStudioPanel}>
            <h2>{t("agency.aboutAgency")}</h2>
            <p>{agency.description}</p>
          </section>
          <section id="agency-contacts" className={styles.publicStudioPanel}>
            <h2>{t("agency.contacts")}</h2>
            <div className={styles.publicStudioContacts}>
              {agency.address && <div><MapPin size={16} /><span>{agency.address}</span></div>}
              {agency.phone && <a href={`tel:${agency.phone}`}><Phone size={16} /><span>{agency.phone}</span></a>}
              {agency.email && <a href={`mailto:${agency.email}`}><Mail size={16} /><span>{agency.email}</span></a>}
              {agency.website && <a href={agency.website} target="_blank" rel="noreferrer"><Globe2 size={16} /><span>{agency.website}</span><ArrowUpRight size={14} /></a>}
            </div>
          </section>
        </aside>
  );
}

export function AgencyPublicPage({ id }: { id: string }) {
  const { t, formatNumber } = useI18n();
  const [agency, setAgency] = useState<Agency | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([
      agencyApi.one(id),
      api.get<Property[] | { items?: Property[]; total?: number }>(`/agency/${id}/properties`),
    ])
      .then(([current, response]) => {
        if (!active) return;
        const data = response.data;
        const agencyProperties = Array.isArray(data) ? data : (data.items ?? []);
        setAgency(current);
        setProperties(agencyProperties);
        setTotal(!Array.isArray(data) && typeof data.total === "number" ? data.total : agencyProperties.length);
      })
      .catch((reason) => {
        if (active) setError(apiMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, loadVersion]);

  if (loading) {
    return (
      <main className={styles.page}>
        <div className="shell">
          <div className={styles.loadingShell}>
            <div className={styles.loadingPublicHero} />
            <div className={styles.loadingContent} />
          </div>
        </div>
      </main>
    );
  }

  if (error || !agency) {
    return (
      <main className={styles.page}>
        <div className="shell">
          <AgencyErrorState
            message={error || t("property.notFound")}
            onRetry={() => {
              setError("");
              setLoading(true);
              setLoadVersion((version) => version + 1);
            }}
          />
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className="shell">
        <AgencyPublicStudio agency={agency} total={total} />
        <div className={styles.publicLegacy}>
        <section className={styles.publicHero}>
          <div className={styles.publicHeroGlow} aria-hidden="true" />
          <AgencyLogo agency={agency} size="large" />

          <div className={styles.publicHeroCopy}>
            <div className={styles.dashboardEyebrow}>
              <span>{t("agency.eyebrow")}</span>
              <Verified verified={agency.verified} />
            </div>
            <h1>{agency.name}</h1>
            <p>{agency.description}</p>

            <div className={styles.publicMeta}>
              <span>
                <MapPin size={15} />
                {agency.address}
              </span>
              {agency.website && (
                <a
                  href={agency.website}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Globe2 size={15} />
                  {t("agency.website")}
                  <ArrowUpRight size={13} />
                </a>
              )}
            </div>
          </div>

          <div className={styles.publicStats}>
            <strong>{properties.length}</strong>
            <span>{t("agency.properties")}</span>
          </div>
        </section>

        <nav className={styles.publicActions} aria-label={t("agency.contactAgency")}>
          <a className={styles.publicPrimaryAction} href={`tel:${agency.phone}`}>
            <Phone size={17} />
            {t("agency.call")}
          </a>
          <a className={styles.publicSecondaryAction} href={`mailto:${agency.email}`}>
            <Mail size={17} />
            {t("agency.emailAgency")}
          </a>
          {agency.website && (
            <a
              className={styles.publicSecondaryAction}
              href={agency.website}
              target="_blank"
              rel="noreferrer"
            >
              <Globe2 size={17} />
              {t("agency.website")}
            </a>
          )}
        </nav>
        </div>
        <div className={styles.publicStudioLayout}>
        <section id="agency-properties" className={styles.publicStudioProperties}>
        <section className={styles.propertiesHead}>
          <div>
            <p className="eyebrow">{t("agency.eyebrow")}</p>
            <h2>{t("agency.properties")}</h2>
          </div>

        </section>
        <h2 className={styles.publicStudioListTitle}>{t("agency.properties")} <span>{formatNumber(total)}</span></h2>

        {properties.length ? (
          <div className={`${styles.propertyGrid} ${styles.publicStudioGrid}`}>
            {properties.map((property) => (
              <PropertyCard property={property} key={property.id} />
            ))}
          </div>
        ) : (
          <div className={`${styles.empty} ${styles.publicStudioEmpty}`}>
            <span className={styles.emptyIcon}>
              <Building2 size={24} />
            </span>
            <div>
              <h2>{t("agency.noPublicProperties")}</h2>
              <p>{t("agency.discoverCopy")}</p>
            </div>
          </div>
        )}
        </section>
        <AgencyPublicSidebar agency={agency} />
        </div>
      </div>
    </main>
  );
}

export function AgenciesPage() {
  const { t } = useI18n();
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);

  useEffect(() => {
    let active = true;

    agencyApi
      .all()
      .then((items) => {
        if (active) setAgencies(items);
      })
      .catch((reason) => {
        if (active) setError(apiMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadVersion]);

  return (
    <main className={styles.page}>
      <div className="shell">
        <header className={styles.intro}>
          <p className="eyebrow">{t("agency.eyebrow")}</p>
          <h1>{t("agency.discoverTitle")}</h1>
          <p>{t("agency.discoverCopy")}</p>
        </header>

        {loading ? (
          <div className={styles.agencyGrid} aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className={styles.agencySkeleton} aria-hidden="true">
                <div className={styles.agencySkeletonTop}>
                  <span className={styles.agencySkeletonLogo} />
                  <span className={styles.agencySkeletonIcon} />
                </div>
                <div className={styles.agencySkeletonBody}>
                  <span className={styles.agencySkeletonTitle} />
                  <span className={styles.agencySkeletonLine} />
                  <span className={styles.agencySkeletonLineShort} />
                </div>
                <span className={styles.agencySkeletonFooter} />
              </div>
            ))}
          </div>
        ) : error ? (
          <AgencyErrorState
            message={error}
            onRetry={() => {
              setError("");
              setLoading(true);
              setLoadVersion((version) => version + 1);
            }}
          />
        ) : agencies.length ? (
          <div className={styles.agencyGrid}>
            {agencies.map((agency) => (
              <Link
                className={styles.agencyCard}
                href={`/agency/${agency.id}`}
                key={agency.id}
              >
                <div className={styles.agencyCardTop}>
                  <AgencyLogo agency={agency} />
                  <ArrowUpRight size={17} aria-hidden="true" />
                </div>

                <div className={styles.agencyCardBody}>
                  <div className={styles.titleRow}>
                    <h2>{agency.name}</h2>
                    <Verified verified={agency.verified} />
                  </div>
                  <p>{agency.description}</p>
                  <span className={styles.agencyAddress}>
                    <MapPin size={14} />
                    {agency.address}
                  </span>
                </div>

                <span className={styles.agencyCardFooter}>
                  <span>{t("agency.view")}</span>
                  <ChevronRight size={16} />
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <Building2 size={24} />
            </span>
            <div>
              <h2>{t("agency.noAgencies")}</h2>
              <p>{t("agency.discoverCopy")}</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
