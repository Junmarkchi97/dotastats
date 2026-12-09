import { createHmac, timingSafeEqual } from "node:crypto";

// Signed-cookie sessions for Steam sign-in. The cookie holds the SteamID64 and an
// expiry, signed with SESSION_SECRET (HMAC-SHA256), so nothing needs to be
// looked up to know who is signed in. Without SESSION_SECRET sign-in is off.

export const SESSION_COOKIE = "di_sess";
export const SESSION_DAYS = 30;

const secret = process.env.SESSION_SECRET;

export const sessionsEnabled = Boolean(secret && secret.length >= 32);

function sign(data: string) {
  return createHmac("sha256", secret!).update(data).digest("base64url");
}

/** Cookie value for a fresh session. */
export function createSessionValue(steam64: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const data = `${steam64}.${exp}`;
  return `${data}.${sign(data)}`;
}

/** The SteamID64 in a session cookie, or null if it is missing, forged or expired. */
export function readSessionValue(value: string | undefined | null): string | null {
  if (!sessionsEnabled || !value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [steam64, exp, mac] = parts;
  if (!/^\d{17}$/.test(steam64) || !/^\d+$/.test(exp)) return null;
  const expected = Buffer.from(sign(`${steam64}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return steam64;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 86400,
};

/** Comma-separated SteamID64s allowed to fulfil reward orders. */
export function isAdmin(steam64: string | null): boolean {
  if (!steam64) return false;
  return (process.env.ADMIN_STEAM_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .includes(steam64);
}
