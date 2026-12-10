import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Static CSP (no nonces): nonce-based CSP would force every page to render
// dynamically and doesn't work with Cache Components / partial prerendering.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // News posts and stream thumbnails load straight from Steam/Twitch CDNs.
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  // Twitch on Live; YouTube (privacy-enhanced embed) on the News video pages.
  "frame-src https://player.twitch.tv https://www.youtube-nocookie.com",
  // Ability clips and animated hero renders stream from the Steam CDN.
  "media-src 'self' https://cdn.cloudflare.steamstatic.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

// Vercel BotID only works on Vercel, which serves its challenge script; elsewhere the
// client would fail every protected request. Decided once at build time and inlined
// into both the browser and the server code, so the two always agree. Set
// BOTID_DISABLED=1 (and redeploy) to turn it off.
const botIdEnabled = Boolean(process.env.VERCEL) && process.env.BOTID_DISABLED !== "1";

const nextConfig: NextConfig = {
  cacheComponents: true,
  env: { NEXT_PUBLIC_BOTID: botIdEnabled ? "1" : "0" },
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
  images: {
    // Steam CDNs serve large PNGs; Next resizes them and converts to AVIF/WebP.
    remotePatterns: [
      { protocol: "https", hostname: "cdn.cloudflare.steamstatic.com", pathname: "/apps/dota2/images/**", search: "" },
      // Hero render stills: the cover for news articles that come without an image.
      { protocol: "https", hostname: "cdn.cloudflare.steamstatic.com", pathname: "/apps/dota2/videos/dota_react/heroes/renders/*.png", search: "" },
      { protocol: "https", hostname: "clan.akamai.steamstatic.com", pathname: "/images/**", search: "" },
      { protocol: "https", hostname: "avatars.steamstatic.com", pathname: "/**", search: "" },
      { protocol: "https", hostname: "www.opendota.com", pathname: "/assets/images/dota2/rank_icons/**", search: "" },
      // News page: YouTube thumbnails and article cover images.
      { protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**", search: "" },
      { protocol: "https", hostname: "www.pcgamesn.com", pathname: "/wp-content/**", search: "" },
    ],
    formats: ["image/avif", "image/webp"],
    qualities: [50, 75, 90],
    // Hero art and news images never change at the same URL.
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
};

export default nextConfig;
