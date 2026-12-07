// Minimal Upstash Redis REST client. Configured by UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN (or the KV_REST_API_* names Vercel's integration uses).

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

export const hasRedis = Boolean(url && token);

type Command = (string | number)[];

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${url}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok || (data as { error?: string }).error) {
    throw new Error((data as { error?: string }).error ?? `Redis ${res.status}`);
  }
  return data;
}

export async function redis<T>(command: Command): Promise<T> {
  const data = await call<{ result: T }>("", command);
  return data.result;
}

/** Runs several commands in one round trip. */
export async function redisPipeline<T extends unknown[]>(commands: Command[]): Promise<T> {
  const data = await call<{ result?: unknown; error?: string }[]>("/pipeline", commands);
  for (const r of data) if (r.error) throw new Error(r.error);
  return data.map((r) => r.result) as T;
}
