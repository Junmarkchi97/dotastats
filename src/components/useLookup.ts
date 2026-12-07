"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { parseLookup } from "@/lib/steamid";

/** Shared logic for every "type an ID / link / name" box on the site. */
export function useLookup() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  // Pending until the router commits the next page, so the button shows progress
  // for the whole lookup, not just the vanity-URL fetch.
  const [navigating, startTransition] = useTransition();

  const navigate = (href: string) => startTransition(() => router.push(href));

  async function go(raw: string) {
    setError(null);
    const parsed = parseLookup(raw);
    switch (parsed.kind) {
      case "empty":
        setError("Paste a Friend ID, a Steam profile link or a player name.");
        return;
      case "account":
        navigate(`/wrapped/${parsed.accountId}`);
        return;
      case "name":
        navigate(`/search?q=${encodeURIComponent(parsed.query)}`);
        return;
      case "vanity": {
        setResolving(true);
        try {
          const res = await fetch(`/api/resolve?vanity=${encodeURIComponent(parsed.vanity)}`);
          const data = (await res.json()) as { accountId?: number; error?: string };
          if (data.accountId) navigate(`/wrapped/${data.accountId}`);
          else setError(data.error ?? "Couldn't resolve that Steam link.");
        } catch {
          setError("Couldn't resolve that Steam link.");
        } finally {
          setResolving(false);
        }
      }
    }
  }

  return { go, error, busy: resolving || navigating, clearError: () => setError(null) };
}
