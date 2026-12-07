"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseLookup } from "@/lib/steamid";

/** Shared logic for every "type an ID / link / name" box on the site. */
export function useLookup() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(raw: string) {
    setError(null);
    const parsed = parseLookup(raw);
    switch (parsed.kind) {
      case "empty":
        setError("Paste a Friend ID, a Steam profile link or a player name.");
        return;
      case "account":
        router.push(`/wrapped/${parsed.accountId}`);
        return;
      case "name":
        router.push(`/search?q=${encodeURIComponent(parsed.query)}`);
        return;
      case "vanity": {
        setBusy(true);
        try {
          const res = await fetch(`/api/resolve?vanity=${encodeURIComponent(parsed.vanity)}`);
          const data = (await res.json()) as { accountId?: number; error?: string };
          if (data.accountId) router.push(`/wrapped/${data.accountId}`);
          else setError(data.error ?? "Couldn't resolve that Steam link.");
        } catch {
          setError("Couldn't resolve that Steam link.");
        } finally {
          setBusy(false);
        }
      }
    }
  }

  return { go, error, busy, clearError: () => setError(null) };
}
