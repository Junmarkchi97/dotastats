import { GameTips } from "@/components/GameTips";
import { gameImg, heroImage } from "@/lib/dota";
import {
  antiqueImgPath,
  ANTIQUES,
  ANTIQUE_PARTS,
  FINAL_ITEMS,
  HERO_ITEMS,
  HERO_ITEMS_DATE,
  HERO_ITEMS_SOURCE,
  MIDWAY_BUGS,
  MIDWAY_ITEM_TIPS,
  MIDWAY_PATCH,
  MIDWAY_TIPS,
  MIDWAY_URL,
  PARTS,
  type Antique,
  type FinalItem,
  type HeroItems,
  type Part,
} from "@/lib/midway";
import { itemImgPath } from "@/lib/tips";
import styles from "./EventTips.module.css";

/** Antiques shown before "Show all". */
const PREVIEW = 6;
/** Heroes shown before "Show all". */
const HERO_PREVIEW = 6;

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

/** Name, icon and popover for a hero's item: an Antique's display name or a regular item's internal name. */
function heroItem(key: string) {
  if (key in antiqueIcons) return { name: key, src: antiqueIcons[key], tip: { "data-tip": key } };
  return { name: FINAL_ITEMS[key as FinalItem], src: icon(key), tip: { "data-item": key } };
}

function HeroCard({ h }: { h: HeroItems }) {
  return (
    <li className={styles.card}>
      <div className={styles.head} data-hero={h.short}>
        <img className={styles.portrait} src={heroImage(h.short)} alt="" width={64} height={36} loading="lazy" />
        <h4 className={styles.name}>{h.hero}</h4>
        <span className={styles.wins}>{h.wins.toFixed(1)}% wins</span>
      </div>
      <ul className={styles.heroItems} aria-label={`${h.hero} items`}>
        {h.items.map((key, i) => {
          const it = heroItem(key);
          return (
            <li key={key} className={i === h.best ? styles.best : undefined} {...it.tip}>
              <img src={it.src} alt="" width={28} height={20} loading="lazy" />
              {it.name}
              {i === h.best && <span>{h.bestWins.toFixed(1)}%</span>}
            </li>
          );
        })}
      </ul>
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
        <h3>Best items by hero</h3>
        <span>
          Real runs on {HERO_ITEMS_DATE}, from{" "}
          <a href={HERO_ITEMS_SOURCE} target="_blank" rel="noopener noreferrer">
            StatsDota
          </a>
        </span>
      </div>
      <p className={styles.note}>
        What players most often finish a run with, strongest heroes first. The gold item had the best win rate. Costly
        items look better than they are, because only long runs can afford them.
      </p>
      <ul className={styles.grid}>
        {HERO_ITEMS.slice(0, HERO_PREVIEW).map((h) => (
          <HeroCard key={h.short} h={h} />
        ))}
      </ul>
      <details className={`${styles.more} ${styles.heroes}`}>
        <summary>
          <span className={styles.whenClosed}>Show all {HERO_ITEMS.length} heroes</span>
          <span className={styles.whenOpen}>Show fewer</span>
        </summary>
        <ul className={styles.grid}>
          {HERO_ITEMS.slice(HERO_PREVIEW).map((h) => (
            <HeroCard key={h.short} h={h} />
          ))}
        </ul>
      </details>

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
