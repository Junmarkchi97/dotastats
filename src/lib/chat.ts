// Global chat storage. Uses Upstash Redis (REST) when UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN are set, which is what you want on Vercel where each
// function instance has its own memory. Without them it falls back to an
// in-process list: fine for local dev, but messages won't be shared across
// serverless instances and are lost on restart.

export type ChatMessage = {
  id: string;
  name: string;
  text: string;
  ts: number;
};

export const MAX_TEXT = 200;
export const MAX_NAME = 24;
const KEEP = 100;
const KEY = "dotainfo:chat";

const redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

async function redis<T>(command: (string | number)[]): Promise<T> {
  const res = await fetch(redisUrl!, {
    method: "POST",
    headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const data = (await res.json()) as { result?: T; error?: string };
  if (!res.ok || data.error) throw new Error(data.error ?? `Redis ${res.status}`);
  return data.result as T;
}

// Survives dev hot reloads.
const memory: ChatMessage[] = ((globalThis as { __dotainfoChat?: ChatMessage[] }).__dotainfoChat ??= []);

/** Newest last. */
export async function listMessages(): Promise<ChatMessage[]> {
  if (redisUrl && redisToken) {
    const raw = await redis<string[]>(["LRANGE", KEY, 0, KEEP - 1]);
    return raw
      .map((s) => {
        try {
          return JSON.parse(s) as ChatMessage;
        } catch {
          return null;
        }
      })
      .filter((m): m is ChatMessage => m !== null)
      .reverse();
  }
  return memory.slice(-KEEP);
}

export async function addMessage(msg: ChatMessage) {
  if (redisUrl && redisToken) {
    await redis(["LPUSH", KEY, JSON.stringify(msg)]);
    await redis(["LTRIM", KEY, 0, KEEP - 1]);
    return;
  }
  memory.push(msg);
  if (memory.length > KEEP) memory.splice(0, memory.length - KEEP);
}

/** Collapse whitespace, drop control characters, trim to length. */
export function clean(s: unknown, max: number): string {
  if (typeof s !== "string") return "";
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
