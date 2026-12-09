"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DAILY, REWARDS, dailyAmount } from "@/lib/rewardsCatalog";
import { SteamMark } from "./AccountButton";
import { loginHref, useMe } from "./useMe";
import "./rewardsPromo.css";

const DELAY_MS = 1500;

// Lives in memory only, so every full page load (refresh) shows the modal again,
// but moving between pages inside the site doesn't bring it back once seen.
let shownThisLoad = false;

/** Days of perfect streak needed to afford `cost`. */
function daysFor(cost: number) {
  let total = 0;
  for (let day = 1; ; day++) {
    total += dailyAmount(day);
    if (total >= cost) return day;
  }
}

/**
 * Daily Rewards announcement. Shown to signed-out visitors on every page load,
 * never on the Rewards page itself, and only when rewards are enabled.
 */
export function RewardsPromo() {
  const { loaded, enabled, user } = useMe();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  const skipPage = pathname.startsWith("/rewards") || pathname.startsWith("/admin");

  useEffect(() => {
    if (!loaded || !enabled || user || skipPage || open || shownThisLoad) return;
    const t = setTimeout(() => {
      shownThisLoad = true;
      setOpen(true);
    }, DELAY_MS);
    return () => clearTimeout(t);
  }, [loaded, enabled, user, skipPage, open]);

  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  const close = () => {
    ref.current?.close();
    setOpen(false);
  };

  if (!open) return null;

  const maxDaily = dailyAmount(DAILY.MAX_BONUS_DAYS + 1);

  return (
    <dialog
      ref={ref}
      className="rwp"
      aria-labelledby="rwp-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself, outside the panel) closes it.
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="rwp__panel">
        <button className="rwp__x" onClick={close} aria-label="Close">
          ×
        </button>

        <p className="rwp__kicker">New on DOTAINFO</p>
        <h2 id="rwp-title" className="rwp__title">
          Daily Rewards
        </h2>
        <p className="rwp__lead">
          Earn real Dota 2 items just for showing up. Sign in with Steam once a day, save up your points, then trade
          them for cosmetics sent straight to your Steam inventory.
        </p>

        <ol className="rwp__steps">
          <li>
            <span className="rwp__num">1</span>
            <span>
              <b>Sign in daily</b> with Steam to claim {DAILY.BASE}–{maxDaily} points
            </span>
          </li>
          <li>
            <span className="rwp__num">2</span>
            <span>
              <b>Keep your streak</b>: every day in a row adds {DAILY.STEP} more
            </span>
          </li>
          <li>
            <span className="rwp__num">3</span>
            <span>
              <b>Redeem</b> your points for real items, free
            </span>
          </li>
        </ol>

        <ul className="rwp__tiers">
          {REWARDS.map((r) => (
            <li key={r.id} className={`rwp__tier rwp__tier--${r.rarity}`}>
              <span className="rwp__tier-rarity">{r.rarity}</span>
              <span className="rwp__tier-name">{r.name}</span>
              <span className="rwp__tier-cost">
                <span className="rwp__coin" aria-hidden />
                {r.cost.toLocaleString()}
              </span>
              <span className="rwp__tier-day">~day {daysFor(r.cost)}</span>
            </li>
          ))}
        </ul>

        <div className="rwp__actions">
          {/* A plain link: it leaves the site for Steam, so never prefetch it. */}
          <a className="btn rwp__steam" href={loginHref("/rewards")} onClick={close}>
            <SteamMark />
            <span>Sign in &amp; claim</span>
          </a>
          <Link className="rwp__more" href="/rewards" onClick={close}>
            See all rewards
          </Link>
        </div>
        <button className="rwp__later" onClick={close}>
          Maybe later
        </button>
      </div>
    </dialog>
  );
}
