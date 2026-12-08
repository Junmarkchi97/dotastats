import type { Metadata } from "next";
import { LookupForm } from "@/components/wrapped/LookupForm";
import { WrappedRecents } from "@/components/wrapped/WrappedRecents";
import "./wrapped.css";
import { PageTransition } from "@/components/Transitions";
import { JsonLd, breadcrumbJsonLd } from "@/components/JsonLd";
import { pageMetadata, SITE_NAME, absoluteUrl } from "@/lib/site";

const DESCRIPTION =
  "Dota 2 Wrapped: get a free Wrapped-style recap of your year in Dota. Enter your Friend ID, Steam profile link or Steam name to see your top heroes, win rate, best game, play times, duo partner, rank and playstyle.";

export const metadata: Metadata = pageMetadata({
  title: "Dota 2 Wrapped: Your Year in Dota Recap",
  description: DESCRIPTION,
  path: "/wrapped",
});

const FEATURES = [
  { icon: "⚔", title: "Top heroes", text: "Your most played heroes, with games and win rate for each." },
  { icon: "★", title: "Best game", text: "The match where everything clicked, with a link to it." },
  { icon: "◷", title: "When you play", text: "Your peak hour, busiest weekday and busiest month." },
  { icon: "♜", title: "Rank & medal", text: "Your current medal, printed on the poster you share." },
  { icon: "☍", title: "Your duo", text: "The teammate you queued with most, and how you did together." },
  { icon: "✦", title: "Playstyle", text: "One title that sums up your year, from One-Trick to Night Stalker." },
];

const STEPS = [
  <>
    In the game, open your profile. The number under your name is your <b>Friend ID</b>.
  </>,
  <>
    Or copy your <b>Steam profile link</b> (steamcommunity.com/profiles/…).
  </>,
  <>
    Links from <b>OpenDota</b>, <b>Dotabuff</b> or <b>STRATZ</b> work too.
  </>,
  <>
    No ID handy? Type your <b>Steam name</b> and pick yourself from the results.
  </>,
];

export default function WrappedLanding() {
  return (
    <PageTransition>
      <div className="wl">
        <JsonLd
          data={[
            {
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: `${SITE_NAME} Dota 2 Wrapped`,
              url: absoluteUrl("/wrapped"),
              description: DESCRIPTION,
              applicationCategory: "GameApplication",
              operatingSystem: "Any (web browser)",
              isAccessibleForFree: true,
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            },
            breadcrumbJsonLd([{ name: "Wrapped", path: "/wrapped" }]),
          ]}
        />
        <section className="frame wl-hero">
          <span className="frame__tab">Wrapped</span>
          <div className="ws__kicker">Your year in Dota</div>
          <h1 className="ws__title wl-hero__title">
            Every match. Every hero.
            <br />
            <span className="gold">One recap.</span>
          </h1>
          <p className="ws__lead wl-hero__lead">
            Your most played heroes, your best game, when you play, who you queue with, and the playstyle
            that sums up your year. Built from your public match history.
          </p>
          <div className="wl-hero__form">
            <LookupForm target="wrapped" />
          </div>
          <p className="wl-hero__note">Free · No sign-in · Takes a few seconds</p>
        </section>

        <WrappedRecents />

        <section aria-labelledby="wl-features-title">
          <h2 id="wl-features-title" className="wl-heading">
            What&apos;s inside
          </h2>
          <ul className="wl-features">
            {FEATURES.map((f) => (
              <li key={f.title} className="wl-feature">
                <span className="wl-feature__icon" aria-hidden>
                  {f.icon}
                </span>
                <b>{f.title}</b>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel wl-help" aria-labelledby="wl-help-title">
          <h2 id="wl-help-title" className="wl-heading">
            Finding your ID
          </h2>
          <ol className="wl-steps">
            {STEPS.map((s, i) => (
              <li key={i}>
                <span className="wl-steps__n">{i + 1}</span>
                <p>{s}</p>
              </li>
            ))}
          </ol>
          <p className="wl-help__note">
            Matches only show up if <span className="gold">Expose Public Match Data</span> is on in the
            game&apos;s Social settings. Stats come from OpenDota and refresh every few hours.
          </p>
        </section>
      </div>
    </PageTransition>
  );
}
