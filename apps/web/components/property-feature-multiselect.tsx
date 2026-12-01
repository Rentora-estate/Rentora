"use client";

import type { PropertyFeature } from "@/types/models";
import styles from "./property-feature-multiselect.module.css";

export type FeatureOption = { value: PropertyFeature; label: string };

export function PropertyFeatureMultiSelect({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
}: {
  value: PropertyFeature[];
  onChange: (value: PropertyFeature[]) => void;
  options: FeatureOption[];
  placeholder: string;
  ariaLabel: string;
}) {
  const selectedLabels = options
    .filter((option) => value.includes(option.value))
    .map((option) => option.label);

  return (
    <details className={styles.root}>
      <summary aria-label={ariaLabel}>
        <span>{selectedLabels.length ? selectedLabels.join(", ") : placeholder}</span>
        {value.length > 0 && <span className={styles.count}>{value.length}</span>}
      </summary>
      <div className={styles.options} role="group" aria-label={ariaLabel}>
        {options.map((option) => {
          const checked = value.includes(option.value);
          return (
            <label className={styles.option} key={option.value}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onChange(
                    checked
                      ? value.filter((feature) => feature !== option.value)
                      : [...value, option.value],
                  )
                }
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
