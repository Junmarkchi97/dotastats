// Global chat storage. Uses Supabase when SUPABASE_URL and SUPABASE_SECRET_KEY are
// set (table: supabase/chat.sql); its free plan has no per-request quota, which
// suits a polled chat. Otherwise Upstash Redis if configured, else an
// in-process list: fine for local dev, but messages won't be shared across
// serverless instances and are lost on restart.

import { hasRedis, redis, redisPipeline } from "./redis";
import { hasSupabase, supabase } from "./supabase";

/** A player card attached to a chat message. Built server-side from OpenDota, never from client input. */
export type SharedProfile = {
  accountId: number;
  name: string;
  avatar: string | null;
  rankTier: number | null;
  leaderboardRank: number | null;
  label: string;
  games: number;
  winRate: number;
  persona: string;
  topHero: { short: string; name: string } | null;
};

export type ChatMessage = {
  id: string;
  name: string;
  text: string;
  ts: number;
  share?: SharedProfile;
};

export const MAX_TEXT = 200;
export const MAX_NAME = 24;
const KEEP = 100;
const KEY = "dotainfo:chat";

// Survives dev hot reloads.
const memory: ChatMessage[] = ((globalThis as { __dotainfoChat?: ChatMessage[] }).__dotainfoChat ??= []);

type Row = Omit<ChatMessage, "share"> & { share: SharedProfile | null };

/** Messages newer than `after` (ms), newest last. */
export async function listMessages(after = 0): Promise<ChatMessage[]> {
  if (hasSupabase) {
    const res = await supabase(
      `chat_messages?select=id,name,text,ts,share&ts=gt.${after}&order=ts.desc&limit=${KEEP}`,
    );
    const rows = (await res.json()) as Row[];
    return rows.map(({ share, ...m }) => (share ? { ...m, share } : m)).reverse();
  }
  if (hasRedis) {
    const raw = await redis<string[]>(["LRANGE", KEY, 0, KEEP - 1]);
    return raw
      .map((s) => {
        try {
          return JSON.parse(s) as ChatMessage;
        } catch {
          return null;
        }
      })
      .filter((m): m is ChatMessage => m !== null && m.ts > after)
      .reverse();
  }
  return memory.slice(-KEEP).filter((m) => m.ts > after);
}

export async function addMessage(msg: ChatMessage) {
  if (hasSupabase) {
    await supabase("chat_messages", { method: "POST", body: { ...msg, share: msg.share ?? null } });
    return;
  }
  if (hasRedis) {
    await redisPipeline([
      ["LPUSH", KEY, JSON.stringify(msg)],
      ["LTRIM", KEY, 0, KEEP - 1],
    ]);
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
