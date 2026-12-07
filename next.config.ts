import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Steam CDNs serve large PNGs; Next resizes them and converts to AVIF/WebP.
    remotePatterns: [
      { protocol: "https", hostname: "cdn.cloudflare.steamstatic.com", pathname: "/apps/dota2/images/**", search: "" },
      { protocol: "https", hostname: "clan.akamai.steamstatic.com", pathname: "/images/**", search: "" },
      { protocol: "https", hostname: "avatars.steamstatic.com", pathname: "/**", search: "" },
    ],
    formats: ["image/avif", "image/webp"],
    qualities: [50, 75, 90],
    // Hero art and news images never change at the same URL.
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
};

export default nextConfig;
