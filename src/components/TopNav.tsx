"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, CloseIcon, MenuIcon, PowerIcon } from "./Icons";
import { setDrawerOpen, useDrawerOpen } from "./navDrawer";

export const NAV_LINKS = [
  { href: "/news", label: "News" },
  { href: "/live", label: "Live" },
  { href: "/wrapped", label: "Wrapped" },
  { href: "/heroes", label: "Heroes" },
  { href: "/search", label: "Players" },
  { href: "/leaderboard", label: "Leaderboard" },
];

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <>
      {NAV_LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`navlink${pathname?.startsWith(l.href) ? " is-active" : ""}`}
        >
          <span className="navlink__slab" aria-hidden />
          <span className="navlink__text">{l.label}</span>
        </Link>
      ))}
    </>
  );
}

function ActiveNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export function TopNav({ patch }: { patch: string | null }) {
  const router = useRouter();
  const drawerOpen = useDrawerOpen();

  return (
    <header className="topnav">
      {/* Narrow screens only: opens the sidebar, which carries the page links there */}
      <button
        className="icon-btn topnav__menu"
        onClick={() => setDrawerOpen(!drawerOpen)}
        aria-expanded={drawerOpen}
        aria-controls="site-sidebar"
        aria-label={drawerOpen ? "Close menu" : "Open menu"}
      >
        {drawerOpen ? <CloseIcon /> : <MenuIcon />}
      </button>
      <div className="topnav__tools">
        <button className="icon-btn icon-btn--nav" onClick={() => router.back()} title="Back">
          <ChevronLeft />
        </button>
        <button className="icon-btn icon-btn--nav" onClick={() => router.forward()} title="Forward">
          <ChevronRight />
        </button>
      </div>

      <Link href="/" className="emblem" title="Home">
        {/* Official Dota 2 symbol (Steam CDN), used as a stencil and filled with a fire gradient */}
        <span className="emblem__glow" aria-hidden>
          <span className="emblem__logo" />
        </span>
        <span className="emblem__spark" />
        <span className="emblem__spark" />
        <span className="emblem__spark" />
      </Link>

      <nav className="topnav__links">
        <Suspense fallback={<NavLinks pathname={null} />}>
          <ActiveNavLinks />
        </Suspense>
      </nav>

      <div className="topnav__right">
        {patch && (
          <Link href="/news?tab=patches" className="currency" title="Current gameplay patch">
            <span className="currency__gem" aria-hidden />
            <span className="currency__text">
              <small>Patch</small>
              <b>{patch}</b>
            </span>
          </Link>
        )}
        <a
          className="power-btn"
          href="https://store.steampowered.com/app/570"
          target="_blank"
          rel="noreferrer"
          title="Play the game on Steam"
        >
          <PowerIcon />
        </a>
      </div>
    </header>
  );
}
