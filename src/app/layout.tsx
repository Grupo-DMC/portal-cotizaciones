import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Fuentes variables alojadas en el propio sitio (la CSP no permite CDN). Licencia OFL en ./fonts.
// Rangos de peso: los que pide el prototipo a Google Fonts. Sin fuente de respaldo ajustada: los
// signos que no traen (→ ▼ ▲) deben caer en "Segoe UI", como en el prototipo.
const figtree = localFont({
  src: "./fonts/figtree-latin-var.woff2",
  weight: "400 700",
  variable: "--font-figtree",
  display: "swap",
  adjustFontFallback: false,
});
const outfit = localFont({
  src: "./fonts/outfit-latin-var.woff2",
  weight: "300 600",
  variable: "--font-outfit",
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: "Cotizaciones", template: "%s — Cotizaciones" },
  description: "Sistema de gestión comercial de Comercializadora DMC S.P.A.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${figtree.variable} ${outfit.variable}`}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
