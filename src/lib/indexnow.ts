import { getHeroes } from "./opendota";
import { getNews } from "./news";
import { SITE_URL, absoluteUrl } from "./site";

// IndexNow tells Bing (and Yandex, Seznam, Naver) the moment pages change, instead of
// waiting for a crawl. Bing's index also feeds ChatGPT search and Copilot.
// The key is public by design: search engines check it against the file at keyLocation
// (public/<key>.txt) to confirm the submission comes from this site.
export const INDEXNOW_KEY = "7b6d562924828193c05702bae055864e";

const ENDPOINT = "https://api.indexnow.org/indexnow";

/** How far back a change counts as new. A little over a day, so a daily run never misses one. */
const WINDOW_MS = 26 * 60 * 60 * 1000;

/**
 * Pages that changed since the last daily run: new news articles, the pages that list
 * them, and, when a patch was published, every hero page (patches change hero stats).
 */
export async function changedUrls(now = Date.now()): Promise<string[]> {
  const news = await getNews().catch(() => []);
  const fresh = news.filter((n) => n.date * 1000 > now - WINDOW_MS);
  if (!fresh.length) return [];

  const urls = [absoluteUrl("/"), absoluteUrl("/news"), ...fresh.map((n) => absoluteUrl(`/news/${n.id}`))];
  if (fresh.some((n) => n.isPatch)) {
    const heroes = await getHeroes().catch(() => ({}));
    urls.push(absoluteUrl("/heroes"), ...Object.values(heroes).map((h) => absoluteUrl(`/heroes/${h.short}`)));
  }
  return [...new Set(urls)];
}

/** Submits URLs to IndexNow. Returns the HTTP status (200 and 202 both mean accepted). */
export async function submitToIndexNow(urls: string[]): Promise<number> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(SITE_URL).host,
      key: INDEXNOW_KEY,
      keyLocation: absoluteUrl(`/${INDEXNOW_KEY}.txt`),
      urlList: urls,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  return res.status;
}
