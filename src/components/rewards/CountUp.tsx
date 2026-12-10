"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A number that rolls from its old value to its new one whenever `value` changes,
 * fast at first and settling at the end. Shows the first value as is.
 */
export function CountUp({ value, ms = 1200 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = instant ? 1 : Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 4);
      const v = Math.round(from + (value - from) * eased);
      current.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);

  return <>{shown.toLocaleString()}</>;
}
