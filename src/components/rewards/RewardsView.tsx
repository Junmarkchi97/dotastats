"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { Reward } from "@/lib/rewardsCatalog";
import { SIGNIN_ENABLED } from "@/lib/site";
import { SteamMark } from "./AccountButton";
import { playCoinReward } from "./coinReward";
import { CountUp } from "./CountUp";
import { loginHref, patchUser, refreshMe, signOut, useMe } from "./useMe";

type Daily = { BASE: number; STEP: number; MAX_BONUS_DAYS: number };

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data } as { ok: boolean; data: Record<string, unknown> & { error?: string } };
}

function untilReset(now: number) {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((next.getTime() - now) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const LOGIN_ERRORS: Record<string, string> = {
  failed: "Steam sign-in didn't go through. Please try again.",
  unavailable: "Steam sign-in isn't available right now.",
};

/** ?login=failed after a Steam sign-in that didn't go through. */
function LoginError() {
  const code = useSearchParams().get("login");
  const text = code ? LOGIN_ERRORS[code] : null;
  return text ? <p className="rw-error">{text}</p> : null;
}

export function RewardsView({ rewards, daily }: { rewards: Reward[]; daily: Daily }) {
  const { loaded, enabled, user, stock, orders, history } = useMe(true);
  if (!loaded) return <div className="rw-loading panel">Loading…</div>;
  if (!enabled) return <div className="rw-note panel">Rewards are switched off right now. Check back soon.</div>;

  return (
    <>
      <Suspense>
        <LoginError />
      </Suspense>
      {user ? <DailyCard daily={daily} /> : <SignInCard />}
      {user && <TradeLink />}

      <section className="rw-section">
        <h2 className="rw-h2">Rewards</h2>
        <div className="rw-grid">
          {rewards.map((r) => (
            <RewardCard key={r.id} reward={r} left={stock?.[r.id] ?? null} />
          ))}
        </div>
      </section>

      {user && (
        <div className="rw-cols">
          <section className="rw-section">
            <h2 className="rw-h2">Your orders</h2>
            {orders?.length ? (
              <ul className="rw-list panel">
                {orders.map((o) => (
                  <li key={o.id}>
                    <span>{o.rewardName}</span>
                    <span className={`rw-status rw-status--${o.status}`}>
                      {o.status === "pending" ? "Being sent" : o.status === "sent" ? "Trade offer sent" : "Refunded"}
                    </span>
                    {o.note && <span className="rw-list__note">{o.note}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rw-empty">Nothing redeemed yet.</p>
            )}
          </section>
          <section className="rw-section">
            <h2 className="rw-h2">Points history</h2>
            {history?.length ? (
              <ul className="rw-list panel">
                {history.map((h, i) => (
                  <li key={i}>
                    <span>{h.r}</span>
                    <span className={h.d >= 0 ? "rw-plus" : "rw-minus"}>
                      {h.d >= 0 ? "+" : ""}
                      {h.d.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rw-empty">Claim your first daily reward to get started.</p>
            )}
          </section>
        </div>
      )}

      <section className="rw-section rw-rules">
        <h2 className="rw-h2">How it works</h2>
        <ul>
          <li>
            Claim {daily.BASE} points once a day. Every day in a row adds {daily.STEP} more, up to{" "}
            {daily.BASE + daily.STEP * daily.MAX_BONUS_DAYS} a day. Miss a day and the streak starts over.
          </li>
          <li>Days reset at 00:00 UTC.</li>
          <li>
            Items are sent by hand as a Steam trade offer to the link you add, usually within 48 hours. Your Steam
            account must be able to trade (no trade hold or restrictions), or the order is refunded.
          </li>
          <li>One account per person. Points have no cash value and can&apos;t be bought or transferred.</li>
        </ul>
      </section>
    </>
  );
}

function SignInCard() {
  if (!SIGNIN_ENABLED) {
    return <div className="rw-note panel">Steam sign-in is paused for now. Points you have already earned are kept.</div>;
  }
  return (
    <div className="rw-hero panel">
      <div>
        <h2>Earn points every day</h2>
        <p>Sign in through Steam. We never see your password, only your public Steam ID.</p>
      </div>
      <a className="btn rw-steam" href={loginHref("/rewards")}>
        <SteamMark />
        Sign in with Steam
      </a>
    </div>
  );
}

function DailyCard({ daily }: { daily: Daily }) {
  const { user } = useMe();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!user) return null;

  async function claim() {
    setBusy(true);
    setMsg(null);
    const { ok, data } = await post("/api/rewards/claim");
    setBusy(false);
    if (ok) {
      patchUser({ streak: data.streak as number, claimedToday: true });
      setMsg(`+${data.amount} points!`);
      // Points land with the coin, so the header starts counting up as it arrives.
      await playCoinReward(data.amount as number);
      patchUser({ points: data.points as number });
      refreshMe(true);
    } else {
      setMsg(data.error ?? "Something went wrong.");
      refreshMe(true);
    }
  }

  const days = Array.from({ length: daily.MAX_BONUS_DAYS + 1 }, (_, i) => i + 1);
  // Where today sits on the streak track (the last day repeats once the bonus is maxed).
  const pos = Math.min(user.claimedToday ? user.streak : user.streak + 1, days.length);

  return (
    <div className="rw-hero panel">
      <div className="rw-who">
        {user.avatar ? (
          <Image className="rw-who__avatar" src={user.avatar} alt="" width={64} height={64} />
        ) : (
          <span className="rw-who__avatar">{user.name[0]?.toUpperCase()}</span>
        )}
        <div>
          <div className="rw-who__name">{user.name}</div>
          <div className="rw-balance">
            <span className="acct__coin" aria-hidden />
            <CountUp value={user.points} /> <small>points</small>
          </div>
          <button className="rw-link" onClick={() => signOut()}>
            Sign out
          </button>
        </div>
      </div>

      <div className="rw-daily">
        <ol className="rw-streak" aria-label="Streak">
          {days.map((d) => {
            const done = user.claimedToday ? d <= pos : d < pos;
            const isToday = !user.claimedToday && d === pos;
            return (
              <li key={d} className={`${done ? "is-done" : ""} ${isToday ? "is-today" : ""}`}>
                <span>Day {d}{d === days.length ? "+" : ""}</span>
                <b>{daily.BASE + (d - 1) * daily.STEP}</b>
              </li>
            );
          })}
        </ol>
        {user.claimedToday ? (
          <p className="rw-claimed">
            Claimed today. Next reward (+{user.nextClaimAmount}) in {untilReset(now)}.
          </p>
        ) : (
          <button className="btn btn--play rw-claim" onClick={claim} disabled={busy}>
            {busy ? "Claiming…" : `Claim +${user.nextClaimAmount}`}
          </button>
        )}
        {msg && <p className="rw-msg">{msg}</p>}
      </div>
    </div>
  );
}

function TradeLink() {
  const { user } = useMe();
  const [value, setValue] = useState(user?.tradeUrl ?? "");
  const [editing, setEditing] = useState(!user?.tradeUrl);
  const [msg, setMsg] = useState<string | null>(null);
  if (!user) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { ok, data } = await post("/api/rewards/trade-url", { tradeUrl: value });
    if (ok) {
      patchUser({ tradeUrl: data.tradeUrl as string });
      setEditing(false);
      setMsg(null);
    } else setMsg(data.error ?? "Couldn't save that link.");
  }

  return (
    <section className="rw-trade panel">
      <div>
        <h2 className="rw-h3">Steam trade link</h2>
        <p>
          Where we send your items.{" "}
          <a
            href={`https://steamcommunity.com/profiles/${user.steam64}/tradeoffers/privacy#trade_offer_access_url`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Find yours on Steam
          </a>
          .
        </p>
      </div>
      {editing ? (
        <form className="rw-trade__form" onSubmit={save}>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="https://steamcommunity.com/tradeoffer/new/?partner=…&token=…"
            spellCheck={false}
            required
          />
          <button className="btn btn--ghost">Save</button>
        </form>
      ) : (
        <div className="rw-trade__form">
          <code className="rw-trade__url">{user.tradeUrl}</code>
          <button className="btn btn--ghost" onClick={() => setEditing(true)}>
            Change
          </button>
        </div>
      )}
      {msg && <p className="rw-error">{msg}</p>}
    </section>
  );
}

function RewardCard({ reward, left }: { reward: Reward; left: number | null }) {
  const { user } = useMe();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const soldOut = left === 0;
  const affordable = (user?.points ?? 0) >= reward.cost;

  async function redeem() {
    if (!confirm(`Spend ${reward.cost.toLocaleString()} points on ${reward.name}?`)) return;
    setBusy(true);
    setMsg(null);
    const { ok, data } = await post("/api/rewards/redeem", { rewardId: reward.id });
    setBusy(false);
    if (ok) {
      patchUser({ points: data.points as number });
      setMsg("Redeemed! Watch for a Steam trade offer.");
    } else setMsg(data.error ?? "Something went wrong.");
    refreshMe(true);
  }

  const progress = user ? Math.min(1, user.points / reward.cost) : 0;

  return (
    <article className={`rw-card panel rw-card--${reward.rarity}`}>
      <div className="rw-card__rarity">{reward.rarity}</div>
      <h3>{reward.name}</h3>
      <p>{reward.description}</p>
      <div className="rw-card__foot">
        <span className="rw-cost">
          <span className="acct__coin" aria-hidden />
          {reward.cost.toLocaleString()}
        </span>
        <span className="rw-left">{left === null ? "" : soldOut ? "Out of stock" : `${left} left`}</span>
      </div>
      {user && !affordable && !soldOut && (
        <div className="rw-progress" aria-label={`${Math.round(progress * 100)}% of the way`}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      {user ? (
        <button
          className="btn btn--ghost rw-card__btn"
          disabled={busy || soldOut || !affordable || !user.tradeUrl}
          onClick={redeem}
          title={!user.tradeUrl ? "Add your Steam trade link first" : undefined}
        >
          {soldOut ? "Sold out" : !affordable ? `${(reward.cost - user.points).toLocaleString()} to go` : busy ? "Redeeming…" : "Redeem"}
        </button>
      ) : SIGNIN_ENABLED ? (
        <a className="btn btn--ghost rw-card__btn" href={loginHref("/rewards")}>
          Sign in to redeem
        </a>
      ) : null}
      {msg && <p className="rw-msg">{msg}</p>}
    </article>
  );
}
