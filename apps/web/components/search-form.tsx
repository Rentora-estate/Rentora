"use client";

import {
  Search,
  SlidersHorizontal,
  X,
  RotateCcw,
} from "lucide-react";

import { createPortal } from "react-dom";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";

import type { Currency, PropertyListing } from "@/types/models";

import {
  currencyOptions,
  getFeatureGroups,
  getListingOptions,
} from "./property-form-options";

import { CustomSelect } from "./custom-select";
import { PropertyFeatureMultiSelect } from "./property-feature-multiselect";

import {
  categoryLabels,
  cityOf,
  getFeatureLabel,
} from "./property-presentation";

import {
  applySearchState,
  blankSearchState,
  searchStateFromParams,
  type SearchFormState,
} from "@/lib/property-search";

import { useI18n } from "@/context/i18n-context";

import styles from "./property-search.module.css";

const cities = [
  "YEREVAN",
  "GYUMRI",
  "VANADZOR",
  "DILIJAN",
  "TSAGHKADZOR",
  "SEVAN",
  "IJEVAN",
  "JERMUK",
];

type SearchFormProps = {
  compact?: boolean;

  submitPath?: string;

  state?: SearchFormState;

  onChange?: <
    Key extends keyof SearchFormState,
  >(
    key: Key,
    value: SearchFormState[Key],
  ) => void;

  onSubmit?: (
    state: SearchFormState,
  ) => void;
};

export function SearchForm({
  compact = false,
  submitPath = "/search",
  state,
  onChange,
  onSubmit,
}: SearchFormProps) {
  const router = useRouter();

  const searchParams =
    useSearchParams();

  const { t } = useI18n();

  const query =
    searchParams.toString();

  const urlState = useMemo(
    () =>
      searchStateFromParams(
        new URLSearchParams(query),
      ),
    [query],
  );

  const [
    localForm,
    setLocalForm,
  ] =
    useState<SearchFormState>(
      urlState,
    );

  const [
    advancedOpen,
    setAdvancedOpen,
  ] = useState(false);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [rangeError, setRangeError] = useState(false);
  const mobileFilterTitleId = useId();
  const mobileFilterDialogId = useId();

  const form =
    state ?? localForm;

  useEffect(() => {
    if (state) {
      return;
    }

    const timer =
      window.setTimeout(() => {
        setLocalForm(urlState);
      }, 0);

    return () =>
      window.clearTimeout(timer);
  }, [state, urlState]);

  const set = <
    Key extends keyof SearchFormState,
  >(
    key: Key,
    value: SearchFormState[Key],
  ) => {
    if (key === "minArea" || key === "maxArea") setRangeError(false);
    if (onChange) {
      onChange(key, value);
      return;
    }

    setLocalForm(
      (current) => ({
        ...current,
        [key]: value,
      }),
    );
  };

  const submitForm = () => {
    if (form.minArea && form.maxArea && Number(form.minArea) > Number(form.maxArea)) {
      setRangeError(true);
      return;
    }
    setRangeError(false);
    setMobileFiltersOpen(false);

    if (onSubmit) {
      onSubmit(form);
      return;
    }

    const params = applySearchState(
      new URLSearchParams(),
      form,
    );

    router.push(
      `${submitPath}${params.size ? `?${params.toString()}` : ""}`,
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    submitForm();
  };

  const resetFilters = () => {
    if (onChange) {
      (Object.keys(blankSearchState) as (keyof SearchFormState)[]).forEach(
        (key) => onChange(key, blankSearchState[key]),
      );
      return;
    }

    setLocalForm(blankSearchState);
  };

  const activeFiltersCount = Object.values(form).filter((value) =>
    Array.isArray(value) ? value.length > 0 : Boolean(value),
  ).length;

  useEffect(() => {
    if (!mobileFiltersOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileFiltersOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileFiltersOpen]);

  const featureOptions =
    getFeatureGroups(
      (id) =>
        t(`property.${id}`),
    ).flatMap(
      (group) =>
        group.options.map(
          (option) => ({
            value:
              option.value,

            label:
              getFeatureLabel(
                option.value,
              ),
          }),
        ),
    );

  /*
   * ======================================================
   * SEARCH НА HOME
   * ======================================================
   */

  if (!compact) {
    return (
      <form
        onSubmit={submit}
        className="hero-search rounded-3xl border border-white/15 bg-white/5 p-4 shadow-2xl shadow-black/20 backdrop-blur-md"
      >
        <CustomSelect
          value={form.city}
          onChange={(value) =>
            set("city", value)
          }
          placeholder={t(
            "search.anyCity",
          )}
          ariaLabel={t(
            "property.city",
          )}
          options={cities.map(
            (city) => ({
              value: city,
              label: cityOf(city),
            }),
          )}
        />

        <CustomSelect
          value={
            form.category
          }
          onChange={(value) =>
            set(
              "category",
              value,
            )
          }
          placeholder={t(
            "search.anyHomeType",
          )}
          ariaLabel={t(
            "search.anyHomeType",
          )}
          options={Object.entries(
            categoryLabels,
          ).map(
            ([value, label]) => ({
              value,
              label,
            }),
          )}
        />

        <CustomSelect
          value={form.listing}
          onChange={(value) =>
            set(
              "listing",
              value as
                | PropertyListing
                | "",
            )
          }
          placeholder={t(
            "search.saleOrRent",
          )}
          ariaLabel={t(
            "search.saleOrRent",
          )}
          options={
            getListingOptions()
          }
        />

        <CustomSelect
          value={form.rooms}
          onChange={(value) =>
            set("rooms", value)
          }
          placeholder={t(
            "search.anyRooms",
          )}
          ariaLabel={t(
            "property.rooms",
          )}
          options={[
            1,
            2,
            3,
            4,
            5,
          ].map((rooms) => ({
            value:
              String(rooms),

            label:
              `${rooms} ${t(
                "common.rooms",
              )}`,
          }))}
        />

        <button
          type="submit"
          className="btn-primary gap-2"
        >
          <Search size={18} />

          {t(
            "search.searchHomes",
          )}
        </button>
      </form>
    );
  }

  /*
   * ======================================================
   * PROPERTIES SEARCH
   * ======================================================
   */

  const mobileFilterDialog =
    mobileFiltersOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className={styles.mobileBackdrop}
            onClick={() => setMobileFiltersOpen(false)}
          >
            <section
              id={mobileFilterDialogId}
              className={styles.mobileSheet}
              role="dialog"
              aria-modal="true"
              aria-labelledby={mobileFilterTitleId}
              onClick={(event) => event.stopPropagation()}
            >
              <div
                className={styles.mobileSheetHandle}
                aria-hidden="true"
              />

              <header className={styles.mobileSheetHeader}>
                <div>
                  <p className={styles.mobileSheetEyebrow}>
                    RENTORA
                  </p>

                  <h2 id={mobileFilterTitleId}>
                    {t("search.advancedFilters")}
                  </h2>
                </div>

                <button
                  type="button"
                  className={styles.mobileSheetClose}
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label={t("common.close")}
                >
                  <X size={20} />
                </button>
              </header>

              <div className={styles.mobileSheetContent}>
                <section className={styles.mobileFilterSection}>
                  <h3>
                    {t("search.anyHomeType")}
                  </h3>

                  <div className={styles.mobileFilterGrid}>
                    <SearchSelect>
                      <CustomSelect
                        value={form.category}
                        onChange={(value) => set("category", value)}
                        placeholder={t("search.anyHomeType")}
                        ariaLabel={t("search.anyHomeType")}
                        options={Object.entries(categoryLabels).map(
                          ([value, label]) => ({ value, label }),
                        )}
                      />
                    </SearchSelect>

                    <SearchSelect>
                      <CustomSelect
                        value={form.listing}
                        onChange={(value) =>
                          set("listing", value as PropertyListing | "")
                        }
                        placeholder={t("search.saleOrRent")}
                        ariaLabel={t("search.saleOrRent")}
                        options={getListingOptions()}
                      />
                    </SearchSelect>
                  </div>
                </section>

                <section className={styles.mobileFilterSection}>
                  <h3>
                    {t("property.rooms")}
                  </h3>

                  <div className={styles.mobileFilterGrid}>
                    <SearchSelect>
                      <CustomSelect
                        value={form.rooms}
                        onChange={(value) => set("rooms", value)}
                        placeholder={t("search.anyRooms")}
                        ariaLabel={t("property.rooms")}
                        options={[1, 2, 3, 4, 5].map((rooms) => ({
                          value: String(rooms),
                          label: `${rooms} ${t("common.rooms")}`,
                        }))}
                      />
                    </SearchSelect>

                    <SearchSelect>
                      <CustomSelect
                        value={form.currency}
                        onChange={(value) =>
                          set("currency", value as Currency | "")
                        }
                        placeholder={t("search.anyCurrency")}
                        ariaLabel={t("search.anyCurrency")}
                        options={currencyOptions}
                      />
                    </SearchSelect>
                  </div>
                </section>

                <section className={styles.mobileFilterSection}>
                  <h3>
                    {t("common.price")}
                  </h3>

                  <div className={styles.mobileFilterGrid}>
                    <SearchNumber
                      value={form.minPrice}
                      placeholder={t("search.priceFrom")}
                      onChange={(value) => set("minPrice", value)}
                    />

                    <SearchNumber
                      value={form.maxPrice}
                      placeholder={t("search.priceTo")}
                      onChange={(value) => set("maxPrice", value)}
                    />
                  </div>
                </section>

                <section className={styles.mobileFilterSection}>
                  <h3>
                    {t("search.advancedFilters")}
                  </h3>

                  <div className={styles.mobileFilterGrid}>
                    <AdvancedNumber
                      value={form.bedrooms}
                      placeholder={t("property.bedrooms")}
                      onChange={(value) => set("bedrooms", value)}
                    />

                    <AdvancedNumber
                      value={form.floor}
                      placeholder={t("property.floor")}
                      onChange={(value) => set("floor", value)}
                    />

                    <AdvancedNumber
                      value={form.constructionYear}
                      placeholder={t("search.constructionYear")}
                      onChange={(value) => set("constructionYear", value)}
                    />

                    <AdvancedNumber
                      value={form.minArea}
                      placeholder={t("search.areaFrom")}
                      onChange={(value) => set("minArea", value)}
                    />
                    <AdvancedNumber value={form.maxArea} placeholder={t("search.areaTo")} onChange={(value) => set("maxArea", value)} />
                  </div>
                </section>

                <section className={styles.mobileFilterSection}>
                  <h3>
                    {t("search.anyFeature")}
                  </h3>

                  <SearchSelect advanced>
                    <PropertyFeatureMultiSelect
                      value={form.features}
                      onChange={(value) => set("features", value)}
                      placeholder={t("search.anyFeature")}
                      ariaLabel={t("search.anyFeature")}
                      options={featureOptions}
                    />
                  </SearchSelect>
                </section>
              </div>

              {rangeError && <p className={styles.rangeError} role="alert">{t("search.areaRangeError")}</p>}
              <footer className={styles.mobileSheetFooter}>
                <button
                  type="button"
                  className={styles.mobileResetButton}
                  onClick={resetFilters}
                >
                  <RotateCcw size={16} />
                  {t("search.clearFilters")}
                </button>

                <button
                  type="button"
                  className={styles.mobileApplyButton}
                  onClick={submitForm}
                >
                  <Search size={17} />
                  {t("search.searchHomes")}
                </button>
              </footer>
            </section>
          </div>,
          document.body,
        )
      : null;

  return (
    <form
      onSubmit={submit}
      className={styles.search}
    >
      {/* Full search controls for tablet and desktop. */}

      <div className={styles.desktopSearch}>
        <div className={styles.primaryRow}>
          <SearchSelect>
            <CustomSelect
              value={form.city}
              onChange={(value) => set("city", value)}
              placeholder={t("search.anyCity")}
              ariaLabel={t("property.city")}
              options={cities.map((city) => ({
                value: city,
                label: cityOf(city),
              }))}
            />
          </SearchSelect>

          <SearchSelect>
            <CustomSelect
              value={form.category}
              onChange={(value) => set("category", value)}
              placeholder={t("search.anyHomeType")}
              ariaLabel={t("search.anyHomeType")}
              options={Object.entries(categoryLabels).map(
                ([value, label]) => ({ value, label }),
              )}
            />
          </SearchSelect>

          <SearchSelect>
            <CustomSelect
              value={form.listing}
              onChange={(value) =>
                set("listing", value as PropertyListing | "")
              }
              placeholder={t("search.saleOrRent")}
              ariaLabel={t("search.saleOrRent")}
              options={getListingOptions()}
            />
          </SearchSelect>

          <SearchSelect>
            <CustomSelect
              value={form.rooms}
              onChange={(value) => set("rooms", value)}
              placeholder={t("search.anyRooms")}
              ariaLabel={t("property.rooms")}
              options={[1, 2, 3, 4, 5].map((rooms) => ({
                value: String(rooms),
                label: `${rooms} ${t("common.rooms")}`,
              }))}
            />
          </SearchSelect>
        </div>

        <div className={styles.secondaryRow}>
          <SearchNumber
            value={form.minPrice}
            placeholder={t("search.priceFrom")}
            onChange={(value) => set("minPrice", value)}
          />

          <SearchNumber
            value={form.maxPrice}
            placeholder={t("search.priceTo")}
            onChange={(value) => set("maxPrice", value)}
          />

          <button
            type="button"
            className={`${styles.advancedButton} ${
              advancedOpen ? styles.advancedButtonActive : ""
            }`}
            onClick={() => setAdvancedOpen((current) => !current)}
            aria-expanded={advancedOpen}
          >
            <span className={styles.advancedIcon}>
              <SlidersHorizontal size={16} />
            </span>

            <span>
              {advancedOpen
                ? t("search.hideAdvancedFilters")
                : t("search.advancedFilters")}
            </span>
          </button>

          <button
            type="submit"
            className={styles.searchButton}
          >
            <Search size={18} />
            <span>{t("search.searchHomes")}</span>
          </button>
        </div>

        {advancedOpen && (
          <div className={styles.advanced}>
            <div className={styles.advancedGrid}>
              <AdvancedNumber
                value={form.bedrooms}
                placeholder={t("property.bedrooms")}
                onChange={(value) => set("bedrooms", value)}
              />

              <AdvancedNumber
                value={form.floor}
                placeholder={t("property.floor")}
                onChange={(value) => set("floor", value)}
              />

              <AdvancedNumber
                value={form.constructionYear}
                placeholder={t("search.constructionYear")}
                onChange={(value) => set("constructionYear", value)}
              />

              <AdvancedNumber
                value={form.minArea}
                placeholder={t("search.areaFrom")}
                onChange={(value) => set("minArea", value)}
              />
              <AdvancedNumber value={form.maxArea} placeholder={t("search.areaTo")} onChange={(value) => set("maxArea", value)} />

              <SearchSelect advanced>
                <CustomSelect
                  value={form.currency}
                  onChange={(value) =>
                    set("currency", value as Currency | "")
                  }
                  placeholder={t("search.anyCurrency")}
                  ariaLabel={t("search.anyCurrency")}
                  options={currencyOptions}
                />
              </SearchSelect>

              <SearchSelect advanced>
                <PropertyFeatureMultiSelect
                  value={form.features}
                  onChange={(value) => set("features", value)}
                  placeholder={t("search.anyFeature")}
                  ariaLabel={t("search.anyFeature")}
                  options={featureOptions}
                />
              </SearchSelect>
            </div>
          </div>
        )}
        {rangeError && <p className={styles.rangeError} role="alert">{t("search.areaRangeError")}</p>}
      </div>

      {/* Compact search entry point for phones. */}

      <div className={styles.mobileSearch}>
        <div className={styles.mobileToolbar}>
          <div className={styles.mobileCityField}>
            <span className={styles.mobileFieldLabel}>
              {t("property.city")}
            </span>

            <SearchSelect>
              <CustomSelect
                value={form.city}
                onChange={(value) => set("city", value)}
                placeholder={t("search.anyCity")}
                ariaLabel={t("property.city")}
                options={cities.map((city) => ({
                  value: city,
                  label: cityOf(city),
                }))}
              />
            </SearchSelect>
          </div>

          <button
            type="button"
            className={styles.mobileFilterButton}
            onClick={() => setMobileFiltersOpen(true)}
            aria-expanded={mobileFiltersOpen}
            aria-controls={mobileFilterDialogId}
            aria-label={t("search.filters")}
          >
            <SlidersHorizontal size={18} />

            <span>
              {t("search.filters")}
            </span>

            {activeFiltersCount > 0 && (
              <span className={styles.mobileFilterCount}>
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="submit"
          className={styles.mobileSearchButton}
        >
          <Search size={18} />
          {t("search.searchHomes")}
        </button>
      </div>

      {mobileFilterDialog}
    </form>
  );
}

/*
 * ======================================================
 * SMALL COMPONENTS
 * ======================================================
 */

function SearchSelect({
  children,
  advanced = false,
}: {
  children: React.ReactNode;
  advanced?: boolean;
}) {
  return (
    <div
      className={`${styles.filterBox} ${
        advanced
          ? styles.advancedBox
          : ""
      }`}
    >
      {children}
    </div>
  );
}

function SearchNumber({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.numberBox}>
      <input
        value={value}
        inputMode="numeric"
        placeholder={placeholder}
        onChange={(event) =>
          onChange(
            event.target.value.replace(/\D/g, ""),
          )
        }
      />
    </label>
  );
}

function AdvancedNumber({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.advancedNumber}>
      <input
        value={value}
        inputMode="numeric"
        placeholder={placeholder}
        onChange={(event) =>
          onChange(
            event.target.value.replace(/\D/g, ""),
          )
        }
      />
    </label>
  );
}
