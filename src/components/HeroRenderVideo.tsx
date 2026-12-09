"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Valve's animated hero render (webm with alpha), laid over the still render.
 * The ~5 MB clip starts loading only after the page has loaded and fades in once it
 * can play, so the still stays the fast first paint. Skipped for reduced motion
 * and data saver; if it fails, the still simply stays.
 */
export function HeroRenderVideo({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData) return;

    const start = () => {
      video.src = src;
      video.play().catch(() => {});
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, [src]);

  return (
    <video
      ref={ref}
      className={className}
      data-ready={ready || undefined}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      onPlaying={() => setReady(true)}
    />
  );
}
