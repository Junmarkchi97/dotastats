import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Cinzel, Source_Sans_3, Tenor_Sans } from "next/font/google";
import { Sidebar } from "@/components/Sidebar";
import { TopNav } from "@/components/TopNav";
import { getNews } from "@/lib/news";
import { JsonLd, siteJsonLd } from "@/components/JsonLd";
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

async function currentPatch() {
  try {
    const news = await getNews();
    return news.find((n) => n.patchVersion)?.patchVersion ?? null;
  } catch {
    return null;
  }
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const patch = await currentPatch();
  return (
    <html lang="en" className={`${cinzel.variable} ${tenor.variable} ${source.variable}`}>
      <body>
        <JsonLd data={siteJsonLd()} />
        <TopNav patch={patch} />
        <div className="shell">
          <Sidebar />
          <main className="main">{children}</main>
        </div>
        <Analytics />
      </body>
    </html>
  );
}
