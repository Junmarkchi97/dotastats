import type { Metadata } from "next";
import { Cinzel, Source_Sans_3, Tenor_Sans } from "next/font/google";
import { Sidebar } from "@/components/Sidebar";
import { TopNav } from "@/components/TopNav";
import { getNews } from "@/lib/news";
import "./globals.css";

const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], weight: ["600", "700", "900"] });
const tenor = Tenor_Sans({ variable: "--font-tenor", subsets: ["latin"], weight: "400" });
const source = Source_Sans_3({ variable: "--font-source", subsets: ["latin"] });

// Social crawlers (Facebook, X, Discord) need absolute image URLs.
// Set NEXT_PUBLIC_SITE_URL to the public domain in production.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: { siteName: "DOTAINFO", type: "website" },
  twitter: { card: "summary_large_image" },
  title: { default: "DOTAINFO: news and your year in Dota", template: "%s | DOTAINFO" },
  description: "Dota 2 news, patch notes and a Wrapped-style recap of your year in matches.",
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
        <TopNav patch={patch} />
        <div className="shell">
          <Sidebar />
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
