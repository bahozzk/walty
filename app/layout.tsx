import type { Metadata, Viewport } from "next";
import { fr } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: `${fr.brand.name} — ${fr.brand.tagline}`,
  description: fr.home.description,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Walty",
    statusBarStyle: "default",
  },
  applicationName: "Walty",
};

export const viewport: Viewport = {
  themeColor: "#2855d9",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
