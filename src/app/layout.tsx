import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { MotionConfig } from "framer-motion";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: {
    default: "RosterIQ — Workforce scheduling, without the chaos",
    template: "%s | RosterIQ",
  },
  description:
    "Deterministic brand-process roster generation, staffing validation, allocation management, and availability tracking for workforce teams.",
  applicationName: "RosterIQ",
  keywords: [
    "workforce scheduling",
    "roster management",
    "employee scheduling",
    "brand process coverage",
    "staff allocation",
    "workforce management",
  ],
  authors: [{ name: "RosterIQ" }],
  creator: "RosterIQ",
  publisher: "RosterIQ",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "RosterIQ",
    title: "RosterIQ — Workforce scheduling, without the chaos",
    description:
      "Build intelligent rosters, validate coverage, and give your team one clear place to work.",
  },
  twitter: {
    card: "summary",
    title: "RosterIQ — Workforce scheduling, without the chaos",
    description:
      "Build intelligent rosters, validate coverage, and give your team one clear place to work.",
  },
  category: "software",
};

export const viewport: Viewport = {
  themeColor: "#080a08",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${manrope.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full">
        <noscript>
          <style>{`.reveal-safe{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </body>
    </html>
  );
}
