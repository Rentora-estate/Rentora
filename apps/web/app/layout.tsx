import type { Metadata } from "next";
import { Providers } from "./provider";

import "./globals.css";
import "./home.css";
import "./responsive.css";
import "./home-refinement.css";
import "./home-story.css";
import "./system-polish.css";
import "./explore-home-polish.css";
import "./home-redesign.css";
import "./home-mobile.css";
import "./footer.css";
import { ObserveRoutes } from "@nestjs/observe-browser/next";


export const metadata: Metadata = {
  title: "Rentora — discover places to live across Armenia",
  description:
    "Find real homes in Armenia with map search, comparison and direct conversations.",
  icons: {
    icon: [
      {
        url: "/brand/rentora-icon.svg",
        type: "image/svg+xml",
      },
      {
        url: "/brand/rentora-icon-32.png",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/brand/rentora-apple.png",
        type: "image/png",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <ObserveRoutes />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
