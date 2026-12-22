import type { Metadata } from "next";

/**
 * Public origin of the site, used for canonical URLs, the sitemap, robots.txt,
 * llms.txt and social previews. www is the canonical host (dotainfo.com redirects to it);
 * NEXT_PUBLIC_SITE_URL overrides it.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.dotainfo.com").replace(/\/+$/, "");

export const SITE_NAME = "DOTAINFO";

/**
 * Steam sign-in switch. false hides every sign-in button and the Daily Rewards popup and
 * refuses new sign-ins; players who are already signed in stay signed in.
 */
export const SIGNIN_ENABLED: boolean = false;

/** The DotaInfo Facebook page. */
export const FACEBOOK_URL = "https://www.facebook.com/profile.php?id=61597222056383";

export const SITE_DESCRIPTION =
  "DOTAINFO is a free Dota 2 fan site: official Dota 2 news and patch notes, live tournament broadcasts and league scores, every hero's abilities, talents and stats, Dota 2 player search, and a Wrapped-style recap of your year in Dota.";

export const SITE_KEYWORDS = [
  "Dota 2",
  "Dota 2 news",
  "Dota 2 patch notes",
  "Dota 2 heroes",
  "Dota 2 live tournaments",
  "Dota 2 player stats",
  "Dota 2 Wrapped",
  "DOTAINFO",
];

/** Absolute URL for a site path, e.g. "/heroes" -> "https://www.dotainfo.com/heroes". */
export function absoluteUrl(path = "/") {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Trim text to a meta-description length on a word boundary. */
export function clamp(text: string, max = 160) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1).replace(/\s\S*$/, "") + "…" : t;
}

/**
 * Default share image (src/app/opengraph-image.tsx). Pages that define their own
 * `openGraph` don't inherit the file-based image from the root, so it is set explicitly.
 * Bump `v` whenever the image changes: Facebook caches share images by URL and ignores re-scrapes.
 */
export const DEFAULT_OG_IMAGE = { url: "/opengraph-image?v=2", alt: `${SITE_NAME}: Dota 2 news, patch notes, live tournaments, heroes and Wrapped` };

/**
 * Per-page title, description and canonical URL, mirrored into Open Graph and Twitter.
 * `image` overrides the default share image (e.g. a news post's cover art).
 */
export function pageMetadata({
  title,
  description,
  path,
  image,
  type = "website",
  publishedTime,
  absoluteTitle = false,
}: {
  title: string;
  description: string;
  path: string;
  image?: { url: string; alt?: string } | null;
  type?: "website" | "article";
  publishedTime?: string;
  /** Use `title` as-is, without the " | DOTAINFO" suffix (for the home page). */
  absoluteTitle?: boolean;
}): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  const img = image ?? DEFAULT_OG_IMAGE;
  const images = [{ url: img.url, alt: img.alt ?? fullTitle }];
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: SITE_NAME,
      locale: "en_US",
      ...(type === "article" ? { type, publishedTime } : { type }),
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: images.map((i) => i.url),
    },
  };
}
