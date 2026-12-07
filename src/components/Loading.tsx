import { ViewTransition } from "react";

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    // Fades out quickly when the real content arrives (paired with <Reveal>).
    <ViewTransition exit="loading-out" default="none">
      <div className="loading">
        <div className="spinner" />
        {label}
      </div>
    </ViewTransition>
  );
}
