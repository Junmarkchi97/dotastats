"use client";

import { useEffect } from "react";

const LOOPS = new Set(["skel-shimmer", "skel-pulse", "spin", "loading-dots", "hpop-spin"]);

/**
 * Keeps looping loading animations on one shared clock. When a placeholder is replaced
 * by another (page skeleton, then a tab or panel skeleton), the new one carries on from
 * the same point instead of visibly starting over.
 */
export function LoopSync() {
  useEffect(() => {
    const origin = new Map<string, CSSNumberish>();
    const align = (animations: Animation[]) => {
      for (const a of animations) {
        if (!(a instanceof CSSAnimation) || !LOOPS.has(a.animationName) || a.startTime === null) continue;
        const start = origin.get(a.animationName);
        if (start === undefined) origin.set(a.animationName, a.startTime);
        else if (a.startTime !== start) a.startTime = start;
      }
    };
    const onStart = (e: AnimationEvent) => {
      if (LOOPS.has(e.animationName)) align((e.target as Element).getAnimations({ subtree: true }));
    };
    // Placeholders already on screen set the clock, so they don't jump.
    align(document.getAnimations());
    document.addEventListener("animationstart", onStart);
    return () => document.removeEventListener("animationstart", onStart);
  }, []);
  return null;
}
