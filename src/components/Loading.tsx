import { ViewTransition } from "react";

/** `continued`: this replaces a <Loading> already on screen, so it shouldn't fade in again. */
export function Loading({ label = "Loading", continued = false }: { label?: string; continued?: boolean }) {
  return (
    // Fades out quickly when the real content arrives (paired with <Reveal>).
    <ViewTransition exit="loading-out" default="none">
      <div className={`loading${continued ? " loading--continued" : ""}`} role="status" aria-live="polite">
        <div className="spinner" aria-hidden />
        <span className="loading__label">
          {label}
          <span className="loading__dots" aria-hidden />
        </span>
      </div>
    </ViewTransition>
  );
}

/** Inline spinner for buttons. */
export function Spinner() {
  return <span className="spinner spinner--sm" aria-hidden />;
}
