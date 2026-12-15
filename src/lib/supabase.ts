// Minimal Supabase REST client, server-side only: the secret key bypasses row level
// security, so never import this from a client component. Also accepts the older
// SUPABASE_SERVICE_ROLE_KEY name.

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

export const hasSupabase = Boolean(url && key);

/** Calls /rest/v1/<path>. Throws on any non-2xx response. */
export async function supabase(path: string, init: { method?: string; body?: unknown; returns?: boolean } = {}): Promise<Response> {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: key!,
      // Legacy keys are JWTs and also go in Authorization; new sb_secret_ keys don't.
      ...(key!.startsWith("eyJ") && { Authorization: `Bearer ${key}` }),
      ...(init.body !== undefined && { "Content-Type": "application/json" }),
      ...(init.body !== undefined && !init.returns && { Prefer: "return=minimal" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return res;
}

/** Calls a Postgres function and returns its result (undefined for void functions). */
export async function supabaseRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await supabase(`rpc/${name}`, { method: "POST", body: args, returns: true });
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
