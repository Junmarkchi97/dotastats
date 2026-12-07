import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AbilityShowcase } from "@/components/AbilityShowcase";
import { HeroImg } from "@/components/HeroImg";
import { HeroSkeleton } from "@/components/Skeletons";
import { PageTransition, Reveal } from "@/components/Transitions";
import { ATTR_LABEL, attrIcon, heroImage, heroRender } from "@/lib/dota";
import { getHeroDetail, getHeroes, type HeroDetail } from "@/lib/opendota";
import { JsonLd, WEBSITE_ID, breadcrumbJsonLd } from "@/components/JsonLd";
import { absoluteUrl, clamp, pageMetadata } from "@/lib/site";

function heroDescription(hero: HeroDetail) {
  return clamp(
    `${hero.name} is a ${hero.attackType.toLowerCase()} ${ATTR_LABEL[hero.attr]} hero in Dota 2${
      hero.roles.length ? ` (${hero.roles.join(", ")})` : ""
    }. See ${hero.name}'s abilities, talents, base stats and lore.`,
  );
}

export async function generateMetadata(props: PageProps<"/heroes/[hero]">) {
  const { hero: short } = await props.params;
  const detail = await getHeroDetail(short).catch(() => null);
  if (!detail) return { title: "Hero" };
  return pageMetadata({
    title: `${detail.name}: Dota 2 Hero Abilities, Talents & Stats`,
    description: heroDescription(detail),
    path: `/heroes/${detail.short}`,
    image: { url: heroImage(detail.short), alt: `${detail.name}, Dota 2 hero` },
  });
}

export default function HeroPage(props: PageProps<"/heroes/[hero]">) {
  return (
    <PageTransition>
      <Suspense fallback={<HeroSkeleton />}>
        <Reveal>
          <HeroView params={props.params} />
        </Reveal>
      </Suspense>
    </PageTransition>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg className="hero-page__chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

async function HeroView({ params }: { params: PageProps<"/heroes/[hero]">["params"] }) {
  const { hero: short } = await params;
  let hero: HeroDetail | null;
  try {
    hero = await getHeroDetail(short);
  } catch {
    return <div className="panel empty-state">Couldn&apos;t load this hero right now. Try again in a minute.</div>;
  }
  if (!hero) notFound();

  const url = absoluteUrl(`/heroes/${hero.short}`);
  const abilities = hero.abilities.filter((a) => !a.secondary);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: `${hero.name}: Dota 2 hero`,
      description: heroDescription(hero),
      url,
      isPartOf: { "@id": WEBSITE_ID },
      inLanguage: "en",
      about: {
        "@type": "Thing",
        name: hero.name,
        image: heroImage(hero.short),
        description: hero.lore ? clamp(hero.lore, 300) : undefined,
      },
      ...(abilities.length
        ? {
            hasPart: abilities.map((a) => ({
              "@type": "Thing",
              name: a.name,
              description: a.desc ? clamp(a.desc, 300) : undefined,
            })),
          }
        : {}),
    },
    breadcrumbJsonLd([
      { name: "Heroes", path: "/heroes" },
      { name: hero.name, path: `/heroes/${hero.short}` },
    ]),
  ];

  const all = Object.values(await getHeroes().catch(() => ({}))).sort((a, b) => a.name.localeCompare(b.name));
  const i = all.findIndex((h) => h.short === short);
  const prev = i >= 0 ? all[(i - 1 + all.length) % all.length] : null;
  const next = i >= 0 ? all[(i + 1) % all.length] : null;

  return (
    <article className="hero-page">
      <JsonLd data={jsonLd} />
      <nav className="hero-page__nav">
        <Link href="/heroes" className="hero-page__back caps muted">
          <Chevron dir="left" />
          All heroes
        </Link>
        {prev && next && (
          <div className="hero-page__step">
            <Link href={`/heroes/${prev.short}`} title={prev.name}>
              <Chevron dir="left" />
              <HeroImg short={prev.short} width={64} quality={50} />
              <span>{prev.name}</span>
            </Link>
            <Link href={`/heroes/${next.short}`} title={next.name}>
              <span>{next.name}</span>
              <HeroImg short={next.short} width={64} quality={50} />
              <Chevron dir="right" />
            </Link>
          </div>
        )}
      </nav>

      <header className={`hero-hero hero-hero--${hero.attr}`}>
        <div className="hero-hero__text">
          <div className="hero-hero__attr">
            <img src={attrIcon(hero.attr)} alt="" width={28} height={28} />
            <span>{ATTR_LABEL[hero.attr]}</span>
          </div>
          <h1>{hero.name}</h1>
          <p className="hero-hero__sub">
            {hero.attackType} · {hero.roles.join(" · ")}
          </p>
          {hero.lore && (
            <details className="hero-hero__lore">
              <summary>
                <span>{firstSentences(hero.lore)}</span>
                <em>Read full history</em>
              </summary>
              <p>{hero.lore}</p>
            </details>
          )}
        </div>
        <div className="hero-hero__render">
          <video autoPlay muted loop playsInline poster={heroRender(hero.short, "png")}>
            <source src={heroRender(hero.short, "webm")} type="video/webm" />
          </video>
        </div>
      </header>

      <section className="hero-section">
        <h2 className="hero-section__title">Abilities</h2>
        <AbilityShowcase heroShort={hero.short} abilities={hero.abilities} />
      </section>

      <div className="hero-overview">
        <section className="hero-section">
          <h2 className="hero-section__title">Stats</h2>
          <Stats hero={hero} />
        </section>

        {hero.talents.some((t) => t.left !== "—") && (
          <section className="hero-section">
            <h2 className="hero-section__title">Talents</h2>
            <div className="talents panel">
              {[...hero.talents].reverse().map((t) => (
                <div key={t.level} className="talents__row">
                  <span className="talents__opt">{t.left}</span>
                  <span className="talents__lvl">{t.level}</span>
                  <span className="talents__opt">{t.right}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}

function firstSentences(text: string) {
  const m = text.match(/^(.{0,220}?[.!?])\s/);
  return m ? m[1] : text.slice(0, 220) + "…";
}

const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toFixed(d).replace(/\.0+$/, "") : "—");

function Stats({ hero }: { hero: HeroDetail }) {
  const s = hero.stats;
  // Level 1 derived values (current attribute formulas).
  const primary =
    hero.attr === "all" ? (s.str + s.agi + s.int) * 0.45 : { str: s.str, agi: s.agi, int: s.int }[hero.attr];
  const health = s.baseHealth + s.str * 22;
  const mana = s.baseMana + s.int * 12;
  const hpRegen = s.baseHealthRegen + s.str * 0.1;
  const mpRegen = s.baseManaRegen + s.int * 0.05;
  const armor = s.baseArmor + s.agi / 6;

  const attrs = [
    { key: "str" as const, base: s.str, gain: s.strGain },
    { key: "agi" as const, base: s.agi, gain: s.agiGain },
    { key: "int" as const, base: s.int, gain: s.intGain },
  ];

  return (
    <section className="hero-stats panel">
      <div className="hero-stats__bars">
        <div className="statbar statbar--hp">
          <b>{fmt(health)}</b>
          <span>+{fmt(hpRegen, 1)}</span>
        </div>
        <div className="statbar statbar--mp">
          <b>{fmt(mana)}</b>
          <span>+{fmt(mpRegen, 1)}</span>
        </div>
      </div>

      <div className="hero-stats__cols">
        <div className="hero-stats__col">
          <h3>Attributes</h3>
          {attrs.map((a) => (
            <div key={a.key} className={"stat-attr" + (hero.attr === a.key || hero.attr === "all" ? " is-primary" : "")}>
              <img src={attrIcon(a.key)} alt={ATTR_LABEL[a.key]} width={22} height={22} />
              <b>{a.base}</b>
              <span>+{fmt(a.gain, 1)}</span>
            </div>
          ))}
        </div>
        <div className="hero-stats__col">
          <h3>Attack</h3>
          <Row k="Damage" v={`${fmt(s.attackMin + primary)}–${fmt(s.attackMax + primary)}`} />
          <Row k="Attack time" v={fmt(s.attackRate, 1)} />
          <Row k="Attack range" v={fmt(s.attackRange)} />
          {s.projectileSpeed > 0 && <Row k="Projectile speed" v={fmt(s.projectileSpeed)} />}
        </div>
        <div className="hero-stats__col">
          <h3>Defense</h3>
          <Row k="Armor" v={fmt(armor, 1)} />
          <Row k="Magic resist" v={`${fmt(s.baseMr)}%`} />
        </div>
        <div className="hero-stats__col">
          <h3>Mobility</h3>
          <Row k="Movement speed" v={fmt(s.moveSpeed)} />
          <Row k="Vision" v={`${fmt(s.dayVision)} / ${fmt(s.nightVision)}`} />
        </div>
      </div>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="stat-row">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}
