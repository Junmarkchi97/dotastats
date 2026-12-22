"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SIGNIN_ENABLED } from "@/lib/site";
import { CountUp } from "./CountUp";
import { loginHref, signOut, useMe } from "./useMe";

/** Header corner: "Sign in with Steam", or the signed-in player's points and menu. */
export function AccountButton() {
  const { loaded, enabled, user } = useMe();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!loaded || !enabled || (!user && !SIGNIN_ENABLED)) return <div className="acct" aria-hidden />;

  if (!user) {
    return (
      <div className="acct">
        {/* A plain link, not <Link>: it leaves the site for Steam, so never prefetch it. */}
        <a className="acct__signin" href={loginHref()}>
          <SteamMark />
          <span>Sign in</span>
        </a>
      </div>
    );
  }

  const ready = !user.claimedToday;

  return (
    <div className="acct" ref={ref}>
      <button
        className={`acct__chip${ready ? " is-ready" : ""}${open ? " is-open" : ""}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={ready ? "Daily reward ready" : "Your points"}
      >
        <span className="acct__pts">
          <span className="acct__coin" aria-hidden />
          <span className="acct__num">
            <CountUp value={user.points} />
          </span>
          <span className="acct__unit">pts</span>
        </span>
        <span className="acct__frame">
          {user.avatar ? (
            <Image className="acct__avatar" src={user.avatar} alt="" width={32} height={32} />
          ) : (
            <span className="acct__avatar">{user.name[0]?.toUpperCase()}</span>
          )}
          {ready && <span className="acct__badge" aria-label="Daily reward ready" />}
        </span>
      </button>

      {open && (
        <div className="acct__menu" role="menu">
          <div className="acct__menu-head">
            <span className="acct__menu-name">{user.name}</span>
            <span className="acct__menu-streak">
              {user.streak > 0 ? `${user.streak}-day streak` : "No streak yet"}
            </span>
          </div>
          <Link
            href="/rewards"
            role="menuitem"
            className={`acct__item${ready ? " acct__item--claim" : ""}`}
            onClick={() => setOpen(false)}
          >
            {ready ? `Claim +${user.nextClaimAmount} today` : "Rewards"}
          </Link>
          {user.admin && (
            <Link href="/admin/rewards" role="menuitem" className="acct__item" onClick={() => setOpen(false)}>
              Reward orders
            </Link>
          )}
          <button
            role="menuitem"
            className="acct__item acct__item--muted"
            onClick={() => {
              setOpen(false);
              signOut();
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function SteamMark() {
  return (
    <svg className="steam-mark" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-9.96 9.2l5.36 2.21a2.8 2.8 0 0 1 1.6-.5l2.4-3.47v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.42 2.44v.13a2.84 2.84 0 0 1-5.63.56L2.2 14.9A10 10 0 1 0 12 2Zm-4.73 15.2-1.23-.51a2.13 2.13 0 1 0 1.17-2.92l1.27.53a1.57 1.57 0 1 1-1.21 2.9Zm9.5-7.83a2.53 2.53 0 1 0-2.53 2.52 2.53 2.53 0 0 0 2.53-2.52Zm-4.42 0a1.9 1.9 0 1 1 1.9 1.9 1.9 1.9 0 0 1-1.9-1.9Z"
      />
    </svg>
  );
}
