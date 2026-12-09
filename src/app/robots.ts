import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

// AI assistants and their search crawlers are welcome to read and cite the site.
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // A crawler only obeys the most specific group that names it, so every group
      // repeats the /api rule.
      { userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: ["/api/", "/admin/"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
