import { ViewTransition } from "react";

/**
 * Wraps a page's content so link navigations fade the old page out and lift the
 * new one in (browser View Transitions; no JS animation runs). Put it in each
 * page, not the layout: layouts persist, so enter/exit would never fire there.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      {children}
    </ViewTransition>
  );
}

/** Content that streams in behind a Suspense fallback rises into place. */
export function Reveal({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="reveal" default="none">
      {children}
    </ViewTransition>
  );
}
