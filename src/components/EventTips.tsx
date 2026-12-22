import { GameTips } from "@/components/GameTips";
import { STEAM_CDN } from "@/lib/dota";
import { ANTIQUES, ANTIQUE_PARTS, MIDWAY_ITEM_TIPS, MIDWAY_PATCH, MIDWAY_TIPS, MIDWAY_URL, PARTS, type Antique, type Part } from "@/lib/midway";
import styles from "./EventTips.module.css";

/** Antiques shown before "Show all". */
const PREVIEW = 6;

const icon = (name: string) => `${STEAM_CDN}/apps/dota2/images/dota_react/items/${name}.png`;
const gold = (n: number) => n.toLocaleString("en-US");

/** Popover for a part: this mode's own recipe when it has one, else the regular item's. */
const partTip = (p: Part) => (PARTS[p] in MIDWAY_ITEM_TIPS ? { "data-tip": PARTS[p] } : { "data-item": p });

function AntiqueCard({ a }: { a: Antique }) {
  return (
    <li className={styles.card}>
      <div className={styles.head} data-tip={a.name}>
        {a.icon ? (
          <img className={styles.icon} src={icon(a.icon)} alt="" width={55} height={40} loading="lazy" />
        ) : (
          <span className={styles.icon} aria-hidden>
            {a.name[0]}
          </span>
        )}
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
        <h3>Antiques and recipes</h3>
        <span>Patch {MIDWAY_PATCH}</span>
      </div>
      <ul className={styles.grid}>
        {ANTIQUES.slice(0, PREVIEW).map((a) => (
          <AntiqueCard key={a.name} a={a} />
        ))}
      </ul>
      <details className={styles.more}>
        <summary>
          <span className={styles.whenClosed}>Show all {ANTIQUES.length} Antiques</span>
          <span className={styles.whenOpen}>Show fewer</span>
        </summary>
        <ul className={styles.grid}>
          {ANTIQUES.slice(PREVIEW).map((a) => (
            <AntiqueCard key={a.name} a={a} />
          ))}
        </ul>
        <div className={styles.sheetHead}>
          <h3>Antiques used as parts</h3>
        </div>
        <ul className={styles.grid}>
          {ANTIQUE_PARTS.map((a) => (
            <AntiqueCard key={a.name} a={a} />
          ))}
        </ul>
      </details>
      <GameTips tips={MIDWAY_ITEM_TIPS} />
    </section>
  );
}
