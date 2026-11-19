"use client";

import { ChevronLeft, ChevronRight, Images, Maximize2, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/context/i18n-context";
import type { PropertyImage } from "@/types/models";
import styles from "./property-experience.module.css";

export function PropertyGallery({
  title,
  images,
}: {
  title: string;
  images: PropertyImage[];
}) {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const [allPhotosOpen, setAllPhotosOpen] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const thumbnailsBarRef = useRef<HTMLDivElement>(null);
  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lightboxRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const total = images.length;
  const activeIndex = Math.min(active, Math.max(total - 1, 0));

  const previous = useCallback(() => {
    if (total > 1) {
      setActive((current) => (current - 1 + total) % total);
    }
  }, [total]);

  const next = useCallback(() => {
    if (total > 1) {
      setActive((current) => (current + 1) % total);
    }
  }, [total]);

  const runGalleryControl = (
    event: React.SyntheticEvent<HTMLButtonElement>,
    action: () => void,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    touchStart.current = null;
    action();
  };

  useEffect(() => {
    const bar = thumbnailsBarRef.current;
    const thumbnail = thumbnailRefs.current[activeIndex];
    if (!bar || !thumbnail) return;

    const itemStart = thumbnail.offsetLeft;
    const itemEnd = itemStart + thumbnail.offsetWidth;
    const visibleStart = bar.scrollLeft;
    const visibleEnd = visibleStart + bar.clientWidth;

    if (itemStart < visibleStart || itemEnd > visibleEnd) {
      bar.scrollTo({
        left: Math.max(0, itemStart - (bar.clientWidth - thumbnail.offsetWidth) / 2),
        behavior: "smooth",
      });
    }
  }, [activeIndex]);

  const openAt = (index: number) => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setActive(index);
    setAllPhotosOpen(true);
  };

  const closeLightbox = useCallback(() => {
    setAllPhotosOpen(false);
    window.requestAnimationFrame(() => returnFocusRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!allPhotosOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLightbox();
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") next();
      if (event.key !== "Tab" || !lightboxRef.current) return;

      const controls = Array.from(
        lightboxRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), a[href]",
        ),
      );
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [allPhotosOpen, closeLightbox, next, previous]);

  if (!total) {
    return (
      <div className={styles.galleryEmpty}>
        <span>
          <Images size={26} />
        </span>
        <p>{t("property.photosSoon")}</p>
      </div>
    );
  }

  const current = images[activeIndex];
  const swipe = (event: React.TouchEvent) => {
    if (touchStart.current === null) return;
    const touch = event.changedTouches[0];
    const offsetX = touch.clientX - touchStart.current.x;
    const offsetY = touch.clientY - touchStart.current.y;
    if (Math.abs(offsetX) > 42 && Math.abs(offsetX) > Math.abs(offsetY) * 1.15) {
      if (offsetX > 0) previous();
      else next();
    }
    touchStart.current = null;
  };

  return (
    <>
      <section className={styles.gallery} aria-label={t("property.photosLabel", { title })}>
        <div
          className={styles.gallerySlider}
          onTouchStart={(event) => {
            touchStart.current = {
              x: event.touches[0].clientX,
              y: event.touches[0].clientY,
            };
          }}
          onTouchEnd={swipe}
          onTouchCancel={() => {
            touchStart.current = null;
          }}
        >
          <button
            type="button"
            className={styles.galleryPhotoButton}
            onClick={() => openAt(activeIndex)}
            aria-label={t("property.openPhoto", { current: activeIndex + 1, total })}
          >
            <GalleryImage
              key={current.id}
              image={current}
              alt={t("property.photoAlt", {
                title,
                current: activeIndex + 1,
              })}
              sizes="(max-width: 768px) 100vw, 1400px"
              priority
              className={styles.gallerySlide}
            />
            <span className={styles.galleryShade} aria-hidden="true" />
          </button>

          {total > 1 && (
            <>
              <button
                type="button"
                onClick={(event) => runGalleryControl(event, previous)}
                onTouchStart={(event) => event.stopPropagation()}
                onTouchEnd={(event) => event.stopPropagation()}
                className={`${styles.galleryControl} ${styles.galleryControlLeft}`}
                aria-label={t("property.previousPhoto")}
              >
                <ChevronLeft size={21} />
              </button>
              <button
                type="button"
                onClick={(event) => runGalleryControl(event, next)}
                onTouchStart={(event) => event.stopPropagation()}
                onTouchEnd={(event) => event.stopPropagation()}
                className={`${styles.galleryControl} ${styles.galleryControlRight}`}
                aria-label={t("property.nextPhoto")}
              >
                <ChevronRight size={21} />
              </button>
            </>
          )}

          <span className={styles.galleryCount} aria-live="polite">
            <Images size={14} />
            {activeIndex + 1} / {total}
          </span>
          <button
            type="button"
            className={styles.galleryViewAll}
            onClick={() => openAt(activeIndex)}
          >
            <Maximize2 size={15} />
            {t("property.viewAllPhotos")}
          </button>
        </div>

        {total > 1 && (
          <div
            ref={thumbnailsBarRef}
            className={styles.galleryThumbsBar}
            aria-label={t("property.photoThumbnails")}
          >
            {images.map((image, index) => (
              <button
                type="button"
                key={image.id}
                ref={(element) => {
                  thumbnailRefs.current[index] = element;
                }}
                className={`${styles.galleryThumbItem} ${
                  index === activeIndex ? styles.galleryThumbItemActive : ""
                }`}
                onClick={() => setActive(index)}
                  aria-label={t("property.selectPhoto", { current: index + 1 })}
                aria-current={index === activeIndex ? "true" : undefined}
              >
                <GalleryImage
                  image={image}
                  alt=""
                  sizes="144px"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {allPhotosOpen && (
        <div
          className={styles.lightbox}
          role="presentation"
          onMouseDown={closeLightbox}
        >
          <section
            ref={lightboxRef}
            className={styles.lightboxPanel}
            role="dialog"
            aria-modal="true"
            aria-label={t("property.allPhotosFor", { title })}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className={styles.lightboxHeader}>
              <div>
                <strong>{title}</strong>
                <span>
                  {activeIndex + 1} / {total}
                </span>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.lightboxClose}
                onClick={closeLightbox}
                aria-label={t("property.closePhotos")}
              >
                <X size={19} />
              </button>
            </header>
            <div
              className={styles.lightboxBody}
              onTouchStart={(event) => {
                touchStart.current = {
                  x: event.touches[0].clientX,
                  y: event.touches[0].clientY,
                };
              }}
              onTouchEnd={swipe}
              onTouchCancel={() => {
                touchStart.current = null;
              }}
            >
              {total > 1 && (
                <button
                  type="button"
                  className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
                  onClick={(event) => runGalleryControl(event, previous)}
                  onTouchStart={(event) => event.stopPropagation()}
                  onTouchEnd={(event) => event.stopPropagation()}
                  aria-label={t("property.previousPhoto")}
                >
                  <ChevronLeft size={25} />
                </button>
              )}
              <div className={styles.lightboxImageWrap}>
                <GalleryImage
                  key={current.id}
                  image={current}
                  alt={t("property.photoAlt", {
                    title,
                    current: activeIndex + 1,
                  })}
                  sizes="100vw"
                  className={styles.lightboxImage}
                />
              </div>
              {total > 1 && (
                <button
                  type="button"
                  className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                  onClick={(event) => runGalleryControl(event, next)}
                  onTouchStart={(event) => event.stopPropagation()}
                  onTouchEnd={(event) => event.stopPropagation()}
                  aria-label={t("property.nextPhoto")}
                >
                  <ChevronRight size={25} />
                </button>
              )}
            </div>
            {total > 1 && (
              <div className={styles.lightboxThumbs}>
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={image.id}
                    className={`${styles.lightboxThumb} ${
                      index === activeIndex ? styles.lightboxThumbActive : ""
                    }`}
                    onClick={() => setActive(index)}
                    aria-label={t("property.selectPhoto", { current: index + 1 })}
                  >
                    <GalleryImage
                      image={image}
                      alt=""
                      sizes="144px"
                    />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function GalleryImage({
  image,
  alt,
  sizes,
  className,
  priority = false,
}: {
  image: PropertyImage;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(!image.url);

  if (failed) {
    return (
      <span className={`${styles.galleryImageFallback} ${className || ""}`} aria-hidden="true">
        <Images size={28} />
      </span>
    );
  }

  return (
    <Image
      src={image.url}
      alt={alt}
      width={1800}
      height={1200}
      sizes={sizes}
      quality={95}
      priority={priority}
      unoptimized
      draggable={false}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
