"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ATTR_LABEL, STEAM_CDN, attrIcon, heroImage } from "@/lib/dota";
import type { HeroCard, HeroCardAbility, HeroCardUpgrade } from "@/lib/heroCard";
import "./heroPopover.css";

/*
 * One popover for the whole site. Any element with `data-hero="<short>"` (HeroImg
 * adds it) opens it on hover, keyboard focus, or a first tap on touch screens.
 * Listening on the document means server components need no client wrapper.
 */

const OPEN_DELAY = 220;
const CLOSE_DELAY = 160;
const GAP = 10;
const MARGIN = 8;

const abilityIcon = (key: string) => `${STEAM_CDN}/apps/dota2/images/dota_react/abilities/${key}.png`;
const SCEPTER_ICON = `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/stats/aghs_scepter.png`;
const SHARD_ICON = `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/stats/aghs_shard.png`;
const INNATE_ICON = `${STEAM_CDN}/apps/dota2/images/dota_react/icons/innate_icon.png`;

type Load = { status: "loading" } | { status: "error" } | { status: "ok"; card: HeroCard };

// Shared across opens: each hero is fetched once per page session.
const requests = new Map<string, Promise<HeroCard>>();
function loadCard(short: string) {
  let p = requests.get(short);
  if (!p) {
    p = fetch(`/api/hero/${encodeURIComponent(short)}`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<HeroCard>;
    });
    // Let a failed request be retried on the next open.
    p.catch(() => requests.delete(short));
    requests.set(short, p);
  }
  return p;
}

/** Place beside the icon (right, else left), else below/above; always inside the viewport. */
function place(el: HTMLElement, anchor: Element) {
  const r = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

  let left: number;
  let top: number;
  if (r.right + GAP + w <= vw - MARGIN) {
    left = r.right + GAP;
    top = clamp(r.top - 12, MARGIN, vh - h - MARGIN);
  } else if (r.left - GAP - w >= MARGIN) {
    left = r.left - GAP - w;
    top = clamp(r.top - 12, MARGIN, vh - h - MARGIN);
  } else {
    left = clamp(r.left + r.width / 2 - w / 2, MARGIN, vw - w - MARGIN);
    const below = r.bottom + GAP;
    top = below + h <= vh - MARGIN || r.top - GAP - h < MARGIN ? below : r.top - GAP - h;
    top = clamp(top, MARGIN, Math.max(MARGIN, vh - h - MARGIN));
  }
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.visibility = "visible";
}

function heroAnchor(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest("[data-hero]") ?? null;
}

export function HeroPopoverRoot() {
  const [open, setOpen] = useState<{ short: string; anchor: Element } | null>(null);
  const [loads, setLoads] = useState<Record<string, Load>>({});
  const popRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const timer = useRef<number | undefined>(undefined);
  const lastPointer = useRef<string>("mouse");

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const show = useCallback((anchor: Element) => {
    const short = anchor.getAttribute("data-hero");
    if (!short) return;
    window.clearTimeout(timer.current);
    setOpen({ short, anchor });
    setLoads((l) => (l[short]?.status === "ok" || l[short]?.status === "loading" ? l : { ...l, [short]: { status: "loading" } }));
    loadCard(short).then(
      (card) => setLoads((l) => ({ ...l, [short]: { status: "ok", card } })),
      () => setLoads((l) => ({ ...l, [short]: { status: "error" } })),
    );
  }, []);

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    setOpen(null);
  }, []);

  const scheduleClose = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(null), CLOSE_DELAY);
  }, []);

  useEffect(() => {
    const inPopover = (t: EventTarget | null) => t instanceof Node && !!popRef.current?.contains(t);

    const onPointerDown = (e: PointerEvent) => {
      lastPointer.current = e.pointerType;
      // A tap or click anywhere outside the open popover and its anchor closes it.
      const cur = openRef.current;
      if (cur && !inPopover(e.target) && heroAnchor(e.target) !== cur.anchor) hide();
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (inPopover(e.target)) {
        window.clearTimeout(timer.current);
        return;
      }
      const anchor = heroAnchor(e.target);
      const cur = openRef.current;
      if (!anchor) {
        // The mouse moved on (e.g. past a popover opened from the keyboard).
        if (cur) scheduleClose();
        return;
      }
      if (cur?.anchor === anchor) {
        window.clearTimeout(timer.current);
        return;
      }
      window.clearTimeout(timer.current);
      // Moving between icons while one is open swaps right away.
      timer.current = window.setTimeout(() => show(anchor), cur ? 60 : OPEN_DELAY);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const from = heroAnchor(e.target) ?? (inPopover(e.target) ? popRef.current : null);
      if (!from) return;
      const to = e.relatedTarget;
      if (to instanceof Node && (from.contains(to) || inPopover(to))) return;
      if (openRef.current) scheduleClose();
      else window.clearTimeout(timer.current);
    };

    // Touch: the first tap on an icon opens the popover instead of following its link;
    // a second tap on the same icon goes through.
    const onClick = (e: MouseEvent) => {
      if (lastPointer.current !== "touch") return;
      const anchor = heroAnchor(e.target);
      if (!anchor || openRef.current?.anchor === anchor) return;
      e.preventDefault();
      e.stopPropagation();
      show(anchor);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (inPopover(e.target)) return;
      const t = e.target;
      const anchor = heroAnchor(t) ?? (t instanceof Element ? t.querySelector("[data-hero]") : null);
      const visible = t instanceof Element && t.matches(":focus-visible");
      if (anchor && visible) show(anchor);
      // Keyboard focus moved on to something else.
      else if (visible && openRef.current) hide();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openRef.current) hide();
    };

    // Follow the icon while the page scrolls (focusing an icon can scroll it into
    // view); close once the icon has left the screen.
    const onScroll = (e: Event) => {
      const cur = openRef.current;
      if (!cur || inPopover(e.target) || !popRef.current) return;
      const r = cur.anchor.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) hide();
      else place(popRef.current, cur.anchor);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("click", onClick, true);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", hide);
      window.clearTimeout(timer.current);
    };
  }, [show, hide, scheduleClose]);

  // Client navigation can remove the anchor; don't leave the popover floating.
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      if (!open.anchor.isConnected) hide();
    }, 500);
    return () => window.clearInterval(id);
  }, [open, hide]);

  const load = open ? loads[open.short] : undefined;

  useLayoutEffect(() => {
    if (open && popRef.current) place(popRef.current, open.anchor);
  }, [open, load]);

  if (!open) return null;

  return createPortal(
    <div
      ref={popRef}
      className="hpop"
      role="dialog"
      aria-label={load?.status === "ok" ? `${load.card.name} details` : "Hero details"}
      style={{ visibility: "hidden" }}
    >
      {load?.status === "ok" ? (
        <Card card={load.card} />
      ) : load?.status === "error" ? (
        <div className="hpop__state">Couldn&apos;t load this hero. Hover again to retry.</div>
      ) : (
        <div className="hpop__state">
          <span className="hpop__spinner" aria-hidden /> Loading hero…
        </div>
      )}
    </div>,
    document.body,
  );
}

function Card({ card }: { card: HeroCard }) {
  const s = card.stats;
  const primary = card.attr;
  const attrs = [
    { key: "str" as const, label: "STR", base: s.str, gain: s.strGain },
    { key: "agi" as const, label: "AGI", base: s.agi, gain: s.agiGain },
    { key: "int" as const, label: "INT", base: s.int, gain: s.intGain },
  ];
  const main = card.abilities.filter((a) => !a.secondary);
  const extra = card.abilities.filter((a) => a.secondary);

  return (
    <>
      <header className="hpop__head">
        <img className="hpop__portrait" src={heroImage(card.short)} alt="" width={96} height={54} />
        <div className="hpop__title">
          <h3>{card.name}</h3>
          <div className="hpop__sub">
            <img src={attrIcon(card.attr)} alt="" width={16} height={16} />
            <span>{ATTR_LABEL[card.attr]}</span>
            <span className="hpop__dot">·</span>
            <span>{card.attackType}</span>
          </div>
          {card.roles.length > 0 && <div className="hpop__roles">{card.roles.join(" · ")}</div>}
        </div>
      </header>

      <div className="hpop__attrs">
        {attrs.map((a) => (
          <div key={a.key} className={`hpop__attr hpop__attr--${a.key}${primary === a.key ? " is-primary" : ""}`}>
            <img src={attrIcon(a.key)} alt={a.label} width={18} height={18} />
            <b>{a.base}</b>
            <small>+{a.gain.toFixed(1)}</small>
          </div>
        ))}
      </div>

      <dl className="hpop__stats">
        <Stat k="Health" v={s.health} />
        <Stat k="Mana" v={s.mana} />
        <Stat k="Damage" v={`${s.attackMin}–${s.attackMax}`} />
        <Stat k="Armor" v={s.armor.toFixed(1)} />
        <Stat k="Move speed" v={s.moveSpeed} />
        <Stat k="Attack range" v={s.attackRange} />
      </dl>

      <ul className="hpop__abilities">
        {main.map((a) => (
          <AbilityRow key={a.key} a={a} />
        ))}
        {extra.map((a) => (
          <AbilityRow key={a.key} a={a} />
        ))}
      </ul>

      {(card.scepter || card.shard) && (
        <div className="hpop__aghs">
          {card.scepter && <Upgrade kind="scepter" u={card.scepter} />}
          {card.shard && <Upgrade kind="shard" u={card.shard} />}
        </div>
      )}
    </>
  );
}

function Stat({ k, v }: { k: string; v: string | number }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function AbilityRow({ a }: { a: HeroCardAbility }) {
  return (
    <li className={"hpop__ability" + (a.innate ? " is-innate" : "") + (a.secondary ? " is-secondary" : "")}>
      <span className="hpop__aicon">
        <img
          src={abilityIcon(a.key)}
          alt=""
          width={36}
          height={36}
          loading="lazy"
          onError={(e) => {
            // Some innate and helper abilities have no icon of their own.
            const img = e.currentTarget;
            if (!img.dataset.fallback) {
              img.dataset.fallback = "1";
              img.src = INNATE_ICON;
            }
          }}
        />
      </span>
      <div className="hpop__abody">
        <div className="hpop__aname">
          <b>{a.name}</b>
          {a.innate && <span className="hpop__tag">Innate</span>}
          {a.secondary && <span className="hpop__tag hpop__tag--dim">Upgrade / alt</span>}
          {a.scepter && <img src={SCEPTER_ICON} alt="Upgraded by Aghanim's Scepter" title="Aghanim's Scepter" width={16} height={16} />}
          {a.shard && <img src={SHARD_ICON} alt="Upgraded by Aghanim's Shard" title="Aghanim's Shard" width={16} height={12} />}
        </div>
        <p>{a.desc}</p>
        {(a.cooldown || a.manaCost) && (
          <div className="hpop__ameta">
            {a.cooldown && <span className="hpop__cd">CD {a.cooldown}</span>}
            {a.manaCost && <span className="hpop__mc">Mana {a.manaCost}</span>}
          </div>
        )}
      </div>
    </li>
  );
}

function Upgrade({ kind, u }: { kind: "scepter" | "shard"; u: HeroCardUpgrade }) {
  return (
    <div className={`hpop__upgrade hpop__upgrade--${kind}`}>
      <img src={kind === "scepter" ? SCEPTER_ICON : SHARD_ICON} alt="" width={28} height={kind === "scepter" ? 28 : 22} />
      <div>
        <div className="hpop__uhead">
          <span className="caps">{kind === "scepter" ? "Aghanim's Scepter" : "Aghanim's Shard"}</span>
          {u.skill && (
            <b>
              {u.newSkill ? "New: " : ""}
              {u.skill}
            </b>
          )}
        </div>
        <p>{u.desc}</p>
      </div>
    </div>
  );
}
