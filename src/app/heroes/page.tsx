import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { HeroImg } from "@/components/HeroImg";
import { ATTR_LABEL, attrIcon } from "@/lib/dota";
import { getHeroes, type Hero } from "@/lib/opendota";
import { PageTransition } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd, collectionPageJsonLd, itemListJsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/lib/site";

const DESCRIPTION =
  "All Dota 2 heroes grouped by primary attribute: Strength, Agility, Intelligence and Universal. Open any hero for its abilities, talents, base stats and lore.";

export const metadata: Metadata = pageMetadata({
  title: "All Dota 2 Heroes: Abilities, Talents & Stats",
  description: DESCRIPTION,
  path: "/heroes",
});

const ORDER: Hero["attr"][] = ["str", "agi", "int", "all"];

export default async function HeroesPage() {
  "use cache";

  let heroes: Hero[] = [];
  try {
    heroes = Object.values(await getHeroes()).sort((a, b) => a.name.localeCompare(b.name));
    cacheLife("days");
  } catch {
    // Rendered as the empty state below. Cache that only briefly: one failed OpenDota call
    // (e.g. rate-limited during a build) must not pin an empty hero list for days.
    cacheLife("minutes");
  }

  return (
    <PageTransition>
      <>
        <JsonLd
          data={[
            collectionPageJsonLd({ name: "All Dota 2 Heroes", description: DESCRIPTION, path: "/heroes" }),
            breadcrumbJsonLd([{ name: "Heroes", path: "/heroes" }]),
            itemListJsonLd(
              "Dota 2 heroes",
              heroes.map((h) => ({ name: h.name, path: `/heroes/${h.short}` })),
            ),
          ]}
        />
        <div className="page-head">
          <div>
            <h1>Heroes</h1>
            <p>
              {heroes.length} heroes, grouped by primary attribute. Open a hero to see its abilities, talents, base
              stats and lore.
            </p>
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
