import type { Metadata } from "next";
import { LookupForm } from "@/components/wrapped/LookupForm";
import "./wrapped.css";
import { PageTransition } from "@/components/Transitions";

export const metadata: Metadata = { title: "Wrapped" };

export default function WrappedLanding() {
  return (
    <PageTransition>
      <div className="lookup-hero">
        <section className="frame" style={{ padding: "40px 34px 30px" }}>
          <span className="frame__tab">Wrapped</span>
          <div className="ws__kicker">Your year in Dota</div>
          <h1 className="ws__title" style={{ marginTop: 10 }}>
            Every match. Every hero. One recap.
          </h1>
          <p className="ws__lead" style={{ marginTop: 14 }}>
            Your most played heroes, your best game, when you play, who you queue with, and the playstyle
            that sums up your year. Built from your public match history.
          </p>
          <LookupForm />
        </section>

        <section className="panel" style={{ padding: "22px 26px" }}>
          <h2 className="caps" style={{ fontSize: 15, margin: "0 0 12px", color: "var(--text-hi)", fontWeight: 400 }}>
            Finding your ID
          </h2>
          <ol className="steps">
            <li>
              In the game, open your profile. The number under your name is your <b>Friend ID</b>.
            </li>
            <li>
              Or copy your <b>Steam profile link</b> (steamcommunity.com/profiles/…).
            </li>
            <li>
              Links from <b>OpenDota</b>, <b>Dotabuff</b> or <b>STRATZ</b> work too.
            </li>
            <li>
              No ID handy? Type your <b>Steam name</b> and pick yourself from the results.
            </li>
          </ol>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 0 }}>
            Matches only show up if <span className="gold">Expose Public Match Data</span> is on in the
            game&apos;s Social settings. Stats come from OpenDota and refresh every few hours.
          </p>
        </section>
      </div>
    </PageTransition>
  );
}
