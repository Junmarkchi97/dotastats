import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { HeroImg } from "@/components/HeroImg";
import { ATTR_LABEL, attrIcon } from "@/lib/dota";
import { getHeroes, type Hero } from "@/lib/opendota";
import { PageTransition } from "@/components/Transitions";

export const metadata: Metadata = { title: "Heroes" };

const ORDER: Hero["attr"][] = ["str", "agi", "int", "all"];

export default async function HeroesPage() {
  "use cache";
  cacheLife("days");

  let heroes: Hero[] = [];
  try {
    heroes = Object.values(await getHeroes()).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    /* rendered as empty state below */
  }

  return (
    <PageTransition>
      <>
        <div className="page-head">
          <div>
            <h1>Heroes</h1>
            <p>{heroes.length} heroes, grouped by primary attribute.</p>
          </div>
        </div>
        {heroes.length === 0 && <div className="panel empty-state">Couldn&apos;t load the hero list.</div>}
        {ORDER.map((attr) => (
          <section key={attr} className="attr-group">
            <h2>
              <img src={attrIcon(attr)} alt="" width={26} height={26} />
              {ATTR_LABEL[attr]}
            </h2>
            <div className="hero-grid">
              {heroes
                .filter((h) => h.attr === attr)
                .map((h) => (
                  <Link
                    key={h.id}
                    href={`/heroes/${h.short}`}
                    className="hero-card"
                    title={`${h.name}: ${h.roles.join(", ")}`}
                  >
                    <HeroImg short={h.short} width={128} alt={h.name} quality={50} />
                    <span>{h.name}</span>
                  </Link>
                ))}
            </div>
          </section>
        ))}
      </>
    </PageTransition>
  );
}
