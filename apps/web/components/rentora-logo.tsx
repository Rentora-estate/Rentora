import Image from "next/image";
import type { ComponentProps } from "react";

type RentoraLogoProps = {
  variant?: "header" | "admin" | "symbol" | "light" | "stacked" | "wordmark";
  size?: "nav" | "auth" | "admin" | "footer" | "icon";
  className?: string;
  accessibleLabel?: string;
} & Omit<
  ComponentProps<typeof Image>,
  "src" | "alt" | "width" | "height" | "className" | "style"
>;

const SIZES = {
  nav: [152, 38],
  auth: [160, 40],
  admin: [128, 32],
  footer: [136, 34],
  icon: [28, 28],
} as const;

const ASSETS = {
  header: "rentora-full.svg",
  admin: "rentora-full.svg",
  symbol: "rentora-symbol.svg",
  light: "rentora-light.svg",
  stacked: "rentora-stacked.svg",
  wordmark: "rentora-wordmark.svg",
} as const;

export function RentoraLogo({
  variant = "header",
  size = "nav",
  className = "",
  accessibleLabel = "Rentora",
  priority = size === "nav",
  ...props
}: RentoraLogoProps) {
  const symbol = size === "icon" || variant === "symbol";
  const asset = symbol ? ASSETS.symbol : ASSETS[variant];
  const [width, height] = symbol
    ? [28, 28]
    : variant === "stacked"
      ? [90, 60]
      : variant === "wordmark"
        ? [136, 25]
        : SIZES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center ${className}`.trim()}
      style={{ width, height, maxWidth: "100%", flexShrink: 0 }}
    >
      <Image
        {...props}
        src={`/brand/${asset}`}
        alt={accessibleLabel}
        width={width}
        height={height}
        unoptimized
        priority={priority}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </span>
  );
}
