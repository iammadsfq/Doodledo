import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Doodledo",
    short_name: "Doodledo",
    start_url: "/play",
    display: "standalone",
    background_color: "#8fd3c8",
    theme_color: "#6b3d22",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
