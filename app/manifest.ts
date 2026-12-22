import type { MetadataRoute } from "next";
import { fr } from "@/lib/i18n";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: fr.brand.legalName,
    short_name: fr.brand.name,
    description: fr.home.description,
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7fb",
    theme_color: "#2563eb",
    lang: "fr",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
