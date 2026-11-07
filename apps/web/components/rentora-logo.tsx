import Image from "next/image";
import type { ComponentProps } from "react";

type RentoraLogoProps = {
  variant?: "header" | "admin" | "symbol" | "light";
  size?: "nav" | "auth" | "admin" | "footer" | "icon";
  className?: string;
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

export function RentoraLogo({
  variant = "header",
  size = "nav",
  className = "",
  ...props
}: RentoraLogoProps) {
  void variant;
  const targetHeight = HEIGHT_BY_SIZE[size] || "46px";

  return (
    <span
      className={`inline-flex shrink-0 items-center ${className}`.trim()}
      style={{
        height: targetHeight,
        display: "inline-flex",
        alignItems: "center",
      }}
    >
      <Image
        src="/logo.png"
        alt="Rentora"
        width={360}
        height={120}
        unoptimized
        priority={size === "nav"}
        style={{
          height: targetHeight,
          width: "auto",
          maxWidth: "none",
          objectFit: "contain",
          display: "block",
        }}
        {...props}
      />
    </span>
  );
}
