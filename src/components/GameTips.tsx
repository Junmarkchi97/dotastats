"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { STEAM_CDN } from "@/lib/dota";
import type { Tip } from "@/lib/tips";

type Shown = { tip: Tip; rect: DOMRect };

const GAP = 8;
const MARGIN = 8;

/**
 * One shared popover for every element on the page with a `data-tip` key in `tips`
 * (item and ability icons). It's fixed to the viewport, so scrolling tables don't clip it.
 */
export function GameTips({ tips }: { tips: Record<string, Tip> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null);
    let current: HTMLElement | null = null;

    const show = (e: Event) => {
      const el = target(e);
      if (el === current) return;
      current = el;
      const tip = el ? tips[el.dataset.tip!] : undefined;
      setShown(el && tip ? { tip, rect: el.getBoundingClientRect() } : null);
    };
    const hide = () => {
      current = null;
      setShown(null);
    };

    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", hide);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("resize", hide);
    };
  }, [tips]);

  // Place it below the icon, or above when there's no room, kept inside the viewport.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !shown) return;
    const { rect } = shown;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - w / 2), vw - w - MARGIN);
    const below = rect.bottom + GAP;
    const top = below + h <= vh - MARGIN || rect.top - GAP - h < MARGIN ? below : rect.top - GAP - h;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(MARGIN, top))}px)`;
    el.style.visibility = "visible";
  }, [shown]);

  if (!shown) return null;
  const { tip } = shown;

  return (
    <div ref={box} className={`gtip gtip--${tip.kind}`} role="tooltip" style={{ visibility: "hidden" }}>
      <div className="gtip__head">
        {tip.img && (
          <img src={`${STEAM_CDN}${tip.img}`} alt="" className="gtip__img" />
        )}
        <div className="gtip__title">
          <b>{tip.name}</b>
          {tip.kind === "talent" ? (
            <small>Talent</small>
          ) : tip.cost ? (
            <small className="gtip__cost">
              <span className="gtip__coin" aria-hidden /> {tip.cost.toLocaleString("en-US")}
            </small>
          ) : null}
        </div>
        {(tip.cooldown || tip.mana) && (
          <div className="gtip__costs">
            {tip.cooldown && (
              <span className="gtip__cd" title="Cooldown">
                {tip.cooldown}s
              </span>
            )}
            {tip.mana && (
              <span className="gtip__mana" title="Mana cost">
                {tip.mana}
              </span>
            )}
          </div>
        )}
      </div>

      {tip.tags.length > 0 && <div className="gtip__tags">{tip.tags.join(" · ")}</div>}

      {tip.bonuses.length > 0 && (
        <ul className="gtip__bonuses">
          {tip.bonuses.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}

      {tip.sections.map((s, i) => (
        <div key={i} className="gtip__section">
          {(s.label || s.title) && (
            <div className="gtip__section-head">
              {s.label && <span className={`gtip__label is-${s.label.toLowerCase()}`}>{s.label}</span>}
              {s.title && <b>{s.title}</b>}
            </div>
          )}
          <p>{s.text}</p>
        </div>
      ))}

      {tip.attributes.length > 0 && (
        <dl className="gtip__attrs">
          {tip.attributes.map((a) => (
            <div key={a.label}>
              <dt>{a.label.toLowerCase()}</dt>
              <dd>{a.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {tip.components.length > 0 && <div className="gtip__components">Built from {tip.components.join(", ")}</div>}

      {tip.lore && <p className="gtip__lore">{tip.lore}</p>}
    </div>
  );
}
