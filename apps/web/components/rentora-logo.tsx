import Image from "next/image";
import type { ComponentProps } from "react";

type RentoraLogoProps = {
  variant?: "header" | "admin" | "symbol" | "light";
  size?: "nav" | "auth" | "admin" | "footer" | "icon";
  className?: string;
  accessibleLabel?: string;
} & Omit<
  ComponentProps<typeof Image>,
  "src" | "alt" | "width" | "height" | "className" | "style"
>;

const HEIGHT_BY_SIZE: Record<string, string> = {
  nav: "46px",
  auth: "48px",
  footer: "38px",
  admin: "36px",
  icon: "28px",
};

const TEXT_SIZE_BY_SIZE: Record<string, string> = {
  nav: "1.35rem",
  auth: "1.25rem",
  footer: "1rem",
  admin: "1rem",
  icon: "0",
};

export function RentoraLogo({
  variant = "header",
  size = "nav",
  className = "",
  accessibleLabel,
  ...props
}: RentoraLogoProps) {
  const targetHeight = HEIGHT_BY_SIZE[size] || "46px";
  const showWordmark = variant !== "symbol" && size !== "icon";

  return (
    <span
      className={`inline-flex shrink-0 items-center ${className}`.trim()}
      role={accessibleLabel ? "img" : undefined}
      aria-label={accessibleLabel}
      style={{
        height: targetHeight,
        display: "inline-flex",
        alignItems: "center",
        gap: "0.48rem",
        minWidth: 0,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          position: "relative",
          height: targetHeight,
          width: targetHeight,
          flex: "0 0 auto",
          overflow: "hidden",
          borderRadius: "24%",
        }}
      >
        <Image
          src="/brand/rentora-symbol.png"
          alt=""
          width={512}
          height={512}
          priority={size === "nav"}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "148%",
            height: "148%",
            maxWidth: "none",
            objectFit: "contain",
            transform: "translate(-50%, -50%)",
          }}
          {...props}
        />
      </span>
      {showWordmark && (
        <span
          aria-hidden="true"
          style={{
            color: variant === "light" ? "#fffaf2" : "#342116",
            fontSize: TEXT_SIZE_BY_SIZE[size] || "1.25rem",
            fontWeight: 800,
            letterSpacing: "-0.045em",
            lineHeight: 1,
            whiteSpace: "nowrap",
          }}
        >
          Rentora
        </span>
      )}
    </span>
  );
}
