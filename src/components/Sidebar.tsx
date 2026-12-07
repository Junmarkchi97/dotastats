"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { heroCrop } from "@/lib/dota";
import { removeRecent, useRecents } from "@/lib/recents";
import { PlusIcon, SearchIcon } from "./Icons";
import { setDrawerOpen, useDrawerOpen } from "./navDrawer";
import { RankMedal } from "./RankMedal";
import { NAV_LINKS } from "./TopNav";
import { useLookup } from "./useLookup";

/** Page links at the top of the drawer, shown only on narrow screens where the header has no room for them. */
function DrawerNav({ pathname }: { pathname: string | null }) {
  return (
    <nav className="drawer-nav" aria-label="Pages">
      {NAV_LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`drawer-nav__link${pathname?.startsWith(l.href) ? " is-active" : ""}`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

function ActiveDrawerNav() {
  const pathname = usePathname();
  // Any navigation, including a player lookup from the drawer's search box, closes it.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);
  return <DrawerNav pathname={pathname} />;
}

function Group({
  title,
  count,
  children,
  defaultOpen = true,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={open ? "group" : "group group--closed"}>
      <button className="group__head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="group__caret" />
        {title}
        {count !== undefined && <span className="count">({count})</span>}
      </button>
      {open && children}
    </div>
  );
}

export function Avatar({ src, name, size }: { src: string | null; name: string; size?: "sm" | "lg" }) {
  const cls = `avatar${size ? ` avatar--${size}` : ""}`;
  const px = size === "lg" ? 84 : size === "sm" ? 36 : 44;
  if (src) return <Image className={cls} src={src} alt="" width={px} height={px} />;
  return <span className={cls}>{name ? name[0]?.toUpperCase() : "?"}</span>;
}

export function Sidebar() {
  const recents = useRecents();
  const [q, setQ] = useState("");
  const { go, error } = useLookup();
  const me = recents[0];
  const open = useDrawerOpen();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
    <div
      className={`drawer-backdrop${open ? " is-open" : ""}`}
      onClick={() => setDrawerOpen(false)}
      aria-hidden
    />
    <aside
      id="site-sidebar"
      className={`sidebar${open ? " sidebar--open" : ""}`}
      onClick={(e) => {
        // Close after following a link, even one to the current page. The remove
        // buttons on recent lookups cancel their link click, so they keep it open.
        if (!e.defaultPrevented && (e.target as Element).closest("a")) setDrawerOpen(false);
      }}
    >
      <div className="sidebar__inner">
        <Suspense fallback={<DrawerNav pathname={null} />}>
          <ActiveDrawerNav />
        </Suspense>
        <Link href={me ? `/wrapped/${me.accountId}` : "/wrapped"} className="me-card">
          <Avatar src={me?.avatar ?? null} name={me?.name ?? "?"} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="me-card__name">{me ? me.name : "Not linked"}</div>
            {(() => {
              const status = me
                ? me.topHeroName
                  ? `${me.games ?? 0} games · mostly ${me.topHeroName}`
                  : "Wrapped ready"
                : "Look up a player to begin";
              return (
                <div className="me-card__status" title={status}>
                  {status}
                </div>
              );
            })()}
          </div>
          {me?.rankTier ? (
            <RankMedal rankTier={me.rankTier} leaderboardRank={me.leaderboardRank} size={96} />
          ) : null}
        </Link>

        <div className="showcase">
          <Image src={heroCrop(me?.topHero ?? "lina")} alt="" fill sizes="280px" quality={90} preload />
          <span className="showcase__label caps">{me?.topHeroName ?? "Hero showcase"}</span>
        </div>

        <form
          className="side-search"
          onSubmit={(e) => {
            e.preventDefault();
            go(q);
          }}
        >
          <div className="field">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search players"
              aria-label="Search players"
            />
            <button type="submit" aria-label="Search">
              <SearchIcon />
            </button>
          </div>
        </form>
        {error && <div className="side-note red">{error}</div>}

        <div className="side-scroll scroll-slim">
          <Group title="Recent lookups" count={recents.length}>
            {recents.length === 0 && (
              <div className="side-note">Players you open will show up here.</div>
            )}
            {recents.map((r) => (
              <Link key={r.accountId} href={`/wrapped/${r.accountId}`} className="friend">
                <Avatar src={r.avatar} name={r.name} size="sm" />
                <div className="friend__body">
                  <div className="friend__name">{r.name}</div>
                  <div className="friend__sub green">
                    {r.topHeroName ? `Top hero: ${r.topHeroName}` : "View Wrapped"}
                  </div>
                </div>
                <button
                  className="icon-btn"
                  style={{ marginLeft: "auto", width: 24, height: 24, fontSize: 16 }}
                  title="Remove"
                  onClick={(e) => {
                    e.preventDefault();
                    removeRecent(r.accountId);
                  }}
                >
                  ×
                </button>
              </Link>
            ))}
          </Group>

          <Group title="Finding your ID" defaultOpen={recents.length === 0}>
            <div className="side-note">
              Open your profile in the game and copy your <b>Friend ID</b>, or paste your{" "}
              <b>Steam profile link</b>.
            </div>
            <div className="side-note">
              In the game, turn on <b>Expose Public Match Data</b> under Settings → Options → Social.
              Otherwise your matches stay hidden.
            </div>
          </Group>

          <Group title="Links" defaultOpen={false}>
            <Link href="/news" className="friend">
              <div className="friend__body">
                <div className="friend__name">Patch notes & news</div>
                <div className="friend__sub gold">Official announcements</div>
              </div>
            </Link>
            <Link href="/heroes" className="friend">
              <div className="friend__body">
                <div className="friend__name">Hero roster</div>
                <div className="friend__sub gold">Every hero by attribute</div>
              </div>
            </Link>
          </Group>
        </div>

        <div className="party">
          <div className="party__head">
            <span>
              Party <b>{Math.min(recents.length, 5)}/5</b>
            </span>
            <Link href="/search">Find players</Link>
          </div>
          <div className="party__slots">
            {Array.from({ length: 5 }, (_, i) => {
              const r = recents[i];
              return r ? (
                <Link
                  key={r.accountId}
                  href={`/wrapped/${r.accountId}`}
                  className={`party__slot${i === 0 ? " party__slot--me" : ""}`}
                  title={i === 0 ? `${r.name} (you)` : r.name}
                  aria-label={`${r.name}'s Wrapped`}
                >
                  {r.avatar ? (
                    <Image src={r.avatar} alt="" width={64} height={64} />
                  ) : (
                    <span className="party__initial">{r.name[0]?.toUpperCase() ?? "?"}</span>
                  )}
                  {r.rankTier ? (
                    <span className="party__rank">
                      <RankMedal rankTier={r.rankTier} size={22} />
                    </span>
                  ) : null}
                  {i === 0 && <span className="party__you">You</span>}
                </Link>
              ) : (
                <Link
                  key={`empty-${i}`}
                  href="/wrapped"
                  className="party__slot party__slot--empty"
                  title="Look up a player"
                  aria-label="Look up a player"
                >
                  <PlusIcon />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
    </>
  );
}
