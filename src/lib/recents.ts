"use client";

// Recently viewed players, kept in localStorage and exposed through
// useSyncExternalStore so the sidebar updates as soon as a Wrapped loads.
import { useSyncExternalStore } from "react";

export type Recent = {
  accountId: number;
  name: string;
  avatar: string | null;
  topHero?: string; // hero short name, e.g. "lina"
  topHeroName?: string;
  games?: number;
  rankTier?: number | null;
  leaderboardRank?: number | null;
};

// Storage keys keep the original "dotastats" prefix so existing recents survive the rename.
const KEY = "dotastats:recent";
const EVENT = "dotastats:recent-change";
const EMPTY: Recent[] = [];

let cacheRaw: string | null = null;
let cacheVal: Recent[] = EMPTY;

export function readRecents(): Recent[] {
  return read();
}

function read(): Recent[] {
  const raw = localStorage.getItem(KEY);
  if (raw === cacheRaw) return cacheVal;
  cacheRaw = raw;
  try {
    cacheVal = raw ? (JSON.parse(raw) as Recent[]) : EMPTY;
  } catch {
    cacheVal = EMPTY;
  }
  return cacheVal;
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useRecents() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function addRecent(entry: Recent) {
  const list = read().filter((r) => r.accountId !== entry.accountId);
  const next = [entry, ...list].slice(0, 12);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}

export function removeRecent(accountId: number) {
  localStorage.setItem(KEY, JSON.stringify(read().filter((r) => r.accountId !== accountId)));
  window.dispatchEvent(new Event(EVENT));
}
