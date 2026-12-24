"use client";

import { useEffect, useRef } from "react";
import styles from "./sign-out-dialog.module.css";

type Props = {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function SignOutDialog({ open, title, description, cancelLabel, confirmLabel, onCancel, onConfirm }: Props) {
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);

  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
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
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
      else Array.from(document.querySelectorAll<HTMLElement>(".account-menu-trigger, .mobile-menu-toggle"))
        .find((element) => element.offsetParent !== null)?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} onPointerDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section ref={dialogRef} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="sign-out-title" aria-describedby="sign-out-description">
        <span className={styles.mark} aria-hidden="true">R</span>
        <h2 id="sign-out-title">{title}</h2>
        <p id="sign-out-description">{description}</p>
        <div className={styles.actions}>
          <button ref={cancelRef} type="button" className={styles.cancel} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={styles.confirm} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
