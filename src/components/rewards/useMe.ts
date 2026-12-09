"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

export type Me = {
  steam64: string;
  name: string;
  avatar: string | null;
  points: number;
  streak: number;
  claimedToday: boolean;
  nextClaimAmount: number;
  tradeUrl: string | null;
  admin: boolean;
};

export type MeOrder = {
  id: string;
  rewardName: string;
  cost: number;
  status: "pending" | "sent" | "rejected";
  created: number;
  note: string;
};

export type MeState = {
  loaded: boolean;
  enabled: boolean;
  user: Me | null;
  stock: Record<string, number> | null;
  orders: MeOrder[] | null;
  history: { t: number; d: number; r: string }[] | null;
};

// One copy shared by the header and the Rewards page, so a claim updates both.
let state: MeState = { loaded: false, enabled: true, user: null, stock: null, orders: null, history: null };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

function set(next: MeState) {
  state = next;
  listeners.forEach((l) => l());
}

export function refreshMe(full = false): Promise<void> {
  if (inflight && !full) return inflight;
  const p = fetch(`/api/me${full ? "?full=1" : ""}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: Partial<MeState> | null) => {
      if (!data) return set({ ...state, loaded: true });
      set({
        loaded: true,
        enabled: data.enabled ?? false,
        user: data.user ?? null,
        stock: data.stock ?? state.stock,
        orders: data.orders ?? (full ? null : state.orders),
        history: data.history ?? (full ? null : state.history),
      });
    })
    .catch(() => set({ ...state, loaded: true }))
    .finally(() => {
      if (inflight === p) inflight = null;
    });
  if (!full) inflight = p;
  return p;
}

export function patchUser(patch: Partial<Me>) {
  if (state.user) set({ ...state, user: { ...state.user, ...patch } });
}

export function useMe(full = false): MeState & { refresh: () => Promise<void> } {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (full || !state.loaded) refreshMe(full);
  }, [full]);
  const refresh = useCallback(() => refreshMe(full), [full]);
  return { ...snap, refresh };
}

export async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" });
  set({ ...state, user: null, orders: null, history: null });
}

export const loginHref = (next = "/rewards") => `/api/auth/steam?next=${encodeURIComponent(next)}`;
