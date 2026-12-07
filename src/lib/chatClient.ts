// Browser-side helpers for the global chat, shared by the chat bar and the Wrapped page.
import type { ChatMessage } from "./chat";
import { readRecents } from "./recents";

export const NAME_KEY = "dotainfo:chat-name";
export const NAME_EVENT = "dotainfo:chat-name-change";

/** The name chat posts go out under: the /nick choice, else the sidebar's "you" player. */
export function chatName(): string {
  return localStorage.getItem(NAME_KEY) || readRecents()[0]?.name || "Anonymous";
}

export type PostResult = { message: ChatMessage } | { error: string };

export async function postChat(body: { text?: string; share?: { accountId: number } }): Promise<PostResult> {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: chatName(), ...body }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: ChatMessage; error?: string };
    return data.message ? { message: data.message } : { error: data.error ?? "Couldn't send." };
  } catch {
    return { error: "Couldn't send." };
  }
}
