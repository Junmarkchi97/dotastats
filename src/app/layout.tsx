import type { Metadata } from "next";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { Cinzel, Source_Sans_3, Tenor_Sans } from "next/font/google";
import { Sidebar } from "@/components/Sidebar";
import { TopNav } from "@/components/TopNav";
import { JsonLd, siteJsonLd } from "@/components/JsonLd";
import { HeroPopoverRoot } from "@/components/HeroPopover";
import { ItemTipsRoot } from "@/components/GameTips";
import { RewardsPromo } from "@/components/rewards/RewardsPromo";
import { FacebookLink } from "@/components/FacebookLink";
import { LoopSync } from "@/components/LoopSync";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], weight: ["600", "700", "900"] });
const tenor = Tenor_Sans({ variable: "--font-tenor", subsets: ["latin"], weight: "400" });
const source = Source_Sans_3({ variable: "--font-source", subsets: ["latin"] });

const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "DOTAINFO: Dota 2 News, Patch Notes, Live Tournaments, Heroes & Wrapped",
    template: "%s | DOTAINFO",
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  openGraph: {
    siteName: SITE_NAME,
    type: "website",
    locale: "en_US",
    url: "/",
    title: "DOTAINFO: Dota 2 News, Patch Notes, Live Tournaments, Heroes & Wrapped",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "DOTAINFO: Dota 2 News, Patch Notes, Live Tournaments, Heroes & Wrapped",
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  // Search Console / Bing Webmaster verification tags, only rendered when the env var is set.
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cinzel.variable} ${tenor.variable} ${source.variable}`}>
      <body>
        <JsonLd data={siteJsonLd()} />
        <TopNav />
        <div className="shell">
          <Sidebar />
          <main className="main">{children}</main>
        </div>
        <HeroPopoverRoot />
        <ItemTipsRoot />
        <FacebookLink />
        <LoopSync />
        {/* RewardsPromo reads usePathname, which suspends on dynamic routes while prerendering. */}
        <Suspense fallback={null}>
          <RewardsPromo />
        </Suspense>
        <Analytics />
      </body>
    </html>
  );
}
