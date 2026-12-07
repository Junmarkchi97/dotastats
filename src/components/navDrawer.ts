"use client";

import { useSyncExternalStore } from "react";

// Open state of the sidebar drawer on narrow screens. The menu button lives in the
// header and the drawer is the sidebar, so both read this shared store.
let open = false;
const listeners = new Set<() => void>();

export function setDrawerOpen(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useDrawerOpen() {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
