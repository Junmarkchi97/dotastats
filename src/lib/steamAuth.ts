// Sign in through Steam (OpenID 2.0). Steam is the only provider, so the user's
// SteamID64 is their identity: no passwords or emails are ever stored.

import { withKey } from "./opendota";

const STEAM_OPENID = "https://steamcommunity.com/openid/login";
const NS = "http://specs.openid.net/auth/2.0";
const SELECT = "http://specs.openid.net/auth/2.0/identifier_select";

export const CALLBACK_PATH = "/api/auth/steam/callback";

/** Where to send the browser to sign in. */
export function steamLoginUrl(origin: string): string {
  const params = new URLSearchParams({
    "openid.ns": NS,
    "openid.mode": "checkid_setup",
    "openid.return_to": `${origin}${CALLBACK_PATH}`,
    "openid.realm": origin,
    "openid.identity": SELECT,
    "openid.claimed_id": SELECT,
  });
  return `${STEAM_OPENID}?${params}`;
}

/**
 * Checks Steam's answer on the callback and returns the SteamID64 it vouches for,
 * or null. The answer is only trusted after Steam itself confirms the signature
 * (check_authentication), so a forged query string gets nowhere.
 */
export async function verifySteamResponse(
  query: URLSearchParams,
  origin: string,
): Promise<{ steam64: string; nonce: string } | null> {
  const get = (k: string) => query.get(`openid.${k}`);
  if (get("mode") !== "id_res") return null;
  if (get("op_endpoint") !== STEAM_OPENID) return null;
  if (get("return_to") !== `${origin}${CALLBACK_PATH}`) return null;

  const claimed = get("claimed_id") ?? "";
  const match = claimed.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
  if (!match || get("identity") !== claimed) return null;

  const nonce = get("response_nonce");
  if (!nonce) return null;
  const signed = (get("signed") ?? "").split(",");
  for (const field of ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce"]) {
    if (!signed.includes(field)) return null;
  }

  const body = new URLSearchParams();
  for (const [k, v] of query) if (k.startsWith("openid.")) body.set(k, v);
  body.set("openid.mode", "check_authentication");

  try {
    const res = await fetch(STEAM_OPENID, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    if (!res.ok || !/^is_valid\s*:\s*true\s*$/m.test(text)) return null;
  } catch {
    return null;
  }
  return { steam64: match[1], nonce };
}

export type SteamProfile = { name: string; avatar: string | null };

/** Display name and avatar: Steam's API when STEAM_API_KEY is set, else OpenDota. */
export async function fetchSteamProfile(steam64: string): Promise<SteamProfile | null> {
  const key = process.env.STEAM_API_KEY;
  try {
    if (key) {
      const res = await fetch(
        `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(key)}&steamids=${steam64}`,
        { cache: "no-store", signal: AbortSignal.timeout(5000) },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          response?: { players?: { personaname?: string; avatarfull?: string }[] };
        };
        const p = data.response?.players?.[0];
        if (p?.personaname) return { name: p.personaname, avatar: p.avatarfull ?? null };
      }
    }
    const accountId = Number(BigInt(steam64) - BigInt("76561197960265728"));
    const res = await fetch(withKey(`https://api.opendota.com/api/players/${accountId}`), {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: { personaname?: string; avatarfull?: string } };
    if (!data.profile?.personaname) return null;
    return { name: data.profile.personaname, avatar: data.profile.avatarfull ?? null };
  } catch {
    return null;
  }
}
