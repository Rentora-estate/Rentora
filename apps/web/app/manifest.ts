import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Rentora",
    short_name: "Rentora",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf9f5",
    theme_color: "#20332e",
    icons: [
      {
        src: "/brand/rentora-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/brand/rentora-apple.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/brand/rentora-icon-32.png",
        sizes: "32x32",
        type: "image/png",
      },
    ],
  };
}
