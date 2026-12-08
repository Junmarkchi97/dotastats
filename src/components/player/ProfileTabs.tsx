"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PlayerTabSkeleton } from "@/components/Skeletons";

/**
 * The profile's tab bar and the active tab's content. The server renders each
 * tab, which takes a moment, so a click highlights the new tab at once and
 * shows a skeleton in place of the old content until the new one arrives.
 */
export function ProfileTabs<T extends string>({
  accountId,
  tabs,
  active,
  children,
}: {
  accountId: number;
  tabs: Record<T, string>;
  active: T;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [clicked, setClicked] = useState<T | null>(null);
  // Once the navigation lands, the server's `active` takes over again.
  const shown = pending && clicked ? clicked : active;

  const href = (t: T) => `/players/${accountId}${t === "overview" ? "" : `?tab=${t}`}`;

  return (
    <>
      <nav className="pp-tabs" aria-label="Profile sections">
        {(Object.keys(tabs) as T[]).map((t) => (
          <Link
            key={t}
            href={href(t)}
            scroll={false}
            className={t === shown ? "is-active" : ""}
            aria-current={t === shown ? "page" : undefined}
            onClick={(e) => {
              // Let new-tab / new-window clicks behave like normal links.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              if (t === shown) return;
              setClicked(t);
              start(() => router.push(href(t), { scroll: false }));
            }}
          >
            {tabs[t]}
          </Link>
        ))}
      </nav>
      {shown !== active ? <PlayerTabSkeleton /> : children}
    </>
  );
}
