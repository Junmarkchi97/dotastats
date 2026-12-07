// Shows market prices in the visitor's local currency. Prices are fetched and
// cached in USD (one shared cache for everyone) and converted at display time
// with a daily exchange rate.

import { cacheLife } from "next/cache";
import { USD, type DisplayCurrency } from "./money";

const EURO = ["AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES"];

const BY_COUNTRY: Record<string, string> = {
  ...Object.fromEntries(EURO.map((c) => [c, "EUR"])),
  PH: "PHP", ID: "IDR", MY: "MYR", SG: "SGD", TH: "THB", VN: "VND", KH: "KHR", MM: "MMK",
  CN: "CNY", HK: "HKD", TW: "TWD", JP: "JPY", KR: "KRW", MN: "MNT",
  IN: "INR", PK: "PKR", BD: "BDT", LK: "LKR", NP: "NPR",
  AU: "AUD", NZ: "NZD",
  GB: "GBP", CH: "CHF", NO: "NOK", SE: "SEK", DK: "DKK", IS: "ISK",
  PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN", RS: "RSD",
  UA: "UAH", RU: "RUB", BY: "BYN", KZ: "KZT", UZ: "UZS", KG: "KGS", GE: "GEL", AM: "AMD", AZ: "AZN",
  TR: "TRY", IL: "ILS", AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", EG: "EGP",
  ZA: "ZAR", NG: "NGN", KE: "KES", MA: "MAD",
  CA: "CAD", MX: "MXN", BR: "BRL", AR: "ARS", CL: "CLP", CO: "COP", PE: "PEN", UY: "UYU", BO: "BOB", PY: "PYG",
  CR: "CRC", GT: "GTQ", DO: "DOP",
};

/** Units per 1 USD for every currency the feed knows. Refreshed daily. */
async function usdRates(): Promise<Record<string, number>> {
  "use cache";
  cacheLife("days");
  const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Exchange rates ${res.status}`);
  const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
  if (data.result !== "success" || !data.rates) throw new Error("Exchange rates unavailable");
  return data.rates;
}

/**
 * The currency for a two-letter country code, as set by the host from the
 * visitor's IP. Falls back to USD for unknown countries or when rates are down.
 */
export async function currencyForCountry(country: string | null | undefined): Promise<DisplayCurrency> {
  const code = country ? BY_COUNTRY[country.toUpperCase()] : undefined;
  if (!code) return USD;
  try {
    const rate = (await usdRates())[code];
    return rate > 0 ? { code, rate } : USD;
  } catch {
    return USD;
  }
}

/** The visitor's country from the hosting platform's geo-IP header. */
export function countryFromHeaders(h: Headers): string | null {
  return (
    h.get("x-vercel-ip-country") ?? // Vercel
    h.get("cf-ipcountry") ?? // Cloudflare
    // No geo header locally: set DEV_COUNTRY=PH in .env.local to preview a currency.
    (process.env.NODE_ENV === "development" ? (process.env.DEV_COUNTRY ?? null) : null)
  );
}

