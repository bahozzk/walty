import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import { fr } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: `${fr.brand.name} — ${fr.brand.tagline}`,
  description: fr.home.description,
  appleWebApp: {
    capable: true,
    title: fr.brand.name,
    statusBarStyle: "default",
  },
  applicationName: fr.brand.name,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const themeInitScript = `
(function(){
  try {
    var k = 'walty-theme';
    var t = localStorage.getItem(k);
    var d = t === 'dark' || ((!t || t === 'system') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var r = document.documentElement;
    if (d) r.classList.add('dark'); else r.classList.remove('dark');
    r.setAttribute('data-theme', d ? 'dark' : 'light');
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
