"use client";

import { ArrowLeft, Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { useI18n } from "@/context/i18n-context";
import { apiMessage, propertiesApi } from "@/lib/api";
import type {
  ArmeniaCity,
  BuildingType,
  Currency,
  Property,
  PropertyCategory,
  PropertyCondition,
  PropertyFeature,
  PropertyListing,
} from "@/types/models";
import { CustomSelect } from "./custom-select";
import { ErrorBlock } from "./home-view";
import { LocationPicker } from "./location-picker";
import {
  currencyOptions,
  getBuildingOptions,
  getCategoryOptions,
  getCityOptions,
  getConditionOptions,
  getFeatureGroups,
  getListingOptions,
} from "./property-form-options";
import styles from "./property-editor.module.css";

type Draft = {
  title: string;
  description: string;
  category: PropertyCategory;
  listing: PropertyListing | "";
  price: string;
  currency: Currency;
  rooms: string;
  area: string;
  bedrooms: string;
  bathrooms: string;
  floor: string;
  totalFloors: string;
  constructionYear: string;
  ceilingHeight: string;
  condition: PropertyCondition | "";
  buildingType: BuildingType | "";
  city: ArmeniaCity;
  address: string;
  latitude: string;
  longitude: string;
  features: PropertyFeature[];
};

const stringValue = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

function makeDraft(property: Property): Draft {
  return {
    title: property.title,
    description: property.description,
    category: property.category,
    listing: property.listing ?? "",
    price: stringValue(property.price),
    currency: property.currency,
    rooms: stringValue(property.rooms),
    area: stringValue(property.area),
    bedrooms: stringValue(property.bedrooms),
    bathrooms: stringValue(property.bathrooms),
    floor: stringValue(property.floor),
    totalFloors: stringValue(property.totalFloors),
    constructionYear: stringValue(property.constructionYear),
    ceilingHeight: stringValue(property.ceilingHeight),
    condition: property.condition ?? "",
    buildingType: property.buildingType ?? "",
    city: property.city,
    address: property.address ?? "",
    latitude: stringValue(property.latitude),
    longitude: stringValue(property.longitude),
    features: property.features ?? [],
  };
}

function EditorField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`create-field ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function EditPropertyForm({ id }: { id: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [property, setProperty] = useState<Property | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    propertiesApi
      .one(id)
      .then((result) => {
        if (!active) return;
        setProperty(result);
        setDraft(makeDraft(result));
      })
      .catch((reason) => {
        if (active) setLoadError(apiMessage(reason));
      });
    return () => {
      active = false;
    };
  }, [id]);

  const options = useMemo(
    () => ({
      categories: getCategoryOptions(),
      cities: getCityOptions(),
      listings: getListingOptions(),
      conditions: getConditionOptions(),
      buildings: getBuildingOptions(),
      features: getFeatureGroups((key) => t(`property.${key}`)),
    }),
    [t],
  );

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setError("");
  };

  const toggleFeature = (feature: PropertyFeature) => {
    if (!draft) return;
    update(
      "features",
      draft.features.includes(feature)
        ? draft.features.filter((item) => item !== feature)
        : [...draft.features, feature],
    );
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft || !property || saving) return;

    const latitude = Number(draft.latitude);
    const longitude = Number(draft.longitude);
    if (
      !draft.title.trim() ||
      draft.description.trim().length < 30 ||
      !draft.listing ||
      !draft.address.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Number(draft.price) < 1 ||
      Number(draft.area) < 5
    ) {
      setError(t("common.required"));
      return;
    }

    setSaving(true);
    setError("");
    try {
      await propertiesApi.update(property.id, {
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        listing: draft.listing,
        price: Number(draft.price),
        currency: draft.currency,
        rooms: Number(draft.rooms || 0),
        area: Number(draft.area),
        bedrooms: draft.bedrooms ? Number(draft.bedrooms) : null,
        bathrooms: draft.bathrooms ? Number(draft.bathrooms) : null,
        floor: draft.floor ? Number(draft.floor) : null,
        totalFloors: draft.totalFloors ? Number(draft.totalFloors) : null,
        constructionYear: draft.constructionYear ? Number(draft.constructionYear) : null,
        ceilingHeight: draft.ceilingHeight ? Number(draft.ceilingHeight) : null,
        condition: draft.condition || null,
        buildingType: draft.buildingType || null,
        city: draft.city,
        address: draft.address,
        latitude,
        longitude,
        features: draft.features,
      });
      router.push(`/properties/${property.id}`);
    } catch (reason) {
      setError(apiMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="shell page-space">
        <ErrorBlock message={loadError} retry={() => window.location.reload()} />
      </div>
    );
  }

  if (!draft || !property) {
    return <div className="shell page-space"><div className="skeleton h-80" /></div>;
  }

  return (
    <div className={`shell page-space ${styles.editShell}`}>
      <Link href={`/properties/${property.id}`} className="back-link">
        <ArrowLeft size={16} />
        {t("common.back")}
      </Link>

      <header className={styles.pageHeader}>
        <p className="eyebrow">{t("create.editTitle")}</p>
        <h1 className={styles.pageTitle}>{t("create.editTitle")}</h1>
        <p className={styles.pageCopy}>{t("create.editCopy")}</p>
      </header>

      <form onSubmit={save} className={styles.editForm}>
        <section className={styles.editSection}>
          <div className={styles.editSectionHeader}>
            <div><h2>{t("create.basic")}</h2><p>{t("create.basicCopy")}</p></div>
          </div>
          <div className={styles.editGrid}>
            <EditorField label={t("create.listingTitle")}>
              <input className="field" required value={draft.title} onChange={(event) => update("title", event.target.value)} />
            </EditorField>
            <EditorField label={t("create.homeType")}>
              <CustomSelect value={draft.category} onChange={(value) => update("category", value as PropertyCategory)} options={options.categories} placeholder={t("create.chooseType")} allowEmpty={false} />
            </EditorField>
            <EditorField label={t("create.listingPurpose")}>
              <CustomSelect value={draft.listing} onChange={(value) => update("listing", value as PropertyListing)} options={options.listings} placeholder={t("create.choosePurpose")} />
            </EditorField>
            <EditorField label={t("create.description")} className={styles.fullWidth}>
              <textarea className="field" required minLength={30} value={draft.description} onChange={(event) => update("description", event.target.value)} />
            </EditorField>
          </div>
        </section>

        <section className={styles.editSection}>
          <div className={styles.editSectionHeader}>
            <div><h2>{t("create.location")}</h2><p>{t("create.locationCopy")}</p></div>
          </div>
          <div className="mb-4 max-w-md">
            <EditorField label={t("property.city")}>
              <CustomSelect value={draft.city} onChange={(value) => update("city", value as ArmeniaCity)} options={options.cities} placeholder={t("create.chooseCity")} allowEmpty={false} />
            </EditorField>
          </div>
          <LocationPicker
            city={draft.city}
            address={draft.address}
            latitude={draft.latitude}
            longitude={draft.longitude}
            onChange={(location) => setDraft((current) => current ? {
              ...current,
              address: location.address,
              latitude: location.latitude,
              longitude: location.longitude,
              city: (location.city || current.city) as ArmeniaCity,
            } : current)}
          />
        </section>

        <section className={styles.editSection}>
          <div className={styles.editSectionHeader}>
            <div><h2>{t("create.price")}</h2><p>{t("create.priceCopy")}</p></div>
          </div>
          <div className={styles.editGrid}>
            <EditorField label={t("create.price")}>
              <input className="field" type="number" inputMode="decimal" min="1" step="any" required value={draft.price} onChange={(event) => update("price", event.target.value)} />
            </EditorField>
            <EditorField label={t("create.currency")}>
              <CustomSelect value={draft.currency} onChange={(value) => update("currency", value as Currency)} options={currencyOptions} placeholder={t("create.currency")} allowEmpty={false} />
            </EditorField>
          </div>
        </section>

        <section className={styles.editSection}>
          <div className={styles.editSectionHeader}>
            <div><h2>{t("create.detailsSection")}</h2><p>{t("create.buildingCopy")}</p></div>
          </div>
          <div className={`${styles.editGrid} ${styles.editGridThree}`}>
            {([
              ["rooms", t("property.rooms"), "1", "1"],
              ["area", `${t("property.area")} (m²)`, "5", "any"],
              ["bedrooms", t("property.bedrooms"), "0", "1"],
              ["bathrooms", t("property.bathrooms"), "0", "1"],
              ["floor", t("property.floor"), "0", "1"],
              ["totalFloors", t("create.floorCount"), "1", "1"],
              ["constructionYear", t("property.constructionYear"), "1800", "1"],
              ["ceilingHeight", t("property.ceilingHeight"), "1.5", "0.1"],
            ] as const).map(([key, label, min, step]) => (
              <EditorField key={key} label={label}>
                <input className="field" type="number" inputMode={step === "1" ? "numeric" : "decimal"} min={min} step={step} value={draft[key]} onChange={(event) => update(key, event.target.value)} />
              </EditorField>
            ))}
            <EditorField label={t("create.condition")}>
              <CustomSelect value={draft.condition} onChange={(value) => update("condition", value as PropertyCondition)} options={options.conditions} placeholder={t("create.condition")} />
            </EditorField>
            <EditorField label={t("property.buildingType")}>
              <CustomSelect value={draft.buildingType} onChange={(value) => update("buildingType", value as BuildingType)} options={options.buildings} placeholder={t("create.chooseBuilding")} />
            </EditorField>
          </div>

          <div className="mt-6 border-t border-[#eadfd3] pt-5">
            <h3 className="text-sm font-extrabold text-[#493629]">{t("create.features")}</h3>
            <p className="mt-1 text-sm leading-6 text-stone-500">{t("create.featuresCopy")}</p>
            <div className="features-groups mt-4">
              {options.features.map((group) => {
                const Icon = group.icon;
                return (
                  <section className="feature-group" key={group.id}>
                    <h3><Icon size={17} />{group.label}</h3>
                    <div className="feature-options">
                      {group.options.map((option) => {
                        const selected = draft.features.includes(option.value);
                        return (
                          <button type="button" key={option.value} onClick={() => toggleFeature(option.value)} className={`feature-option ${selected ? "is-selected" : ""}`} aria-pressed={selected}>
                            <Check size={15} /><span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </section>

        {property.images && property.images.length > 0 && (
          <section className={styles.editSection}>
            <div className={styles.editSectionHeader}>
              <div><h2>{t("create.existingPhotos")}</h2><p>{t("create.existingPhotosCopy")}</p></div>
            </div>
            <div className={styles.existingPhotos}>
              {property.images.map((image) => (
                <figure key={image.id} className={styles.existingPhoto}>
                  <img src={image.url} alt="" />
                </figure>
              ))}
            </div>
          </section>
        )}

        {error && <p className="notice notice-error" role="alert">{error}</p>}

        <div className={styles.editActions}>
          <Link href={`/properties/${property.id}`} className="btn-secondary">{t("common.back")}</Link>
          <button type="submit" disabled={saving} className="btn-primary inline-flex items-center gap-2">
            {saving && <LoaderCircle className="animate-spin" size={17} />}
            {saving ? t("create.savingChanges") : t("create.saveChanges")}
          </button>
        </div>
      </form>
    </div>
  );
}
