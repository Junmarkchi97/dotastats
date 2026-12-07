// Steam ID helpers. Dota stats sites (OpenDota, Dotabuff, STRATZ) key players by
// their 32-bit "account ID" (a.k.a. Friend ID). Steam profile URLs use the 64-bit form.

const STEAM64_BASE = BigInt("76561197960265728");

export type ParsedLookup =
  | { kind: "account"; accountId: number }
  | { kind: "vanity"; vanity: string }
  | { kind: "name"; query: string }
  | { kind: "empty" };

function fromDigits(digits: string): number | null {
  try {
    const n = BigInt(digits);
    if (n >= STEAM64_BASE) return Number(n - STEAM64_BASE);
    if (n > BigInt(0) && n < BigInt(2) ** BigInt(32)) return Number(n);
  } catch {
    /* not a number */
  }
  return null;
}

/** Turn whatever the user pasted into something we can look up. */
export function parseLookup(raw: string): ParsedLookup {
  const input = raw.trim();
  if (!input) return { kind: "empty" };

  if (/^\d+$/.test(input)) {
    const id = fromDigits(input);
    if (id) return { kind: "account", accountId: id };
  }

  // [U:1:12345] style
  const u = input.match(/\[?U:1:(\d+)\]?/i);
  if (u) return { kind: "account", accountId: Number(u[1]) };

  // Links from Steam and the common stats sites
  const profile = input.match(/steamcommunity\.com\/profiles\/(\d+)/i);
  if (profile) {
    const id = fromDigits(profile[1]);
    if (id) return { kind: "account", accountId: id };
  }
  const statsSite = input.match(/(?:opendota|dotabuff|stratz)\.com\/players\/(\d+)/i);
  if (statsSite) {
    const id = fromDigits(statsSite[1]);
    if (id) return { kind: "account", accountId: id };
  }
  const vanity = input.match(/steamcommunity\.com\/id\/([^/?#]+)/i);
  if (vanity) return { kind: "vanity", vanity: vanity[1] };

  return { kind: "name", query: input };
}

/** 32-bit account ID → 64-bit SteamID, as Steam Community URLs use. */
export function toSteam64(accountId: number): string {
  return (BigInt(accountId) + STEAM64_BASE).toString();
}

export function isValidAccountId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  return fromDigits(value);
}
