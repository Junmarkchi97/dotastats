"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, GearIcon, MenuIcon, PowerIcon } from "./Icons";

const LINKS = [
  { href: "/news", label: "News" },
  { href: "/live", label: "Live" },
  { href: "/wrapped", label: "Wrapped" },
  { href: "/heroes", label: "Heroes" },
  { href: "/search", label: "Players" },
];

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <>
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`navlink${pathname?.startsWith(l.href) ? " is-active" : ""}`}
        >
          {l.label}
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

  return (
    <header className="topnav">
      <div className="topnav__tools">
        <Link href="/news" className="icon-btn" title="Latest news">
          <MenuIcon />
        </Link>
        <Link href="/wrapped" className="icon-btn" title="Wrapped">
          <GearIcon />
        </Link>
        <span className="topnav__sep" />
        <button className="icon-btn" onClick={() => router.back()} title="Back">
          <ChevronLeft />
        </button>
        <button className="icon-btn" onClick={() => router.forward()} title="Forward">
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
            <span className="currency__gem" />
            <span>
              {patch}
              <small>Patch</small>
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
