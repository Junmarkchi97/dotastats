import { GameTips } from "@/components/GameTips";
import { gameImg, heroImage } from "@/lib/dota";
import {
  antiqueImgPath,
  ANTIQUES,
  ANTIQUE_PARTS,
  HERO_ITEMS,
  HERO_ITEMS_SOURCE,
  MIDWAY_BUGS,
  MIDWAY_ITEM_TIPS,
  MIDWAY_PATCH,
  MIDWAY_TIPS,
  MIDWAY_URL,
  PARTS,
  type Antique,
  type Part,
} from "@/lib/midway";
import { itemImgPath } from "@/lib/tips";
import styles from "./EventTips.module.css";

/** Antiques shown before "Show all". */
const PREVIEW = 6;

const byPrice = (list: Antique[]) => [...list].sort((a, b) => b.cost - a.cost);
const antiques = byPrice(ANTIQUES);
const antiqueParts = byPrice(ANTIQUE_PARTS);
const antiqueIcons = Object.fromEntries(ANTIQUES.map((a) => [a.name, gameImg(antiqueImgPath(a))]));

const icon = (name: string) => gameImg(itemImgPath(name));
const gold = (n: number) => n.toLocaleString("en-US");

/** Popover for a part: this mode's own recipe when it has one, else the regular item's. */
const partTip = (p: Part) => (PARTS[p] in MIDWAY_ITEM_TIPS ? { "data-tip": PARTS[p] } : { "data-item": p });

function AntiqueCard({ a }: { a: Antique }) {
  return (
    <li className={styles.card}>
      <div className={styles.head} data-tip={a.name}>
        <img className={styles.icon} src={gameImg(antiqueImgPath(a))} alt="" width={55} height={40} loading="lazy" />
        <h4 className={styles.name}>{a.name}</h4>
        <span className={styles.gold}>{gold(a.cost)} gold</span>
      </div>
      <p className={styles.effect}>{a.effect}</p>
      <ul className={styles.recipe} aria-label={`${a.name} recipe`}>
        {a.parts.map((p, i) => (
          <li key={i} {...partTip(p)}>
            <img src={icon(p)} alt="" width={28} height={20} loading="lazy" />
            {PARTS[p]}
          </li>
        ))}
        {a.scroll > 0 && (
          <li className={styles.scroll} data-tip={a.name}>
            <img src={icon("recipe")} alt="" width={28} height={20} loading="lazy" />
            Recipe {gold(a.scroll)}
          </li>
        )}
      </ul>
      {a.alt && <p className={styles.alt}>{a.alt}</p>}
    </li>
  );
}

/** Tips and the Antique recipe sheet for the Dota event running right now. */
export function EventTips() {
  return (
    <section className={`frame ${styles.root}`} aria-labelledby="event-tips">
      <span className="frame__tab">Event tips</span>
      <header className={styles.intro}>
        <h2 id="event-tips">Midway of Madness</h2>
        <p>
          The four-player co-op mode in Dark Carnival Act II.{" "}
          <a href={MIDWAY_URL} target="_blank" rel="noopener noreferrer">
            Official event page
          </a>
        </p>
      </header>

      <ul className={styles.tips}>
        {MIDWAY_TIPS.map((t) => (
          <li key={t.title}>
            <h3>{t.title}</h3>
            <p>{t.text}</p>
          </li>
        ))}
      </ul>

      <div className={styles.sheetHead}>
        <h3>Known bugs</h3>
        <span>No badge: no confirmed fix yet</span>
      </div>
      <ul className={styles.tips}>
        {MIDWAY_BUGS.map((b) => (
          <li key={b.title}>
            <h3>
              {b.title}{" "}
              {b.patched && (
                <span className={styles.patched} title={`Fixed ${b.patched}`}>
                  Patched
                </span>
              )}
            </h3>
            <p>{b.text}</p>
          </li>
        ))}
      </ul>

      <div className={styles.sheetHead}>
        <h3>Best Antiques by hero</h3>
        <span>
          Build orders from{" "}
          <a href={HERO_ITEMS_SOURCE} target="_blank" rel="noopener noreferrer">
            midwaymadness.org
          </a>
        </span>
      </div>
      <ul className={`${styles.grid} ${styles.heroes}`}>
        {HERO_ITEMS.map((h) => (
          <li key={h.short} className={styles.card}>
            <div className={styles.head} data-hero={h.short}>
              <img className={styles.portrait} src={heroImage(h.short)} alt="" width={64} height={36} loading="lazy" />
              <h4 className={styles.name}>{h.hero}</h4>
            </div>
            <ol className={styles.recipe} aria-label={`${h.hero} build order`}>
              {h.items.map((name) => (
                <li key={name} data-tip={name}>
                  <img src={antiqueIcons[name]} alt="" width={28} height={20} loading="lazy" />
                  {name}
                </li>
              ))}
            </ol>
            <p className={styles.effect}>{h.tip}</p>
          </li>
        ))}
      </ul>

      <div className={styles.sheetHead}>
        <h3>Antiques and recipes</h3>
        <span>Patch {MIDWAY_PATCH}, highest price first</span>
      </div>
      <ul className={styles.grid}>
        {antiques.slice(0, PREVIEW).map((a) => (
          <AntiqueCard key={a.name} a={a} />
        ))}
      </ul>
      <details className={styles.more}>
        <summary>
          <span className={styles.whenClosed}>Show all {ANTIQUES.length} Antiques</span>
          <span className={styles.whenOpen}>Show fewer</span>
        </summary>
        <ul className={styles.grid}>
          {antiques.slice(PREVIEW).map((a) => (
            <AntiqueCard key={a.name} a={a} />
          ))}
        </ul>
        <div className={styles.sheetHead}>
          <h3>Antiques used as parts</h3>
        </div>
        <ul className={styles.grid}>
          {antiqueParts.map((a) => (
            <AntiqueCard key={a.name} a={a} />
          ))}
        </ul>
      </details>
      <GameTips tips={MIDWAY_ITEM_TIPS} />
    </section>
  );
}
