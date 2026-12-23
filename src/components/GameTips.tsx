"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gameImg } from "@/lib/dota";
import type { RecipePart, Tip } from "@/lib/tips";

type Shown = { tip: Tip; rect: DOMRect };

const GAP = 8;
const MARGIN = 8;

/**
 * One shared popover for every element on the page with a `data-tip` key in `tips`
 * (item and ability icons). It's fixed to the viewport, so scrolling tables don't clip it.
 */
export function GameTips({ tips }: { tips: Record<string, Tip> }) {
  const [shown, setShown] = useState<Shown | null>(null);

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

  if (!shown) return null;
  return <TipBox tip={shown.tip} rect={shown.rect} />;
}

// Items fetched once per page session, shared by every hover.
const itemTips = new Map<string, Tip>();

// All items come in one small cached response, loaded before the first hover needs it.
let allItems: Promise<void> | null = null;
function loadAllItems() {
  return (allItems ??= fetch("/api/items")
    .then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      for (const [name, tip] of Object.entries((await r.json()) as Record<string, Tip>)) itemTips.set(name, tip);
    })
    .catch(() => {
      allItems = null; // let the next hover retry
    }));
}
// Tried once: if it fails, only hovering an item retries, not every pointer move.
let preloaded = false;
const preloadItems = () => {
  if (preloaded || !document.querySelector("[data-item]")) return;
  preloaded = true;
  loadAllItems();
};

const itemRequests = new Map<string, Promise<Tip>>();
function loadItem(name: string) {
  let p = itemRequests.get(name);
  if (!p) {
    p = loadAllItems().then(async () => {
      const tip = itemTips.get(name);
      if (tip) return tip;
      const r = await fetch(`/api/item/${encodeURIComponent(name)}`);
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Tip;
    });
    p.then(
      (tip) => itemTips.set(name, tip),
      () => itemRequests.delete(name), // let the next hover retry
    );
    itemRequests.set(name, p);
  }
  return p;
}

type ItemShown = { rect: DOMRect; tip: Tip | "loading" | "error" };

/**
 * Site-wide item popover: any element with `data-item="<internal name>"` (e.g. "blink")
 * shows the item's details on hover, focus or tap. Data is preloaded once a page has such
 * an element: a second after the first page loads, or on the first pointer move after that.
 */
export function ItemTipsRoot() {
  const [shown, setShown] = useState<ItemShown | null>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;

    const preload = setTimeout(preloadItems, 1000);
    const show = (e: Event) => {
      preloadItems(); // covers pages reached by client navigation and late-streamed content
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-item]") : null;
      if (el === current) return;
      current = el;
      const name = el?.dataset.item;
      if (!el || !name) return setShown(null);
      const rect = el.getBoundingClientRect();
      const cached = itemTips.get(name);
      if (cached) return setShown({ rect, tip: cached });
      setShown({ rect, tip: "loading" });
      loadItem(name).then(
        (tip) => current === el && setShown({ rect, tip }),
        () => current === el && setShown({ rect, tip: "error" }),
      );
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
      clearTimeout(preload);
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      window.removeEventListener("scroll", hide, { capture: true });
      window.removeEventListener("resize", hide);
    };
  }, []);

  if (!shown) return null;
  return <TipBox tip={shown.tip} rect={shown.rect} />;
}

/** Recipe rows; a part that is itself built from parts lists them indented below it. */
function RecipeList({ parts }: { parts: RecipePart[] }) {
  return (
    <ul>
      {parts.map((p, i) => (
        <li key={i}>
          <div className="gtip__part">
            <img src={gameImg(p.img)} alt="" width={33} height={24} />
            <span>{p.name}</span>
            {p.cost && <span className="gtip__cost">{p.cost.toLocaleString("en-US")}</span>}
          </div>
          {p.parts && <RecipeList parts={p.parts} />}
        </li>
      ))}
    </ul>
  );
}

function TipBox({ tip, rect }: { tip: Tip | "loading" | "error"; rect: DOMRect }) {
  const box = useRef<HTMLDivElement>(null);

  // Place it below the icon, or above when there's no room, kept inside the viewport.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - w / 2), vw - w - MARGIN);
    const below = rect.bottom + GAP;
    const above = rect.top - GAP - h;
    // Too tall for either side: overlap the icon rather than run off the screen.
    const top = below + h <= vh - MARGIN ? below : above >= MARGIN ? above : vh - h - MARGIN;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(MARGIN, top))}px)`;
    el.style.visibility = "visible";
  }, [tip, rect]);

  if (typeof tip === "string") {
    return (
      <div ref={box} className="gtip gtip--talent" role="tooltip" style={{ visibility: "hidden" }}>
        <div className="gtip__components">{tip === "loading" ? "Loading item…" : "Couldn't load this item."}</div>
      </div>
    );
  }

  return (
    <div ref={box} className={`gtip gtip--${tip.kind}`} role="tooltip" style={{ visibility: "hidden" }}>
      <div className="gtip__head">
        {tip.img && (
          <img src={gameImg(tip.img)} alt="" className="gtip__img" />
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

      {tip.recipe?.length ? (
        <div className="gtip__recipe">
          <div className="gtip__label">Recipe</div>
          <RecipeList parts={tip.recipe} />
        </div>
      ) : (
        tip.components.length > 0 && <div className="gtip__components">Built from {tip.components.join(", ")}</div>
      )}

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

      {tip.lore && <p className="gtip__lore">{tip.lore}</p>}
    </div>
  );
}
