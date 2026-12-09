"use client";

import Image from "next/image";
import Link from "next/link";
import { loginHref, useMe } from "./useMe";

/** Header corner: "Sign in with Steam", or the signed-in player's points. */
export function AccountButton() {
  const { loaded, enabled, user } = useMe();
  if (!loaded || !enabled) return <div className="acct" aria-hidden />;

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

  return (
    <div className="acct">
      <Link className="acct__me" href="/rewards" title="Your points">
        <span className="acct__pts">
          <span className="acct__coin" aria-hidden />
          {user.points.toLocaleString()}
          {!user.claimedToday && <span className="acct__dot" title="Daily reward ready" />}
        </span>
        {user.avatar ? (
          <Image className="acct__avatar" src={user.avatar} alt="" width={34} height={34} />
        ) : (
          <span className="acct__avatar">{user.name[0]?.toUpperCase()}</span>
        )}
      </Link>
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
