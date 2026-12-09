"use client";

import { useCallback, useEffect, useState } from "react";
import { loginHref, useMe } from "./useMe";

type Order = {
  id: string;
  steam64: string;
  player: string;
  rewardName: string;
  cost: number;
  tradeUrl: string;
  status: "pending" | "sent" | "rejected";
  created: number;
  updated: number | null;
  note: string;
};

const fmt = (ms: number) => new Date(ms).toLocaleString();

async function fetchOrders(): Promise<{ pending: Order[]; done: Order[] } | { error: string }> {
  const res = await fetch("/api/admin/orders", { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  return res.ok ? body : { error: body.error ?? "Couldn't load orders." };
}

export function AdminOrders() {
  const { loaded, user } = useMe();
  const [data, setData] = useState<{ pending: Order[]; done: Order[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetchOrders().then((r) => {
        if ("error" in r) setError(r.error);
        else setData(r);
      }),
    [],
  );

  useEffect(() => {
    if (!user?.admin) return;
    let live = true;
    fetchOrders().then((r) => {
      if (!live) return;
      if ("error" in r) setError(r.error);
      else setData(r);
    });
    return () => {
      live = false;
    };
  }, [user?.admin]);

  if (!loaded) return <div className="rw-loading panel">Loading…</div>;
  if (!user)
    return (
      <p className="rw-note panel">
        <a href={loginHref("/admin/rewards")}>Sign in with Steam</a> as an admin.
      </p>
    );
  if (!user.admin) return <p className="rw-note panel">This account isn&apos;t an admin. Add its SteamID64 ({user.steam64}) to ADMIN_STEAM_IDS.</p>;

  async function act(o: Order, status: "sent" | "rejected") {
    const note = status === "rejected" ? prompt("Reason shown to the player (optional):") ?? "" : "";
    if (status === "rejected" && !confirm(`Reject and refund ${o.cost} points to ${o.player}?`)) return;
    const res = await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: o.id, status, note }),
    });
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? "Failed");
    load();
  }

  return (
    <>
      {error && <p className="rw-error">{error}</p>}
      <section className="rw-section">
        <h2 className="rw-h2">Waiting to send ({data?.pending.length ?? "…"})</h2>
        <div className="rw-table panel">
          {data?.pending.length === 0 && <p className="rw-empty">Nothing to send.</p>}
          {data?.pending.map((o) => (
            <div key={o.id} className="rw-row">
              <div>
                <b>{o.rewardName}</b> · {o.cost} pts
                <div className="rw-sub">
                  <a href={`https://steamcommunity.com/profiles/${o.steam64}`} target="_blank" rel="noopener noreferrer">
                    {o.player}
                  </a>{" "}
                  · {fmt(o.created)}
                </div>
              </div>
              <div className="rw-row__actions">
                <a className="btn btn--ghost" href={o.tradeUrl} target="_blank" rel="noopener noreferrer">
                  Open trade
                </a>
                <button className="btn btn--ghost" onClick={() => act(o, "sent")}>
                  Mark sent
                </button>
                <button className="btn btn--danger" onClick={() => act(o, "rejected")}>
                  Refund
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="rw-section">
        <h2 className="rw-h2">Recently handled</h2>
        <div className="rw-table panel">
          {data?.done.length === 0 && <p className="rw-empty">None yet.</p>}
          {data?.done.map((o) => (
            <div key={o.id} className="rw-row">
              <div>
                <b>{o.rewardName}</b> · {o.player}
                <div className="rw-sub">
                  {o.updated ? fmt(o.updated) : ""} {o.note && `· ${o.note}`}
                </div>
              </div>
              <span className={`rw-status rw-status--${o.status}`}>{o.status}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
