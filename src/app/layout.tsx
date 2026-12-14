import type { Metadata, Viewport } from "next";
import { Anuphan } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import { DestinationsHydrator } from "@/components/destinations-hydrator";
import { Providers } from "@/components/providers";
import { ErrorReporter } from "@/components/error-reporter";
import { StatusBanner } from "@/components/status-banner";
import { ConsentBanner } from "@/components/consent-banner";
import { InstalledApp, SPLASH_SCRIPT } from "@/components/installed-app";
import { VisitTracker } from "@/components/visit-tracker";
import { ensureCatalog } from "@/lib/catalog-server";
import "./globals.css";

const anuphan = Anuphan({
  subsets: ["latin"],
  variable: "--font-anuphan",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100"),
  title: {
    default: "Pocketways: Budget Trip Planner for India",
    template: "%s | Pocketways",
  },
  description:
    "Plan trips that fit your pocket. Enter your city, budget and days to get destinations, total trip cost, travel options and a day-by-day itinerary.",
  applicationName: "Pocketways",
  manifest: "/manifest.webmanifest",
  // No <link rel="icon"> here on purpose. When a page declares several icons the browser picks one (usually the SVG),
  // and the animated tab icon, which AnimatedFavicon adds, never gets shown. So it is the only icon link on the page;
  // /favicon.ico (in /public) is what browsers show for the moment before it runs, and for anything without JavaScript.
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Pocketways" },
  openGraph: { type: "website", siteName: "Pocketways", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = {
  themeColor: "#111111",
  width: "device-width",
  initialScale: 1,
};

// destination content comes from the database; pages are rebuilt in the background at most every few minutes
export const revalidate = 300;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const catalog = await ensureCatalog();
  return (
    <html lang="en" suppressHydrationWarning className={anuphan.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="sr-only z-50 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
        <InstalledApp />
        <DestinationsHydrator catalog={catalog} />
        <Providers>{children}</Providers>
        <StatusBanner />
        <ErrorReporter />
        <VisitTracker />
        <ConsentBanner />
      </body>
    </html>
  );
}
